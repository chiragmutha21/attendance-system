import type { Metadata } from "next";
import LegalPageLayout from "@/components/LegalPageLayout";
import { LEGAL_POLICIES } from "@/lib/legalPolicies";

const policy = LEGAL_POLICIES.terms_and_conditions;

export const metadata: Metadata = {
  title: policy.seoTitle,
  description: policy.seoDescription,
};

export default function TermsAndConditionsPage() {
  return <LegalPageLayout policy={policy} />;
}
