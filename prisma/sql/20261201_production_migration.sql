-- Idempotent production migration for public schema only (does NOT touch Supabase `auth` schema).
-- Safe to re-run multiple times.

-- 1. Add new columns to public.company_details with non-breaking defaults
ALTER TABLE "public"."company_details"
  ADD COLUMN IF NOT EXISTS "plan_id" TEXT NOT NULL DEFAULT 'plan-b',
  ADD COLUMN IF NOT EXISTS "attendance_mode" TEXT NOT NULL DEFAULT 'with_photo',
  ADD COLUMN IF NOT EXISTS "geofence_mode" TEXT NOT NULL DEFAULT 'strict',
  ADD COLUMN IF NOT EXISTS "shift_standard" TEXT NOT NULL DEFAULT '8_hours',
  ADD COLUMN IF NOT EXISTS "onboarded" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "location_saved" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "generated_password" TEXT;

-- 2. Ensure existing registered companies are marked onboarded so they are NOT sent back to /onboarding
UPDATE "public"."company_details"
SET "onboarded" = true
WHERE "onboarded" = false;

UPDATE "public"."company_details"
SET "location_saved" = true
WHERE "location_saved" = false
  AND "office_latitude" IS NOT NULL
  AND "office_longitude" IS NOT NULL
  AND NOT ("office_latitude" = 28.6139 AND "office_longitude" = 77.209);

-- 3. Create public.plan_requests table
CREATE TABLE IF NOT EXISTS "public"."plan_requests" (
  "id" TEXT NOT NULL,
  "plan_id" TEXT NOT NULL,
  "plan_name" TEXT NOT NULL,
  "employee_limit" INTEGER NOT NULL,
  "base_price" DOUBLE PRECISION NOT NULL,
  "gst_amount" DOUBLE PRECISION NOT NULL,
  "total_amount" DOUBLE PRECISION NOT NULL,
  "admin_name" TEXT NOT NULL,
  "admin_email" TEXT NOT NULL,
  "admin_phone" TEXT NOT NULL,
  "company_name" TEXT NOT NULL,
  "address" TEXT NOT NULL DEFAULT '',
  "attendance_mode" TEXT NOT NULL DEFAULT 'with_photo',
  "status" TEXT NOT NULL DEFAULT 'pending',
  "rejection_reason" TEXT,
  "generated_password" TEXT,
  "company_id" TEXT,
  "approved_at" TIMESTAMPTZ(6),
  "onboarded" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "plan_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_plan_requests_admin_email"
  ON "public"."plan_requests" ("admin_email");

CREATE INDEX IF NOT EXISTS "idx_plan_requests_company_id"
  ON "public"."plan_requests" ("company_id");
