import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  SUPER_ADMIN_SESSION_COOKIE,
  getAuthenticatedSession,
  getConfiguredSuperAdminCredentials,
  setSignedSessionCookie,
} from "@/lib/authSession";

export async function GET(request: Request) {
  const session = await getAuthenticatedSession(request);
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true, email: session.email });
}

export async function POST(request: Request) {
  const body = (await request.json()) as { email?: string; password?: string };
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";

  const superCreds = getConfiguredSuperAdminCredentials();
  if (!superCreds) {
    return NextResponse.json(
      { error: "Super Admin authentication is not configured on the server." },
      { status: 503 }
    );
  }

  if (email !== superCreds.email || password !== superCreds.password) {
    return NextResponse.json({ error: "Invalid super admin credentials." }, { status: 401 });
  }

  console.info(`[AUDIT][SUPER_ADMIN] action=login actor=${email} at=${new Date().toISOString()}`);

  const response = NextResponse.json({ authenticated: true, email });
  setSignedSessionCookie(response, {
    email,
    role: "SUPER_ADMIN",
    companyId: null,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(SUPER_ADMIN_SESSION_COOKIE);
  response.cookies.delete(ADMIN_SESSION_COOKIE);
  response.cookies.delete("local_admin_session");
  return response;
}
