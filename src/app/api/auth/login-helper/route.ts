import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findPlanRequestByEmailAsync, getLocalCompanies, isUuid } from "@/lib/planRequests";
import { hashPassword, isPasswordHashed, verifyPassword } from "@/lib/password";
import { getConfiguredSuperAdminCredentials, setSignedSessionCookie } from "@/lib/authSession";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const emailLower = email.toLowerCase().trim();
    const superCreds = getConfiguredSuperAdminCredentials();

    // 1. Super Admin Authentication (strictly against server-configured credentials)
    if (superCreds && emailLower === superCreds.email) {
      if (password !== superCreds.password) {
        return NextResponse.json({ error: "Invalid super admin password." }, { status: 401 });
      }

      console.info(`[AUDIT][SUPER_ADMIN] action=login_helper actor=${emailLower} at=${new Date().toISOString()}`);

      const response = NextResponse.json({
        success: true,
        email: emailLower,
        role: "SUPER_ADMIN",
        localSession: true,
      });

      setSignedSessionCookie(response, {
        email: emailLower,
        role: "SUPER_ADMIN",
        companyId: null,
      });

      return response;
    }

    // 2. Demo Admin Account (strictly disabled in production)
    if (process.env.NODE_ENV !== "production" && emailLower === "admin@example.com") {
      if (password !== "admin123") {
        return NextResponse.json({ error: "Invalid password for Demo Admin" }, { status: 401 });
      }

      const demoCompanyId = "00000000-0000-0000-0000-000000000000";
      const response = NextResponse.json({
        success: true,
        email: emailLower,
        role: "ADMIN",
        companyId: demoCompanyId,
        planId: "plan-a",
        employeeLimit: 25,
        localSession: true,
      });

      setSignedSessionCookie(response, {
        email: emailLower,
        role: "ADMIN",
        companyId: demoCompanyId,
      });

      return response;
    }

    // 3. User / Company Subscriptions (Must be approved by Super Admin)
    const planReq = await findPlanRequestByEmailAsync(emailLower);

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
          error:
            "Account not found for this email. First select your plan and fill the process. In 24 hours you will get an email from our team with your ID and password.",
        },
        { status: 403 }
      );
    }

    if (planReq && planReq.status === "pending" && !companyData) {
      return NextResponse.json(
        {
          error:
            "Your subscription request is currently pending Super Admin approval. In 24 hours you will get an email from our team with your ID and password once approved. Please wait for approval before logging in.",
          pendingApproval: true,
        },
        { status: 403 }
      );
    }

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

      const companyId = companyData?.id || planReq?.companyId || "";
      const companyName = (companyData as any)?.name || planReq?.companyName || "Company Portal";
      const planId = (companyData as any)?.planId || planReq?.planId || "plan-b";
      const employeeLimit = (companyData as any)?.employeeLimit || planReq?.employeeLimit || 50;
      const attendanceMode = (companyData as any)?.attendanceMode || planReq?.attendanceMode || "with_photo";

      const isAlreadyOnboarded =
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

      // Set cryptographically signed httpOnly JWT session cookie
      setSignedSessionCookie(response, {
        email: emailLower,
        role: "ADMIN",
        companyId: companyId || null,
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
      { error: "Failed to process login request" },
      { status: 500 }
    );
  }
}
