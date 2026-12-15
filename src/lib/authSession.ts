import jwt, { type JwtPayload } from "jsonwebtoken";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSupabaseServerClient } from "@/lib/supabaseServer";
import { isUuid } from "@/lib/planRequests";

export const ADMIN_SESSION_COOKIE = "presivox_session";
export const SUPER_ADMIN_SESSION_COOKIE = "super_admin_session";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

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
}): string {
  return jwt.sign(
    {
      email: payload.email.toLowerCase().trim(),
      role: payload.role,
      companyId: payload.companyId || null,
      userId: payload.userId || null,
    },
    getJwtSecret(),
    { expiresIn: SESSION_MAX_AGE_SECONDS }
  );
}

export function setSignedSessionCookie(
  response: NextResponse,
  payload: {
    email: string;
    role: "SUPER_ADMIN" | "ADMIN";
    companyId: string | null;
    userId?: string | null;
  }
): string {
  const token = signSessionToken(payload);
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  if (payload.role === "SUPER_ADMIN") {
    response.cookies.set(SUPER_ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  }

  return token;
}

function verifySignedToken(token: string): JwtPayload | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (typeof decoded === "string" || !decoded) return null;
    return decoded as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * Centralized server-side authentication validator.
 * Never trusts client-supplied x-admin-email, x-company-id, local_admin_session,
 * or unsigned cookies to establish identity or role.
 */
export async function getAuthenticatedSession(request?: Request): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();

  // 1. Validate primary signed httpOnly session cookie (`presivox_session`)
  const sessionToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value || "";
  if (sessionToken) {
    const payload = verifySignedToken(sessionToken);
    if (
      payload &&
      typeof payload.email === "string" &&
      (payload.role === "SUPER_ADMIN" || payload.role === "ADMIN")
    ) {
      const email = payload.email.toLowerCase().trim();
      if (payload.role === "SUPER_ADMIN") {
        const superCreds = getConfiguredSuperAdminCredentials();
        if (superCreds && email === superCreds.email) {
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

      return {
        email,
        role: "ADMIN",
        companyId: typeof payload.companyId === "string" ? payload.companyId : null,
        userId: typeof payload.userId === "string" ? payload.userId : null,
        authMethod: "jwt_cookie",
      };
    }
  }

  // 2. Validate signed `super_admin_session` JWT cookie
  const superToken = cookieStore.get(SUPER_ADMIN_SESSION_COOKIE)?.value || "";
  if (superToken) {
    const payload = verifySignedToken(superToken);
    if (payload && payload.role === "SUPER_ADMIN" && typeof payload.email === "string") {
      const email = payload.email.toLowerCase().trim();
      const superCreds = getConfiguredSuperAdminCredentials();
      if (superCreds && email === superCreds.email) {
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

  // 3. Validate Supabase Bearer JWT if present in Authorization header
  if (request) {
    const authHeader = request.headers.get("authorization") || "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (bearer && bearer !== "local-admin-token") {
      try {
        const supabase = getSupabaseServerClient();
        const { data, error } = await supabase.auth.getUser(bearer);
        if (!error && data.user?.email) {
          const email = data.user.email.toLowerCase().trim();
          const superCreds = getConfiguredSuperAdminCredentials();
          if (superCreds && email === superCreds.email) {
            return {
              email,
              role: "SUPER_ADMIN",
              companyId: null,
              userId: data.user.id,
              authMethod: "supabase_bearer",
            };
          }

          // Derive role & company strictly from PostgreSQL
          const company = await db.company.findFirst({
            where: { adminEmail: { equals: email, mode: "insensitive" } },
            select: { id: true },
          });

          return {
            email,
            role: "ADMIN",
            companyId: company?.id || null,
            userId: data.user.id,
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
 * - Regular ADMINs are strictly locked to their own verified PostgreSQL company record.
 * - SUPER_ADMINs may specify a valid UUID companyId and their access is audit-logged.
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

  // Regular company ADMIN: derive authorized company strictly from DB by verified session email / companyId
  const ownedCompany = await db.company.findFirst({
    where: {
      adminEmail: { equals: session.email, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (!ownedCompany) {
    return { ok: false, status: 403, error: "Forbidden: no authorized company associated with this account." };
  }

  // If client explicitly requested another companyId, reject with 403 Forbidden
  if (reqId && reqId !== ownedCompany.id) {
    return { ok: false, status: 403, error: "Forbidden: cross-organization access denied." };
  }

  return { ok: true, companyId: ownedCompany.id };
}
