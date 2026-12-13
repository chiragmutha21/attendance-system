import crypto from "crypto";
import { db } from "@/lib/db";
import { LEGAL_POLICIES, LegalPolicyType } from "@/lib/legalPolicies";

export type ExtendedPolicyType =
  | LegalPolicyType
  | "organization_authorization_declaration"
  | "organization_lawful_basis_declaration";

const DECLARATION_TEXTS: Record<string, { version: string; content: string }> = {
  organization_authorization_declaration: {
    version: "1.0",
    content:
      "I confirm that I am authorized to register this organization and enter into this agreement on its behalf.",
  },
  organization_lawful_basis_declaration: {
    version: "1.0",
    content:
      "I confirm on behalf of the organization that employees will be informed about attendance-related personal information processing (including location and optional photograph/facial verification) and that the organization has an appropriate lawful basis under applicable law.",
  },
};

export function getPolicyVersionAndHash(policyType: ExtendedPolicyType): {
  version: string;
  contentHash: string;
} {
  if (policyType in LEGAL_POLICIES) {
    const doc = LEGAL_POLICIES[policyType as LegalPolicyType];
    const canonical = JSON.stringify({
      type: doc.type,
      version: doc.version,
      effectiveDate: doc.effectiveDate,
      title: doc.title,
      intro: doc.intro || [],
      sections: doc.sections,
    });
    return {
      version: doc.version,
      contentHash: crypto.createHash("sha256").update(canonical).digest("hex"),
    };
  }

  const decl = DECLARATION_TEXTS[policyType] || { version: "1.0", content: policyType };
  return {
    version: decl.version,
    contentHash: crypto.createHash("sha256").update(`${policyType}:${decl.version}:${decl.content}`).digest("hex"),
  };
}

export function extractLimitedRequestMeta(request?: Request): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  if (!request) return { ipAddress: null, userAgent: null };
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const rawIp = forwarded ? forwarded.split(",")[0].trim() : realIp?.trim() || null;
  const rawUa = request.headers.get("user-agent")?.trim() || null;
  return {
    ipAddress: rawIp ? rawIp.slice(0, 64) : null,
    userAgent: rawUa ? rawUa.slice(0, 200) : null,
  };
}

export interface PolicyAcceptanceEntry {
  policyType: ExtendedPolicyType;
  acceptanceType:
    | "explicit_acceptance"
    | "privacy_acknowledgment"
    | "authorization_declaration"
    | "organization_declaration";
}

/**
 * Append-only writer for policy acceptance records. Never overwrites existing rows.
 */
export async function recordPolicyAcceptances(params: {
  companyId?: string | null;
  planRequestId?: string | null;
  userId?: string | null;
  actorEmail?: string | null;
  acceptanceSource: "plan_request" | "company_onboarding" | "admin_portal";
  entries: PolicyAcceptanceEntry[];
  request?: Request;
}): Promise<void> {
  if (!params.entries.length) return;
  const { ipAddress, userAgent } = extractLimitedRequestMeta(params.request);

  const rows = params.entries.map((entry) => {
    const { version, contentHash } = getPolicyVersionAndHash(entry.policyType);
    return {
      companyId: params.companyId || null,
      planRequestId: params.planRequestId || null,
      userId: params.userId || null,
      actorEmail: params.actorEmail ? params.actorEmail.toLowerCase().trim() : null,
      policyType: entry.policyType,
      policyVersion: version,
      policyContentHash: contentHash,
      acceptanceSource: params.acceptanceSource,
      acceptanceType: entry.acceptanceType,
      ipAddress,
      userAgent,
    };
  });

  try {
    await db.policyAcceptance.createMany({ data: rows });
  } catch (err: any) {
    console.warn("PolicyAcceptance DB write warning:", err.message);
  }
}
