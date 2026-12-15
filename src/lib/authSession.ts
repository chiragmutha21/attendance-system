import crypto from "crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSupabaseServerClient } from "@/lib/supabaseServer";
import { isUuid } from "@/lib/planRequests";

export const ADMIN_SESSION_COOKIE = "presivox_session";
export const SUPER_ADMIN_SESSION_COOKIE = "super_admin_session";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours
const JWT_ALGORITHM: jwt.Algorithm = "HS256";

export interface AuthenticatedSession {
  email: string;
  role: "SUPER_ADMIN" | "ADMIN";
  companyId: string | null;
  userId?: string | null;
  authMethod: "jwt_cookie" | "super_admin_jwt" | "supabase_bearer";
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable is required in production.");
  }
  return "dev-only-unsigned-fallback-secret";
}

export function computePasswordVersion(storedHash?: string | null): string | null {
  if (!storedHash) return null;
  return crypto.createHash("sha256").update(storedHash).digest("hex").slice(0, 16);
}

export function getConfiguredSuperAdminCredentials(): {
  email: string;
  password: string;
} | null {
  const envEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const envPass = process.env.SUPER_ADMIN_PASSWORD?.trim();

  if (envEmail && envPass) {
    return { email: envEmail, password: envPass };
  }

  // Only allow default credentials in non-production environments
  if (process.env.NODE_ENV !== "production") {
    return {
      email: envEmail || "presivox@gmail.com",
      password: envPass || "superadmin123",
    };
  }

  return null;
}

export function signSessionToken(payload: {
  email: string;
  role: "SUPER_ADMIN" | "ADMIN";
  companyId: string | null;
  userId?: string | null;
  pwdVer?: string | null;
}): string {
  return jwt.sign(
    {
      email: payload.email.toLowerCase().trim(),
      role: payload.role,
      companyId: payload.companyId || null,
      userId: payload.userId || null,
      ...(payload.pwdVer ? { pwdVer: payload.pwdVer } : {}),
    },
    getJwtSecret(),
    { algorithm: JWT_ALGORITHM, expiresIn: SESSION_MAX_AGE_SECONDS }
  );
}

export function setSignedSessionCookie(
  response: NextResponse,
  payload: {
    email: string;
    role: "SUPER_ADMIN" | "ADMIN";
    companyId: string | null;
    userId?: string | null;
    pwdVer?: string | null;
  }
): string {
  const token = signSessionToken(payload);
  const cookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };

  response.cookies.set(ADMIN_SESSION_COOKIE, token, cookieOpts);

  if (payload.role === "SUPER_ADMIN") {
    response.cookies.set(SUPER_ADMIN_SESSION_COOKIE, token, cookieOpts);
  } else {
    // Clear any lingering super-admin cookie when switching to a company-admin session
    response.cookies.set(SUPER_ADMIN_SESSION_COOKIE, "", {
      ...cookieOpts,
      maxAge: 0,
      expires: new Date(0),
    });
  }

  // Clear legacy unsigned cookies
  response.cookies.set("local_admin_session", "", { path: "/", maxAge: 0, expires: new Date(0) });

  return token;
}

function verifySignedToken(token: string): JwtPayload | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: [JWT_ALGORITHM],
    });
    if (typeof decoded === "string" || !decoded) return null;
    const payload = decoded as JwtPayload;
    if (typeof payload.email !== "string" || !payload.email.trim()) return null;
    if (payload.role !== "SUPER_ADMIN" && payload.role !== "ADMIN") return null;
    if (typeof payload.iat !== "number" || typeof payload.exp !== "number") return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Verifies live database eligibility for a company administrator:
 * - AdminUser (if present) must be `active` (revokes suspended/disabled admins immediately).
 * - Must have either an `active` Company OR an `approved` PlanRequest.
 * - If `tokenPwdVer` is present, must match current password hash fingerprint (invalidates sessions on password rotation).
 */
async function verifyActiveAdminInDb(
  email: string,
  tokenCompanyId: string | null,
  tokenPwdVer?: string | null
): Promise<{ valid: boolean; companyId: string | null; userId: string | null }> {
  try {
    const [adminUser, company, approvedPlanReq] = await Promise.all([
      db.adminUser.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true, status: true },
      }),
      db.company.findFirst({
        where: {
          ...(tokenCompanyId && isUuid(tokenCompanyId)
            ? { id: tokenCompanyId, adminEmail: { equals: email, mode: "insensitive" } }
            : { adminEmail: { equals: email, mode: "insensitive" } }),
        },
        select: { id: true, status: true, generatedPassword: true },
      }),
      db.planRequest.findFirst({
        where: {
          adminEmail: { equals: email, mode: "insensitive" },
          status: "approved",
        },
        orderBy: { createdAt: "desc" },
        select: { id: true, companyId: true, generatedPassword: true },
      }),
    ]);

    // If an AdminUser record exists and is NOT active, deny immediately
    if (adminUser && adminUser.status !== "active") {
      return { valid: false, companyId: null, userId: null };
    }

    // If a Company record exists and is NOT active, deny immediately
    if (company && company.status !== "active") {
      return { valid: false, companyId: null, userId: null };
    }

    // Must have an active company OR an approved plan request (never grant admin to unapproved users)
    if (!company && !approvedPlanReq) {
      return { valid: false, companyId: null, userId: null };
    }

    // Verify password version fingerprint if present in JWT
    if (tokenPwdVer) {
      const currentHash = company?.generatedPassword || approvedPlanReq?.generatedPassword || null;
      const currentVer = computePasswordVersion(currentHash);
      if (currentVer && currentVer !== tokenPwdVer) {
        return { valid: false, companyId: null, userId: null };
      }
    }

    return {
      valid: true,
      companyId: company?.id || approvedPlanReq?.companyId || null,
      userId: adminUser?.id || null,
    };
  } catch (err: any) {
    console.error("DB verification error in verifyActiveAdminInDb:", err.message);
    // Fail closed if DB is unavailable
    return { valid: false, companyId: null, userId: null };
  }
}

/**
 * Centralized server-side authentication validator.
 * Never trusts x-admin-email, x-company-id, local_admin_session, or unsigned cookies.
 * Validates JWT signature/algorithm/expiry AND live PostgreSQL admin/company eligibility.
 */
export async function getAuthenticatedSession(request?: Request): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();
  const superCreds = getConfiguredSuperAdminCredentials();

  // 1. Validate primary signed httpOnly session cookie (`presivox_session`)
  const sessionToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value || "";
  if (sessionToken) {
    const payload = verifySignedToken(sessionToken);
    if (payload) {
      const email = String(payload.email).toLowerCase().trim();
      if (payload.role === "SUPER_ADMIN") {
        if (superCreds && email === superCreds.email) {
          const expectedVer = computePasswordVersion(superCreds.password);
          if (payload.pwdVer && expectedVer && payload.pwdVer !== expectedVer) {
            return null;
          }
          return {
            email,
            role: "SUPER_ADMIN",
            companyId: null,
            userId: typeof payload.userId === "string" ? payload.userId : null,
            authMethod: "jwt_cookie",
          };
        }
        return null;
      }

      // Company ADMIN: verify live DB status, eligibility, and password version
      const check = await verifyActiveAdminInDb(
        email,
        typeof payload.companyId === "string" ? payload.companyId : null,
        typeof payload.pwdVer === "string" ? payload.pwdVer : null
      );
      if (!check.valid) return null;

      return {
        email,
        role: "ADMIN",
        companyId: check.companyId,
        userId: check.userId || (typeof payload.userId === "string" ? payload.userId : null),
        authMethod: "jwt_cookie",
      };
    }
  }

  // 2. Validate signed `super_admin_session` JWT cookie
  const superToken = cookieStore.get(SUPER_ADMIN_SESSION_COOKIE)?.value || "";
  if (superToken) {
    const payload = verifySignedToken(superToken);
    if (payload && payload.role === "SUPER_ADMIN") {
      const email = String(payload.email).toLowerCase().trim();
      if (superCreds && email === superCreds.email) {
        const expectedVer = computePasswordVersion(superCreds.password);
        if (payload.pwdVer && expectedVer && payload.pwdVer !== expectedVer) {
          return null;
        }
        return {
          email,
          role: "SUPER_ADMIN",
          companyId: null,
          userId: typeof payload.userId === "string" ? payload.userId : null,
          authMethod: "super_admin_jwt",
        };
      }
    }
  }

  // 3. Validate Supabase Bearer JWT ONLY if explicitly authorized in PostgreSQL
  if (request) {
    const authHeader = request.headers.get("authorization") || "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (bearer && bearer !== "local-admin-token") {
      try {
        const supabase = getSupabaseServerClient();
        const { data, error } = await supabase.auth.getUser(bearer);
        if (!error && data.user?.email) {
          const email = data.user.email.toLowerCase().trim();
          if (superCreds && email === superCreds.email) {
            return {
              email,
              role: "SUPER_ADMIN",
              companyId: null,
              userId: data.user.id,
              authMethod: "supabase_bearer",
            };
          }

          // Supabase login does NOT automatically grant ADMIN — must have active Company or approved PlanRequest
          const check = await verifyActiveAdminInDb(email, null, null);
          if (!check.valid) return null;

          return {
            email,
            role: "ADMIN",
            companyId: check.companyId,
            userId: check.userId || data.user.id,
            authMethod: "supabase_bearer",
          };
        }
      } catch {
        // Invalid or expired Supabase JWT
      }
    }
  }

  return null;
}

/**
 * Verifies that an authenticated session is authorized to access the target company.
 */
export async function resolveAuthorizedCompany(
  session: AuthenticatedSession,
  requestedCompanyId?: string | null,
  auditAction?: string
): Promise<
  | { ok: true; companyId: string }
  | { ok: false; status: 400 | 403 | 404; error: string }
> {
  const reqId = requestedCompanyId?.trim() || "";

  if (session.role === "SUPER_ADMIN") {
    if (!reqId) {
      return { ok: false, status: 400, error: "companyId is required for super-admin queries." };
    }
    if (!isUuid(reqId)) {
      return { ok: false, status: 400, error: "Invalid companyId format." };
    }
    const exists = await db.company.findUnique({
      where: { id: reqId },
      select: { id: true },
    });
    if (!exists) {
      return { ok: false, status: 404, error: "Company not found." };
    }
    if (auditAction) {
      console.info(
        `[AUDIT][SUPER_ADMIN] action=${auditAction} actor=${session.email} targetCompanyId=${reqId} at=${new Date().toISOString()}`
      );
    }
    return { ok: true, companyId: reqId };
  }

  const ownedCompany = await db.company.findFirst({
    where: {
      adminEmail: { equals: session.email, mode: "insensitive" },
      status: "active",
    },
    select: { id: true },
  });

  if (!ownedCompany) {
    return { ok: false, status: 403, error: "Forbidden: no active company associated with this account." };
  }

  if (reqId && reqId !== ownedCompany.id) {
    return { ok: false, status: 403, error: "Forbidden: cross-organization access denied." };
  }

  return { ok: true, companyId: ownedCompany.id };
}

/**
 * Unified guard for all protected administrator APIs.
 * Validates session (401), role (403), and company membership (403/404) before any DB access.
 */
export async function requireAdminApiContext(
  request: Request,
  requestedCompanyId?: string | null,
  auditAction?: string
): Promise<
  | { ok: true; session: AuthenticatedSession; companyId: string }
  | { ok: false; response: NextResponse }
> {
  const session = await getAuthenticatedSession(request);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (session.role !== "ADMIN" && session.role !== "SUPER_ADMIN") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  const reqCompanyId =
    requestedCompanyId ??
    new URL(request.url).searchParams.get("companyId") ??
    request.headers.get("x-company-id");

  const authz = await resolveAuthorizedCompany(session, reqCompanyId, auditAction);
  if (!authz.ok) {
    return {
      ok: false,
      response: NextResponse.json({ error: authz.error }, { status: authz.status }),
    };
  }

  return { ok: true, session, companyId: authz.companyId };
}
