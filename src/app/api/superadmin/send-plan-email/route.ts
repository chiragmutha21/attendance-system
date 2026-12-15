import { NextResponse } from "next/server";
import { issueTemporaryPasswordAsync, resolvePlanRequestForDispatchAsync } from "@/lib/planRequests";
import { verifyPassword } from "@/lib/password";
import { sendPlanApprovalEmail } from "@/lib/email";
import { getAuthenticatedSession } from "@/lib/authSession";

export async function POST(request: Request) {
  const session = await getAuthenticatedSession(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { requestId, companyId, adminEmail, tempPassword } = body;

    if (!requestId && !companyId && !adminEmail) {
      return NextResponse.json({ error: "Missing requestId, companyId, or adminEmail" }, { status: 400 });
    }

    const item = await resolvePlanRequestForDispatchAsync({
      requestId,
      companyId,
      adminEmail,
    });

    if (!item) {
      return NextResponse.json({ error: "Plan request or company not found" }, { status: 404 });
    }

    let dispatchPassword = "";
    if (
      typeof tempPassword === "string" &&
      tempPassword.length > 0 &&
      item.generatedPassword &&
      verifyPassword(tempPassword, item.generatedPassword)
    ) {
      dispatchPassword = tempPassword;
    } else {
      dispatchPassword = await issueTemporaryPasswordAsync({
        requestId: item.id,
        companyId: item.companyId,
        adminEmail: item.adminEmail,
      });
    }

    console.info(
      `[AUDIT][SUPER_ADMIN] action=send_plan_email actor=${session.email} targetEmail=${item.adminEmail} companyId=${item.companyId || "none"} at=${new Date().toISOString()}`
    );

    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://presivox.com";
    const result = await sendPlanApprovalEmail({
      item: { ...item, generatedPassword: dispatchPassword },
      origin,
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: `Official login credentials successfully emailed to ${item.adminEmail}`,
      tempPassword: dispatchPassword,
    });
  } catch (err: any) {
    console.error("Send plan email API error:", err);
    return NextResponse.json({ error: "Failed to send email" }, { status: 500 });
  }
}
