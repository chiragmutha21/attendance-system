import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { issueTemporaryPasswordAsync, resolvePlanRequestForDispatchAsync } from "@/lib/planRequests";
import { verifyPassword } from "@/lib/password";
import { sendPlanApprovalEmail } from "@/lib/email";

async function isSuperAdminRequest() {
  const cookieStore = await cookies();
  const local = cookieStore.get("local_admin_session")?.value;
  if (local === "superadmin") return true;

  const token = cookieStore.get("super_admin_session")?.value || "";
  if (!token) return false;
  try {
    const secret = process.env.JWT_SECRET || "local-super-admin-secret";
    const payload = jwt.verify(token, secret) as JwtPayload;
    return payload.role === "SUPER_ADMIN";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const isSuper = await isSuperAdminRequest();
  if (!isSuper) {
    return NextResponse.json({ error: "Unauthorized Super Admin" }, { status: 401 });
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

    // Use caller's one-time tempPassword ONLY if it matches the stored scrypt hash;
    // otherwise generate, hash, and store a fresh temporary password.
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
    return NextResponse.json({ error: "Failed to send email", details: err.message }, { status: 500 });
  }
}
