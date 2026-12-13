import type { Metadata } from "next";
import LegalPageLayout from "@/components/LegalPageLayout";
import { LEGAL_POLICIES } from "@/lib/legalPolicies";

const policy = LEGAL_POLICIES.data_processing_agreement;

export const metadata: Metadata = {
  title: policy.seoTitle,
  description: policy.seoDescription,
};

export default function DataProcessingAgreementPage() {
  return <LegalPageLayout policy={policy} />;
}
