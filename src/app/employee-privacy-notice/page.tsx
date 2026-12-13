import type { Metadata } from "next";
import LegalPageLayout from "@/components/LegalPageLayout";
import { LEGAL_POLICIES } from "@/lib/legalPolicies";

const policy = LEGAL_POLICIES.employee_privacy_notice;

export const metadata: Metadata = {
  title: policy.seoTitle,
  description: policy.seoDescription,
};

export default function EmployeePrivacyNoticePage() {
  return <LegalPageLayout policy={policy} />;
}
