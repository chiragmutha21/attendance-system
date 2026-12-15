import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, SUPER_ADMIN_SESSION_COOKIE } from "@/lib/authSession";

export async function POST() {
  const response = NextResponse.json({ success: true, message: "Logged out successfully" });

  const cookiesToClear = [
    ADMIN_SESSION_COOKIE,
    SUPER_ADMIN_SESSION_COOKIE,
    "local_admin_session",
    "admin_email",
    "admin_company_id",
    "admin_onboarded",
  ];

  for (const cookieName of cookiesToClear) {
    response.cookies.set(cookieName, "", {
      path: "/",
      maxAge: 0,
      expires: new Date(0),
      httpOnly: cookieName === ADMIN_SESSION_COOKIE || cookieName === SUPER_ADMIN_SESSION_COOKIE,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });
  }

  return response;
}
