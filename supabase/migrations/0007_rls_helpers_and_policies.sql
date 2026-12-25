-- ============================================================================
-- ServiceBondhu — Phase 7: RLS Helpers & Multi-Tenant Security Policies
-- File: 0007_rls_helpers_and_policies.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
--   - 0003_customers_and_appliances.sql
--   - 0004_service_jobs_technicians_and_history.sql
--   - 0005_billing_payments_corrections_and_refunds.sql
--   - 0006_support_access_and_audit_logs.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 7 ONLY):
--   1. Non-recursive private SECURITY DEFINER RLS helper functions (SET search_path = '')
--   2. Multi-tenant RLS policies across all 21 tables + v_job_financial_summary
--   3. Strict financial isolation (Owner & Manager only; Technicians blocked)
--   4. Audited Support Read enforcement (no direct PostgREST SELECT for Super Admin on tenant tables)
--   5. Direct write lockdown (Phase 8-10 Trusted RPCs perform mutations)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Non-Recursive RLS Helper Functions (private schema, SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 1a. Current authenticated user ID
CREATE OR REPLACE FUNCTION private.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT auth.uid();
$$;

-- 1b. Platform Super Admin verification (active user with platform flag)
CREATE OR REPLACE FUNCTION private.is_platform_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = (SELECT auth.uid())
      AND u.is_platform_super_admin = true
      AND u.status = 'active'
  );
$$;

-- 1c. Shop active check
CREATE OR REPLACE FUNCTION private.is_shop_active(p_organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = p_organization_id
      AND o.status = 'active'
  );
$$;

-- 1d. Active member of an active shop (also verifies central user is active)
CREATE OR REPLACE FUNCTION private.is_active_org_member(p_organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.users u ON u.id = om.user_id
    WHERE om.organization_id = p_organization_id
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1e. Current user's organization_member id for an active shop (NULL if inactive/non-member)
CREATE OR REPLACE FUNCTION private.get_org_member_id(p_organization_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT om.id
  FROM public.organization_members om
  JOIN public.organizations o ON o.id = om.organization_id
  JOIN public.users u ON u.id = om.user_id
  WHERE om.organization_id = p_organization_id
    AND om.user_id = (SELECT auth.uid())
    AND om.status = 'active'
    AND o.status = 'active'
    AND u.status = 'active'
  LIMIT 1;
$$;

-- 1f. Current user's role in an active shop (NULL if inactive/non-member)
CREATE OR REPLACE FUNCTION private.get_org_role(p_organization_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT om.role
  FROM public.organization_members om
  JOIN public.organizations o ON o.id = om.organization_id
  JOIN public.users u ON u.id = om.user_id
  WHERE om.organization_id = p_organization_id
    AND om.user_id = (SELECT auth.uid())
    AND om.status = 'active'
    AND o.status = 'active'
    AND u.status = 'active'
  LIMIT 1;
$$;

-- 1g. Role check against an active shop
CREATE OR REPLACE FUNCTION private.has_org_role(
  p_organization_id uuid,
  p_allowed_roles   text[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.users u ON u.id = om.user_id
    WHERE om.organization_id = p_organization_id
      AND om.user_id = (SELECT auth.uid())
      AND om.role = ANY (p_allowed_roles)
      AND om.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1h. Technician job assignment check (Primary or Supporting)
CREATE OR REPLACE FUNCTION private.is_assigned_to_job(
  p_organization_id uuid,
  p_job_id          uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.job_technicians jt
    JOIN public.organization_members om
      ON om.organization_id = jt.organization_id
     AND om.id = jt.member_id
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.users u ON u.id = om.user_id
    WHERE jt.organization_id = p_organization_id
      AND jt.job_id = p_job_id
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1i. Primary Technician check on a specific job
CREATE OR REPLACE FUNCTION private.is_primary_on_job(
  p_organization_id uuid,
  p_job_id          uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.job_technicians jt
    JOIN public.organization_members om
      ON om.organization_id = jt.organization_id
     AND om.id = jt.member_id
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.users u ON u.id = om.user_id
    WHERE jt.organization_id = p_organization_id
      AND jt.job_id = p_job_id
      AND jt.assignment_role = 'primary'
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1j. Technician payment collection permission check (used by UI / Phase 10 RPC)
CREATE OR REPLACE FUNCTION private.can_technician_collect_payment(p_organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.users u ON u.id = om.user_id
    WHERE om.organization_id = p_organization_id
      AND om.user_id = (SELECT auth.uid())
      AND om.role = 'technician'
      AND om.can_collect_payment = true
      AND om.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1k. Active Owner-approved Support Session check (DB server clock enforced)
CREATE OR REPLACE FUNCTION private.has_active_support_session(p_organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.support_access_sessions s
    JOIN public.organizations o ON o.id = s.organization_id
    JOIN public.users u ON u.id = s.super_admin_user_id
    WHERE s.organization_id = p_organization_id
      AND s.super_admin_user_id = (SELECT auth.uid())
      AND s.status = 'active'
      AND pg_catalog.now() < s.expires_at
      AND o.status = 'active'
      AND u.is_platform_super_admin = true
      AND u.status = 'active'
  );
$$;

-- 1l. Assigned customer visibility check for Technicians
CREATE OR REPLACE FUNCTION private.is_assigned_customer(
  p_organization_id uuid,
  p_customer_id     uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.service_jobs sj
    JOIN public.job_technicians jt
      ON jt.organization_id = sj.organization_id
     AND jt.job_id = sj.id
    JOIN public.organization_members om
      ON om.organization_id = jt.organization_id
     AND om.id = jt.member_id
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.users u ON u.id = om.user_id
    WHERE sj.organization_id = p_organization_id
      AND sj.customer_id = p_customer_id
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1m. Assigned appliance visibility check for Technicians
CREATE OR REPLACE FUNCTION private.is_assigned_appliance(
  p_organization_id uuid,
  p_appliance_id    uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.service_jobs sj
    JOIN public.job_technicians jt
      ON jt.organization_id = sj.organization_id
     AND jt.job_id = sj.id
    JOIN public.organization_members om
      ON om.organization_id = jt.organization_id
     AND om.id = jt.member_id
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.users u ON u.id = om.user_id
    WHERE sj.organization_id = p_organization_id
      AND sj.appliance_id = p_appliance_id
      AND om.user_id = (SELECT auth.uid())
      AND om.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1n. Owner/Manager visibility check for staff central user profiles within an active shop
CREATE OR REPLACE FUNCTION private.can_view_shop_user_profile(p_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members viewer
    JOIN public.organization_members target
      ON target.organization_id = viewer.organization_id
    JOIN public.organizations o ON o.id = viewer.organization_id
    JOIN public.users u ON u.id = viewer.user_id
    WHERE viewer.user_id = (SELECT auth.uid())
      AND viewer.role IN ('owner', 'manager')
      AND viewer.status = 'active'
      AND target.user_id = p_target_user_id
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- 1o. Technician coworker visibility check (only teammates assigned to the same job)
CREATE OR REPLACE FUNCTION private.shares_job_with_member(
  p_organization_id uuid,
  p_member_id       uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.job_technicians jt_self
    JOIN public.job_technicians jt_other
      ON jt_other.organization_id = jt_self.organization_id
     AND jt_other.job_id = jt_self.job_id
    JOIN public.organization_members om_self
      ON om_self.organization_id = jt_self.organization_id
     AND om_self.id = jt_self.member_id
    JOIN public.organizations o ON o.id = om_self.organization_id
    JOIN public.users u ON u.id = om_self.user_id
    WHERE jt_self.organization_id = p_organization_id
      AND jt_other.member_id = p_member_id
      AND om_self.user_id = (SELECT auth.uid())
      AND om_self.status = 'active'
      AND o.status = 'active'
      AND u.status = 'active'
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. Helper Function Execution Permissions (Least Privilege)
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION private.current_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_platform_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_shop_active(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_active_org_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.get_org_member_id(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.get_org_role(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.has_org_role(uuid, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_assigned_to_job(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_primary_on_job(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_technician_collect_payment(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.has_active_support_session(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_assigned_customer(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_assigned_appliance(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_view_shop_user_profile(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.shares_job_with_member(uuid, uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION private.current_user_id() FROM anon;
    REVOKE ALL ON FUNCTION private.is_platform_super_admin() FROM anon;
    REVOKE ALL ON FUNCTION private.is_shop_active(uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.is_active_org_member(uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.get_org_member_id(uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.get_org_role(uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.has_org_role(uuid, text[]) FROM anon;
    REVOKE ALL ON FUNCTION private.is_assigned_to_job(uuid, uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.is_primary_on_job(uuid, uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.can_technician_collect_payment(uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.has_active_support_session(uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.is_assigned_customer(uuid, uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.is_assigned_appliance(uuid, uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.can_view_shop_user_profile(uuid) FROM anon;
    REVOKE ALL ON FUNCTION private.shares_job_with_member(uuid, uuid) FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION private.current_user_id() TO authenticated;
    GRANT EXECUTE ON FUNCTION private.is_platform_super_admin() TO authenticated;
    GRANT EXECUTE ON FUNCTION private.is_shop_active(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.is_active_org_member(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.get_org_member_id(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.get_org_role(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.has_org_role(uuid, text[]) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.is_assigned_to_job(uuid, uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.is_primary_on_job(uuid, uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.can_technician_collect_payment(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.has_active_support_session(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.is_assigned_customer(uuid, uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.is_assigned_appliance(uuid, uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.can_view_shop_user_profile(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION private.shares_job_with_member(uuid, uuid) TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION private.current_user_id() TO service_role;
    GRANT EXECUTE ON FUNCTION private.is_platform_super_admin() TO service_role;
    GRANT EXECUTE ON FUNCTION private.is_shop_active(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.is_active_org_member(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.get_org_member_id(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.get_org_role(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.has_org_role(uuid, text[]) TO service_role;
    GRANT EXECUTE ON FUNCTION private.is_assigned_to_job(uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.is_primary_on_job(uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.can_technician_collect_payment(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.has_active_support_session(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.is_assigned_customer(uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.is_assigned_appliance(uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.can_view_shop_user_profile(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION private.shares_job_with_member(uuid, uuid) TO service_role;
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 3. RLS Policies — Identity, Organizations & Membership (Phase 2 Tables)
-- ----------------------------------------------------------------------------

-- 3a. public.users (Self, Super Admin, or Owner/Manager of shared active shop)
DROP POLICY IF EXISTS users_select_policy ON public.users;
CREATE POLICY users_select_policy
  ON public.users
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT private.is_platform_super_admin())
    OR (SELECT private.can_view_shop_user_profile(id))
  );

-- 3b. public.otp_verifications -> No policies (completely locked to service_role/RPC)
-- 3c. public.organization_counters -> No policies (completely locked to service_role/RPC)

-- 3d. public.organizations (Active members see active shops; Super Admin sees all shops)
DROP POLICY IF EXISTS organizations_select_policy ON public.organizations;
CREATE POLICY organizations_select_policy
  ON public.organizations
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_org_member(id))
    OR (SELECT private.is_platform_super_admin())
  );

-- 3e. public.organization_members
--     Owner & Manager see all staff in their active shop;
--     Technician sees own row + teammates on shared assigned jobs (no shop-wide enumeration).
DROP POLICY IF EXISTS org_members_select_policy ON public.organization_members;
CREATE POLICY org_members_select_policy
  ON public.organization_members
  FOR SELECT
  TO authenticated
  USING (
    (
      user_id = (SELECT auth.uid())
      AND status = 'active'
      AND (SELECT private.is_active_org_member(organization_id))
    )
    OR (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
    OR (
      status = 'active'
      AND (SELECT private.has_org_role(organization_id, ARRAY['technician']))
      AND (SELECT private.shares_job_with_member(organization_id, id))
    )
  );

-- 3f. public.staff_invitations (Owner only in active shop)
DROP POLICY IF EXISTS staff_invitations_select_policy ON public.staff_invitations;
CREATE POLICY staff_invitations_select_policy
  ON public.staff_invitations
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner']))
  );

-- ----------------------------------------------------------------------------
-- 4. RLS Policies — Customers & Appliances (Phase 3 Tables)
--    Note: Super Admin tenant reads MUST use audited Phase 8 Diagnostic RPC/API.
-- ----------------------------------------------------------------------------

-- 4a. public.customers
DROP POLICY IF EXISTS customers_select_policy ON public.customers;
CREATE POLICY customers_select_policy
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
    OR (
      (SELECT private.has_org_role(organization_id, ARRAY['technician']))
      AND (SELECT private.is_assigned_customer(organization_id, id))
    )
  );

-- 4b. public.appliances
DROP POLICY IF EXISTS appliances_select_policy ON public.appliances;
CREATE POLICY appliances_select_policy
  ON public.appliances
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
    OR (
      (SELECT private.has_org_role(organization_id, ARRAY['technician']))
      AND (SELECT private.is_assigned_appliance(organization_id, id))
    )
  );

-- ----------------------------------------------------------------------------
-- 5. RLS Policies — Service Jobs, Technicians & History (Phase 4 Tables)
-- ----------------------------------------------------------------------------

-- 5a. public.service_jobs (Owner/Manager see all shop jobs; Technicians see only assigned jobs)
DROP POLICY IF EXISTS service_jobs_select_policy ON public.service_jobs;
CREATE POLICY service_jobs_select_policy
  ON public.service_jobs
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
    OR (
      (SELECT private.has_org_role(organization_id, ARRAY['technician']))
      AND (SELECT private.is_assigned_to_job(organization_id, id))
    )
  );

-- 5b. public.job_technicians
DROP POLICY IF EXISTS job_technicians_select_policy ON public.job_technicians;
CREATE POLICY job_technicians_select_policy
  ON public.job_technicians
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
    OR (
      (SELECT private.has_org_role(organization_id, ARRAY['technician']))
      AND (SELECT private.is_assigned_to_job(organization_id, job_id))
    )
  );

-- 5c. public.job_technician_history (Owner & Manager only)
DROP POLICY IF EXISTS job_technician_history_select_policy ON public.job_technician_history;
CREATE POLICY job_technician_history_select_policy
  ON public.job_technician_history
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
  );

-- 5d. public.job_status_history (Owner/Manager all; Technician own assigned jobs)
DROP POLICY IF EXISTS job_status_history_select_policy ON public.job_status_history;
CREATE POLICY job_status_history_select_policy
  ON public.job_status_history
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
    OR (
      (SELECT private.has_org_role(organization_id, ARRAY['technician']))
      AND (SELECT private.is_assigned_to_job(organization_id, job_id))
    )
  );

-- 5e. public.job_work_notes (Read & Append-Only Insert for Owner/Manager & Assigned Primary/Supporting Techs)
DROP POLICY IF EXISTS job_work_notes_select_policy ON public.job_work_notes;
CREATE POLICY job_work_notes_select_policy
  ON public.job_work_notes
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
    OR (
      (SELECT private.has_org_role(organization_id, ARRAY['technician']))
      AND (SELECT private.is_assigned_to_job(organization_id, job_id))
    )
  );

-- Permit authenticated INSERT on job_work_notes ONLY under strict RLS WITH CHECK;
-- UPDATE and DELETE remain permanently revoked and blocked by trigger.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT INSERT ON TABLE public.job_work_notes TO authenticated;
  END IF;
END
$$;

DROP POLICY IF EXISTS job_work_notes_insert_policy ON public.job_work_notes;
CREATE POLICY job_work_notes_insert_policy
  ON public.job_work_notes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    author_member_id = (SELECT private.get_org_member_id(organization_id))
    AND (
      (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
      OR (
        (SELECT private.has_org_role(organization_id, ARRAY['technician']))
        AND (SELECT private.is_assigned_to_job(organization_id, job_id))
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 6. RLS Policies — Financial Tables & View (Phase 5 Tables)
--    Strictly Owner & Manager only; Technicians & direct Super Admin blocked.
-- ----------------------------------------------------------------------------

-- 6a. public.job_bills
DROP POLICY IF EXISTS job_bills_select_policy ON public.job_bills;
CREATE POLICY job_bills_select_policy
  ON public.job_bills
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
  );

-- 6b. public.bill_correction_requests
DROP POLICY IF EXISTS bill_correction_requests_select_policy ON public.bill_correction_requests;
CREATE POLICY bill_correction_requests_select_policy
  ON public.bill_correction_requests
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
  );

-- 6c. public.bill_correction_history
DROP POLICY IF EXISTS bill_correction_history_select_policy ON public.bill_correction_history;
CREATE POLICY bill_correction_history_select_policy
  ON public.bill_correction_history
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
  );

-- 6d. public.payments
DROP POLICY IF EXISTS payments_select_policy ON public.payments;
CREATE POLICY payments_select_policy
  ON public.payments
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
  );

-- 6e. public.payment_correction_requests
DROP POLICY IF EXISTS payment_correction_requests_select_policy ON public.payment_correction_requests;
CREATE POLICY payment_correction_requests_select_policy
  ON public.payment_correction_requests
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
  );

-- 6f. public.refunds
DROP POLICY IF EXISTS refunds_select_policy ON public.refunds;
CREATE POLICY refunds_select_policy
  ON public.refunds
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner', 'manager']))
  );

-- 6g. public.v_job_financial_summary (Gate view strictly to Owner & Manager while preserving security_invoker)
CREATE OR REPLACE VIEW public.v_job_financial_summary
WITH (security_invoker = true)
AS
WITH payment_totals AS (
  SELECT
    p.job_id,
    COALESCE(SUM(p.amount), 0)::numeric(12, 2) AS total_paid
  FROM public.payments p
  WHERE p.status = 'valid'
  GROUP BY p.job_id
),
refund_totals AS (
  SELECT
    r.job_id,
    COALESCE(SUM(r.amount) FILTER (WHERE r.status = 'approved'), 0)::numeric(12, 2) AS total_refunded,
    COALESCE(SUM(r.amount) FILTER (WHERE r.status = 'pending_approval'), 0)::numeric(12, 2) AS pending_refund_amount
  FROM public.refunds r
  GROUP BY r.job_id
),
base AS (
  SELECT
    sj.id AS job_id,
    sj.organization_id,
    sj.job_number,
    sj.status AS job_status,
    jb.id AS bill_id,
    (jb.id IS NOT NULL) AS bill_exists,
    jb.bill_type,
    jb.final_bill AS raw_final_bill,
    CASE
      WHEN sj.status = 'Cancelled' THEN 0::numeric(12, 2)
      WHEN jb.id IS NOT NULL THEN jb.final_bill
      ELSE NULL::numeric(12, 2)
    END AS effective_final_bill,
    COALESCE(pt.total_paid, 0)::numeric(12, 2) AS total_paid,
    COALESCE(rt.total_refunded, 0)::numeric(12, 2) AS total_refunded,
    COALESCE(rt.pending_refund_amount, 0)::numeric(12, 2) AS pending_refund_amount,
    (COALESCE(pt.total_paid, 0) - COALESCE(rt.total_refunded, 0))::numeric(12, 2) AS net_paid
  FROM public.service_jobs sj
  LEFT JOIN public.job_bills jb ON jb.job_id = sj.id
  LEFT JOIN payment_totals pt ON pt.job_id = sj.id
  LEFT JOIN refund_totals rt ON rt.job_id = sj.id
  WHERE (SELECT private.has_org_role(sj.organization_id, ARRAY['owner', 'manager']))
)
SELECT
  b.job_id,
  b.organization_id,
  b.job_number,
  b.job_status,
  b.bill_id,
  b.bill_exists,
  b.bill_type,
  b.raw_final_bill,
  b.effective_final_bill,
  b.total_paid,
  b.total_refunded,
  b.net_paid,
  b.pending_refund_amount,
  CASE
    WHEN b.effective_final_bill IS NULL THEN 0::numeric(12, 2)
    ELSE GREATEST(b.effective_final_bill - b.net_paid, 0)::numeric(12, 2)
  END AS due_amount,
  CASE
    WHEN b.job_status = 'Cancelled' THEN GREATEST(b.net_paid, 0)::numeric(12, 2)
    WHEN b.effective_final_bill IS NOT NULL THEN GREATEST(b.net_paid - b.effective_final_bill, 0)::numeric(12, 2)
    ELSE 0::numeric(12, 2)
  END AS refundable_amount,
  CASE
    WHEN b.job_status = 'Cancelled' THEN
      CASE
        WHEN b.net_paid > 0 THEN 'No Charge'
        WHEN b.bill_exists THEN 'No Charge'
        ELSE 'Unbilled'
      END
    WHEN NOT b.bill_exists THEN
      CASE
        WHEN b.net_paid > 0 THEN 'Advance Collected'
        ELSE 'Unbilled'
      END
    WHEN b.effective_final_bill = 0 THEN 'No Charge'
    WHEN b.net_paid <= 0 THEN 'Unpaid'
    WHEN b.net_paid < b.effective_final_bill THEN 'Partial'
    ELSE 'Paid'
  END AS job_payment_status
FROM base b;

-- ----------------------------------------------------------------------------
-- 7. RLS Policies — Support Access & Audit Logs (Phase 6 Tables)
-- ----------------------------------------------------------------------------

-- 7a. public.support_access_sessions (Active Shop Owner sees shop sessions; Super Admin sees own sessions)
DROP POLICY IF EXISTS support_access_sessions_select_policy ON public.support_access_sessions;
CREATE POLICY support_access_sessions_select_policy
  ON public.support_access_sessions
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_org_role(organization_id, ARRAY['owner']))
    OR (
      (SELECT private.is_platform_super_admin())
      AND super_admin_user_id = (SELECT auth.uid())
    )
  );

-- 7b. public.audit_logs (Active Shop Owner sees shop logs; Super Admin sees platform/own session logs)
DROP POLICY IF EXISTS audit_logs_select_policy ON public.audit_logs;
CREATE POLICY audit_logs_select_policy
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    (
      organization_id IS NOT NULL
      AND (SELECT private.has_org_role(organization_id, ARRAY['owner']))
    )
    OR (
      (SELECT private.is_platform_super_admin())
      AND (
        organization_id IS NULL
        OR actor_user_id = (SELECT auth.uid())
      )
    )
  );

COMMIT;
