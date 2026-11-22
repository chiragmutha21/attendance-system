import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ success: true, message: "Logged out successfully" });

  const cookiesToClear = [
    "local_admin_session",
    "super_admin_session",
    "admin_email",
    "admin_company_id",
  ];

  for (const cookieName of cookiesToClear) {
    response.cookies.set(cookieName, "", {
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
  }

  return response;
}

