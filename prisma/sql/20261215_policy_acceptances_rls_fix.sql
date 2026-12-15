-- Corrective security migration for existing Supabase installations.
-- Locks down public.policy_acceptances so only server-side roles (postgres / service_role) can access it.

BEGIN;

ALTER TABLE public.policy_acceptances
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES
  ON TABLE public.policy_acceptances
  FROM PUBLIC, anon, authenticated;

COMMIT;
