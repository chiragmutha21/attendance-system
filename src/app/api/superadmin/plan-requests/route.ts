import { NextResponse } from "next/server";
import { getAllPlanRequestsAsync, approvePlanRequest, rejectPlanRequestAsync, sanitizePlanRequestForClient } from "@/lib/planRequests";
import { getAuthenticatedSession } from "@/lib/authSession";

export async function GET(request: Request) {
  const session = await getAuthenticatedSession(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
  }

  const requests = await getAllPlanRequestsAsync();
  return NextResponse.json({
    success: true,
    requests: requests.map(sanitizePlanRequestForClient),
  });
}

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
    const { action, requestId, reason } = body;

    if (!requestId || !action) {
      return NextResponse.json({ error: "Missing requestId or action" }, { status: 400 });
    }

    if (action === "approve") {
      console.info(`[AUDIT][SUPER_ADMIN] action=approve_plan_request actor=${session.email} requestId=${requestId} at=${new Date().toISOString()}`);
      const result = await approvePlanRequest(requestId);
      if (!result.success) {
        return NextResponse.json({ error: result.error || "Approval failed" }, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        message: "Plan request accepted. Credentials generated and dispatched to company email.",
        item: result.item,
      });
    } else if (action === "reject") {
      console.info(`[AUDIT][SUPER_ADMIN] action=reject_plan_request actor=${session.email} requestId=${requestId} at=${new Date().toISOString()}`);
      const result = await rejectPlanRequestAsync(requestId, reason);
      if (!result.success) {
        return NextResponse.json({ error: result.error || "Rejection failed" }, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        message: "Plan request has been rejected.",
        item: result.item,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    console.error("SuperAdmin action error:", err);
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}
