import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";
import { findPlanRequestByEmailAsync, getLocalCompanies, isUuid } from "@/lib/planRequests";
import { hashPassword, isPasswordHashed, verifyPassword } from "@/lib/password";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const emailLower = email.toLowerCase().trim();
    const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || "presivox@gmail.com").toLowerCase().trim();

    // 1. Super Admin Authentication (Only true Super Admin credentials)
    if (
      emailLower === superAdminEmail ||
      emailLower === "presivox@gmail.com" ||
      emailLower === "superadmin@example.com"
    ) {
      const expectedPassword = process.env.SUPER_ADMIN_PASSWORD || "superadmin123";
      if (password !== expectedPassword) {
        return NextResponse.json({ error: "Invalid super admin password." }, { status: 401 });
      }

      const response = NextResponse.json({
        success: true,
        email: emailLower,
        role: "SUPER_ADMIN",
        localSession: true,
      });

      response.cookies.set("local_admin_session", "superadmin", {
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });

      const token = jwt.sign(
        { role: "SUPER_ADMIN", email: emailLower },
        process.env.JWT_SECRET || "local-super-admin-secret",
        { expiresIn: 86400 }
      );
      response.cookies.set("super_admin_session", token, {
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });

      return response;
    }

    // 2. Demo Admin Account (for immediate offline testing of Demo Company)
    if (emailLower === "admin@example.com") {
      if (password !== "admin123") {
        return NextResponse.json({ error: "Invalid password for Demo Admin (use: admin123)" }, { status: 401 });
      }

      const response = NextResponse.json({
        success: true,
        email: emailLower,
        role: "ADMIN",
        companyId: "00000000-0000-0000-0000-000000000000",
        planId: "plan-a",
        employeeLimit: 25,
        localSession: true,
      });

      response.cookies.set("local_admin_session", "admin", {
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });

      return response;
    }

    // 3. User / Company Subscriptions (Must be approved by Super Admin)
    const planReq = await findPlanRequestByEmailAsync(emailLower);

    // Check PostgreSQL database first
    let dbCompany = null;
    try {
      dbCompany = await db.company.findFirst({
        where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
      });
    } catch {
      // Prisma DB fallback
    }

    const localCompanies = getLocalCompanies();
    const approvedCompany = localCompanies.find(
      (c) => c.adminEmail && c.adminEmail.toLowerCase().trim() === emailLower
    );

    const companyData = dbCompany || approvedCompany;

    if (!planReq && !companyData) {
      return NextResponse.json(
        {
          error: "Account not found for this email. First select your plan and fill the process. In 24 hours you will get an email from our team with your ID and password.",
        },
        { status: 403 }
      );
    }

    // Strict Status Check: If request is pending approval by Super Admin -> BLOCK LOGIN
    if (planReq && planReq.status === "pending" && !companyData) {
      return NextResponse.json(
        {
          error: "Your subscription request is currently pending Super Admin approval. In 24 hours you will get an email from our team with your ID and password once approved. Please wait for approval before logging in.",
          pendingApproval: true,
        },
        { status: 403 }
      );
    }

    // Strict Status Check: If request was rejected -> BLOCK LOGIN
    if (planReq && planReq.status === "rejected" && !companyData) {
      return NextResponse.json(
        {
          error: `Your subscription request was declined: ${planReq.rejectionReason || "Please choose an alternative plan or contact support."}`,
          rejected: true,
        },
        { status: 403 }
      );
    }

    // Approved request or provisioned company: Check password securely against scrypt hash
    if ((planReq && planReq.status === "approved") || companyData) {
      const storedHash =
        (companyData as any)?.generatedPassword ||
        planReq?.generatedPassword ||
        null;

      let isPasswordValid = false;
      if (storedHash) {
        isPasswordValid = verifyPassword(password, storedHash);

        // Transparently upgrade any legacy plain-text password to scrypt hash on login
        if (isPasswordValid && !isPasswordHashed(storedHash)) {
          const upgradedHash = hashPassword(password);
          try {
            if (companyData?.id && isUuid(companyData.id)) {
              await db.company.update({
                where: { id: companyData.id },
                data: { generatedPassword: upgradedHash },
              });
            }
            await db.planRequest.updateMany({
              where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
              data: { generatedPassword: upgradedHash },
            });
          } catch {}
        }
      }

      if (!isPasswordValid) {
        return NextResponse.json(
          {
            error: "Incorrect password. Please enter the password assigned and approved by the Super Admin.",
          },
          { status: 401 }
        );
      }

      const companyId = companyData?.id || planReq?.companyId || `comp_${Date.now()}`;
      const companyName = (companyData as any)?.name || planReq?.companyName || "Company Portal";
      const planId = (companyData as any)?.planId || planReq?.planId || "plan-b";
      const employeeLimit = (companyData as any)?.employeeLimit || planReq?.employeeLimit || 50;
      const attendanceMode = (companyData as any)?.attendanceMode || planReq?.attendanceMode || "with_photo";

      // Check whether this new user/company has completed the 1st time onboarding form
      const isAlreadyOnboarded =
        emailLower === "admin@example.com" ||
        (companyData as any)?.onboarded === true ||
        (planReq as any)?.onboarded === true;

      const needsOnboarding = !isAlreadyOnboarded;

      const response = NextResponse.json({
        success: true,
        email: emailLower,
        role: "ADMIN",
        companyId,
        companyName,
        planId,
        employeeLimit,
        attendanceMode,
        needsOnboarding,
        localSession: true,
      });

      response.cookies.set("local_admin_session", "admin", {
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });

      response.cookies.set("admin_email", emailLower, {
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });

      response.cookies.set("admin_company_id", companyId, {
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });

      return response;
    }

    return NextResponse.json(
      { error: "Authentication failed. Please verify credentials." },
      { status: 401 }
    );
  } catch (err: any) {
    console.error("Login helper error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to process login request" },
      { status: 500 }
    );
  }
}
