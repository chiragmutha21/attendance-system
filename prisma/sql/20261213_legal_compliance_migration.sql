-- Idempotent migration for Legal, Privacy & Compliance tables/columns.
-- Scoped strictly to public schema (does NOT touch Supabase `auth` schema).
-- Safe to re-run multiple times; no destructive operations.

-- 1. Add employee privacy notice delivery fields to public.employee_details
ALTER TABLE "public"."employee_details"
  ADD COLUMN IF NOT EXISTS "employee_notice_version" TEXT,
  ADD COLUMN IF NOT EXISTS "employee_notice_provided_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "employee_notice_provided_by" TEXT;

-- 2. Create append-only public.policy_acceptances table
CREATE TABLE IF NOT EXISTS "public"."policy_acceptances" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" TEXT,
  "plan_request_id" TEXT,
  "user_id" TEXT,
  "actor_email" TEXT,
  "policy_type" TEXT NOT NULL,
  "policy_version" TEXT NOT NULL,
  "policy_content_hash" TEXT NOT NULL,
  "accepted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acceptance_source" TEXT NOT NULL,
  "acceptance_type" TEXT NOT NULL,
  "ip_address" TEXT,
  "user_agent" TEXT,
  CONSTRAINT "policy_acceptances_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_policy_acceptances_company_id"
  ON "public"."policy_acceptances" ("company_id");

CREATE INDEX IF NOT EXISTS "idx_policy_acceptances_plan_request_id"
  ON "public"."policy_acceptances" ("plan_request_id");

CREATE INDEX IF NOT EXISTS "idx_policy_acceptances_policy_type"
  ON "public"."policy_acceptances" ("policy_type");

-- 3. Lock down public.policy_acceptances: enable RLS and revoke PUBLIC/anon/authenticated access
ALTER TABLE "public"."policy_acceptances"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES
  ON TABLE "public"."policy_acceptances"
  FROM PUBLIC, anon, authenticated;
