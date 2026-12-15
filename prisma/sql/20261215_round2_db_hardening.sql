-- Round 2 Database Security Hardening Migration (public schema only; does NOT touch Supabase `auth` schema).
-- Safe & idempotent: does not delete any customer, employee, or attendance records.

BEGIN;

-- 1. Enforce database-level append-only immutability on public.policy_acceptances
CREATE OR REPLACE FUNCTION public.prevent_policy_acceptance_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'public.policy_acceptances is append-only and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_policy_acceptances_no_update ON public.policy_acceptances;
CREATE TRIGGER trg_policy_acceptances_no_update
  BEFORE UPDATE ON public.policy_acceptances
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_policy_acceptance_mutation();

DROP TRIGGER IF EXISTS trg_policy_acceptances_no_delete ON public.policy_acceptances;
CREATE TRIGGER trg_policy_acceptances_no_delete
  BEFORE DELETE ON public.policy_acceptances
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_policy_acceptance_mutation();

-- 2. Revoke PUBLIC, anon, and authenticated grants on all server-only public tables
--    (Application connects exclusively via server-side Prisma `postgres` role)
REVOKE ALL PRIVILEGES ON TABLE
  public.policy_acceptances,
  public.plan_requests,
  public.authentication,
  public.company_details,
  public.employee_details,
  public."AttendanceRecord",
  public."AttendanceLink",
  public.company_branches,
  public.company_festivals
FROM PUBLIC, anon, authenticated;

-- 3. Disable hardcoded demo admin account if present (preserves all records without deleting data)
UPDATE public.authentication
SET status = 'inactive'
WHERE lower(email) = 'admin@example.com'
  AND status = 'active';

COMMIT;
