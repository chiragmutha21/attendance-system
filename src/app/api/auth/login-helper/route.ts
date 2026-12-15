import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, isPasswordHashed, verifyPassword } from "@/lib/password";
import {
  computePasswordVersion,
  getConfiguredSuperAdminCredentials,
  setSignedSessionCookie,
} from "@/lib/authSession";
import { extractTrustedClientIp } from "@/lib/policyAcceptance";
import { checkRateLimit, resetRateLimit } from "@/lib/rateLimit";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const emailLower = email.toLowerCase().trim();
    const clientIp = extractTrustedClientIp(request) || "unknown";
    const rateKey = `login:${clientIp}:${emailLower}`;
    const rate = checkRateLimit(rateKey, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait and try again." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const superCreds = getConfiguredSuperAdminCredentials();

    // 1. Super Admin Authentication (strictly against server-configured credentials)
    if (superCreds && emailLower === superCreds.email) {
      if (password !== superCreds.password) {
        return NextResponse.json({ error: "Invalid super admin password." }, { status: 401 });
      }

      resetRateLimit(rateKey);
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
        pwdVer: computePasswordVersion(superCreds.password),
      });

      return response;
    }

    // 2. Demo Admin Account (strictly disabled in production)
    if (process.env.NODE_ENV !== "production" && emailLower === "admin@example.com") {
      if (password !== "admin123") {
        return NextResponse.json({ error: "Invalid password for Demo Admin" }, { status: 401 });
      }

      resetRateLimit(rateKey);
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

    // 3. Authoritative PostgreSQL lookup (never fall back to stale local JSON in production)
    let adminUser = null;
    let dbCompany = null;
    let planReq = null;
    try {
      [adminUser, dbCompany, planReq] = await Promise.all([
        db.adminUser.findFirst({
          where: { email: { equals: emailLower, mode: "insensitive" } },
          select: { id: true, status: true },
        }),
        db.company.findFirst({
          where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
        }),
        db.planRequest.findFirst({
          where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
          orderBy: { createdAt: "desc" },
        }),
      ]);
    } catch (dbErr: any) {
      console.error("PostgreSQL unavailable during login:", dbErr.message);
      return NextResponse.json(
        { error: "Authentication service temporarily unavailable. Please try again shortly." },
        { status: 503 }
      );
    }

    if (!planReq && !dbCompany) {
      return NextResponse.json(
        {
          error:
            "Account not found for this email. First select your plan and fill the process. In 24 hours you will get an email from our team with your ID and password.",
        },
        { status: 403 }
      );
    }

    // Enforce active administrator & company status (block suspended/inactive accounts)
    if (adminUser && adminUser.status !== "active") {
      return NextResponse.json(
        { error: "Your administrator account is suspended or inactive. Please contact support." },
        { status: 403 }
      );
    }

    if (dbCompany && dbCompany.status !== "active") {
      return NextResponse.json(
        { error: "Your organization account is suspended or inactive. Please contact support." },
        { status: 403 }
      );
    }

    if (planReq && planReq.status === "pending" && !dbCompany) {
      return NextResponse.json(
        {
          error:
            "Your subscription request is currently pending Super Admin approval. In 24 hours you will get an email from our team with your ID and password once approved. Please wait for approval before logging in.",
          pendingApproval: true,
        },
        { status: 403 }
      );
    }

    if (planReq && planReq.status === "rejected" && !dbCompany) {
      return NextResponse.json(
        {
          error: `Your subscription request was declined: ${planReq.rejectionReason || "Please choose an alternative plan or contact support."}`,
          rejected: true,
        },
        { status: 403 }
      );
    }

    if ((planReq && planReq.status === "approved") || dbCompany) {
      const storedHash = dbCompany?.generatedPassword || planReq?.generatedPassword || null;

      let isPasswordValid = false;
      let activeHash = storedHash;
      if (storedHash) {
        isPasswordValid = verifyPassword(password, storedHash);

        if (isPasswordValid && !isPasswordHashed(storedHash)) {
          const upgradedHash = hashPassword(password);
          activeHash = upgradedHash;
          try {
            if (dbCompany?.id) {
              await db.company.update({
                where: { id: dbCompany.id },
                data: { generatedPassword: upgradedHash },
              });
            }
            if (planReq?.id) {
              await db.planRequest.update({
                where: { id: planReq.id },
                data: { generatedPassword: upgradedHash },
              });
            }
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

      resetRateLimit(rateKey);

      const companyId = dbCompany?.id || planReq?.companyId || "";
      const companyName = dbCompany?.name || planReq?.companyName || "Company Portal";
      const planId = dbCompany?.planId || planReq?.planId || "plan-b";
      const employeeLimit = dbCompany?.employeeLimit || planReq?.employeeLimit || 50;
      const attendanceMode = dbCompany?.attendanceMode || planReq?.attendanceMode || "with_photo";

      const isAlreadyOnboarded = Boolean(dbCompany?.onboarded || planReq?.onboarded);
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

      setSignedSessionCookie(response, {
        email: emailLower,
        role: "ADMIN",
        companyId: companyId || null,
        userId: adminUser?.id || null,
        pwdVer: computePasswordVersion(activeHash),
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
