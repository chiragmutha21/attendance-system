import type { Metadata } from "next";
import LegalPageLayout from "@/components/LegalPageLayout";
import { LEGAL_POLICIES } from "@/lib/legalPolicies";

const policy = LEGAL_POLICIES.privacy_policy;

export const metadata: Metadata = {
  title: policy.seoTitle,
  description: policy.seoDescription,
};

export default function PrivacyPolicyPage() {
  return <LegalPageLayout policy={policy} />;
}
