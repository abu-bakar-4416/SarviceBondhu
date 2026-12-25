-- ============================================================================
-- ServiceBondhu — Phase 2: Central Identity, OTP, Organizations & Members
-- File: 0002_users_otp_organizations_and_members.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On: 0001_extensions_private_schema_and_utilities.sql, auth.users
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 2 ONLY):
--   1. public.users
--   2. public.otp_verifications
--   3. public.organizations
--   4. public.organization_counters
--   5. public.organization_members
--   6. public.staff_invitations
--   + Constraints, Indexes, Triggers, Default-Deny RLS & Privilege Hardening
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. public.users (Central Identity, 1:1 with auth.users)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.users (
  id                      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  mobile_number           text NOT NULL,
  full_name               text NOT NULL,
  email                   text,
  is_platform_super_admin boolean NOT NULL DEFAULT false,
  status                  text NOT NULL DEFAULT 'active',
  password_set_at         timestamptz,
  last_login_at           timestamptz,
  failed_login_attempts   integer NOT NULL DEFAULT 0,
  locked_until            timestamptz,
  created_at              timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at              timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT users_mobile_number_key UNIQUE (mobile_number),
  CONSTRAINT users_mobile_number_chk CHECK (mobile_number ~ '^01[3-9][0-9]{8}$'),
  CONSTRAINT users_full_name_chk CHECK (length(trim(full_name)) > 0),
  CONSTRAINT users_email_chk CHECK (email IS NULL OR length(trim(email)) > 0),
  CONSTRAINT users_status_chk CHECK (status IN ('active', 'locked', 'suspended')),
  CONSTRAINT users_failed_login_attempts_chk CHECK (failed_login_attempts >= 0)
);

COMMENT ON TABLE public.users IS
  'Central user identity mapped 1:1 to auth.users; supports multi-shop membership and platform super admin flag.';

CREATE INDEX IF NOT EXISTS idx_users_status
  ON public.users (status);

CREATE INDEX IF NOT EXISTS idx_users_super_admins
  ON public.users (id)
  WHERE is_platform_super_admin = true;

DROP TRIGGER IF EXISTS trg_users_set_updated_at ON public.users;
CREATE TRIGGER trg_users_set_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_users_prevent_hard_delete ON public.users;
CREATE TRIGGER trg_users_prevent_hard_delete
  BEFORE DELETE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 2. public.otp_verifications (Ephemeral Hashed OTP Lifecycle)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.otp_verifications (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mobile_number text NOT NULL,
  purpose       text NOT NULL,
  otp_hash      text NOT NULL,
  expires_at    timestamptz NOT NULL,
  attempts      smallint NOT NULL DEFAULT 0,
  max_attempts  smallint NOT NULL DEFAULT 5,
  user_id       uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  verified_at   timestamptz,
  consumed_at   timestamptz,
  ip_address    inet,
  created_at    timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT otp_verifications_mobile_chk CHECK (mobile_number ~ '^01[3-9][0-9]{8}$'),
  CONSTRAINT otp_verifications_purpose_chk CHECK (
    purpose IN ('owner_registration', 'staff_invitation', 'password_reset')
  ),
  CONSTRAINT otp_verifications_otp_hash_chk CHECK (length(trim(otp_hash)) > 0),
  CONSTRAINT otp_verifications_max_attempts_chk CHECK (max_attempts > 0),
  CONSTRAINT otp_verifications_attempts_chk CHECK (attempts >= 0 AND attempts <= max_attempts),
  CONSTRAINT otp_verifications_expires_chk CHECK (expires_at > created_at),
  CONSTRAINT otp_verifications_consumed_chk CHECK (consumed_at IS NULL OR verified_at IS NOT NULL)
);

COMMENT ON TABLE public.otp_verifications IS
  'Short-lived hashed OTP records for owner registration, staff invitation, and password reset; never exposed to anon/authenticated.';

CREATE INDEX IF NOT EXISTS idx_otp_verifications_lookup
  ON public.otp_verifications (mobile_number, purpose, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_otp_verifications_user_id
  ON public.otp_verifications (user_id)
  WHERE user_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. public.organizations (Service Shops / Tenants)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organizations (
  id                      uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  name                    text NOT NULL,
  phone                   text NOT NULL,
  address                 text,
  area                    text,
  logo_url                text,
  invoice_footer_note     text,
  status                  text NOT NULL DEFAULT 'active',
  subscription_plan       text NOT NULL DEFAULT 'trial',
  subscription_status     text NOT NULL DEFAULT 'active',
  subscription_starts_at  timestamptz,
  subscription_expires_at timestamptz,
  created_via             text NOT NULL,
  created_by_user_id      uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  status_reason           text,
  status_changed_at       timestamptz,
  status_changed_by       uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at              timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at              timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT organizations_name_chk CHECK (length(trim(name)) > 0),
  CONSTRAINT organizations_phone_chk CHECK (phone ~ '^01[3-9][0-9]{8}$'),
  CONSTRAINT organizations_status_chk CHECK (status IN ('active', 'suspended', 'deactivated')),
  CONSTRAINT organizations_sub_plan_chk CHECK (length(trim(subscription_plan)) > 0),
  CONSTRAINT organizations_sub_status_chk CHECK (
    subscription_status IN ('trial', 'active', 'past_due', 'expired', 'cancelled')
  ),
  CONSTRAINT organizations_sub_dates_chk CHECK (
    subscription_expires_at IS NULL
    OR subscription_starts_at IS NULL
    OR subscription_expires_at >= subscription_starts_at
  ),
  CONSTRAINT organizations_created_via_chk CHECK (
    created_via IN ('self_registration', 'super_admin')
  )
);

COMMENT ON TABLE public.organizations IS
  'Multi-tenant service shops with active/suspended/deactivated lifecycle and subscription state.';

CREATE INDEX IF NOT EXISTS idx_organizations_status_created
  ON public.organizations (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_organizations_created_by
  ON public.organizations (created_by_user_id);

CREATE INDEX IF NOT EXISTS idx_organizations_status_changed_by
  ON public.organizations (status_changed_by)
  WHERE status_changed_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_organizations_sub_expiry
  ON public.organizations (subscription_status, subscription_expires_at)
  WHERE subscription_expires_at IS NOT NULL;

DROP TRIGGER IF EXISTS trg_organizations_set_updated_at ON public.organizations;
CREATE TRIGGER trg_organizations_set_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_organizations_prevent_hard_delete ON public.organizations;
CREATE TRIGGER trg_organizations_prevent_hard_delete
  BEFORE DELETE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 4. public.organization_counters (Atomic Per-Shop Job Sequence)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organization_counters (
  organization_id   uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE RESTRICT,
  last_job_sequence bigint NOT NULL DEFAULT 0,
  updated_at        timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT organization_counters_seq_chk CHECK (last_job_sequence >= 0)
);

COMMENT ON TABLE public.organization_counters IS
  'Isolated per-organization sequence counter for race-free sequential job_number generation without locking organizations rows.';

DROP TRIGGER IF EXISTS trg_organization_counters_set_updated_at ON public.organization_counters;
CREATE TRIGGER trg_organization_counters_set_updated_at
  BEFORE UPDATE ON public.organization_counters
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_organization_counters_prevent_hard_delete ON public.organization_counters;
CREATE TRIGGER trg_organization_counters_prevent_hard_delete
  BEFORE DELETE ON public.organization_counters
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 5. public.organization_members (Multi-Shop Roles, Permissions & Lifecycle)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organization_members (
  id                  uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id     uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  user_id             uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  role                text NOT NULL,
  can_collect_payment boolean NOT NULL DEFAULT false,
  status              text NOT NULL DEFAULT 'active',
  display_name        text,
  specialization      text[],
  status_reason       text,
  suspended_at        timestamptz,
  deactivated_at      timestamptz,
  reactivated_at      timestamptz,
  status_changed_by   uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  joined_at           timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at          timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT organization_members_org_user_key UNIQUE (organization_id, user_id),
  CONSTRAINT organization_members_org_id_key UNIQUE (organization_id, id),
  CONSTRAINT organization_members_role_chk CHECK (role IN ('owner', 'manager', 'technician')),
  CONSTRAINT organization_members_status_chk CHECK (status IN ('active', 'suspended', 'deactivated')),
  CONSTRAINT organization_members_tech_payment_chk CHECK (
    role = 'technician' OR can_collect_payment = false
  )
);

COMMENT ON TABLE public.organization_members IS
  'Many-to-many user-to-shop membership carrying shop-specific role, per-technician payment permission, and distinct active/suspended/deactivated status.';

CREATE INDEX IF NOT EXISTS idx_org_members_user_status
  ON public.organization_members (user_id, status);

CREATE INDEX IF NOT EXISTS idx_org_members_org_role_status
  ON public.organization_members (organization_id, role, status);

CREATE INDEX IF NOT EXISTS idx_org_members_status_changed_by
  ON public.organization_members (status_changed_by)
  WHERE status_changed_by IS NOT NULL;

DROP TRIGGER IF EXISTS trg_organization_members_set_updated_at ON public.organization_members;
CREATE TRIGGER trg_organization_members_set_updated_at
  BEFORE UPDATE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_organization_members_prevent_hard_delete ON public.organization_members;
CREATE TRIGGER trg_organization_members_prevent_hard_delete
  BEFORE DELETE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 6. public.staff_invitations (Shop-Level OTP Staff Onboarding)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.staff_invitations (
  id                  uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id     uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  invitee_name        text NOT NULL,
  mobile_number       text NOT NULL,
  target_role         text NOT NULL,
  can_collect_payment boolean NOT NULL DEFAULT false,
  specialization      text[],
  status              text NOT NULL DEFAULT 'pending',
  expires_at          timestamptz NOT NULL,
  invited_by_user_id  uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  accepted_user_id    uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  accepted_at         timestamptz,
  cancelled_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at          timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT staff_invitations_name_chk CHECK (length(trim(invitee_name)) > 0),
  CONSTRAINT staff_invitations_mobile_chk CHECK (mobile_number ~ '^01[3-9][0-9]{8}$'),
  CONSTRAINT staff_invitations_role_chk CHECK (target_role IN ('manager', 'technician')),
  CONSTRAINT staff_invitations_status_chk CHECK (
    status IN ('pending', 'accepted', 'expired', 'cancelled')
  ),
  CONSTRAINT staff_invitations_mgr_payment_chk CHECK (
    target_role <> 'manager' OR can_collect_payment = false
  ),
  CONSTRAINT staff_invitations_expires_chk CHECK (expires_at > created_at),
  CONSTRAINT staff_invitations_accepted_chk CHECK (
    status <> 'accepted' OR (accepted_user_id IS NOT NULL AND accepted_at IS NOT NULL)
  ),
  CONSTRAINT staff_invitations_cancelled_chk CHECK (
    status <> 'cancelled' OR cancelled_at IS NOT NULL
  )
);

COMMENT ON TABLE public.staff_invitations IS
  'Tracks shop-level manager and technician invitations separate from ephemeral OTP hashes.';

-- Only one pending invitation per mobile number within the same shop
CREATE UNIQUE INDEX IF NOT EXISTS uidx_staff_invitations_pending_mobile
  ON public.staff_invitations (organization_id, mobile_number)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_staff_invitations_org_status
  ON public.staff_invitations (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_mobile_pending
  ON public.staff_invitations (mobile_number, expires_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_staff_invitations_invited_by
  ON public.staff_invitations (invited_by_user_id);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_accepted_user
  ON public.staff_invitations (accepted_user_id)
  WHERE accepted_user_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_staff_invitations_set_updated_at ON public.staff_invitations;
CREATE TRIGGER trg_staff_invitations_set_updated_at
  BEFORE UPDATE ON public.staff_invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_staff_invitations_prevent_hard_delete ON public.staff_invitations;
CREATE TRIGGER trg_staff_invitations_prevent_hard_delete
  BEFORE DELETE ON public.staff_invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 7. Default-Deny RLS & Privilege Hardening (Phase 7 Adds Full Policies)
-- ----------------------------------------------------------------------------

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.users FROM PUBLIC;
REVOKE ALL ON TABLE public.otp_verifications FROM PUBLIC;
REVOKE ALL ON TABLE public.organizations FROM PUBLIC;
REVOKE ALL ON TABLE public.organization_counters FROM PUBLIC;
REVOKE ALL ON TABLE public.organization_members FROM PUBLIC;
REVOKE ALL ON TABLE public.staff_invitations FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.users FROM anon;
    REVOKE ALL ON TABLE public.otp_verifications FROM anon;
    REVOKE ALL ON TABLE public.organizations FROM anon;
    REVOKE ALL ON TABLE public.organization_counters FROM anon;
    REVOKE ALL ON TABLE public.organization_members FROM anon;
    REVOKE ALL ON TABLE public.staff_invitations FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- Direct writes on Phase 2 security/identity tables are blocked; Phase 8 RPCs handle mutations.
    -- otp_verifications and organization_counters remain completely inaccessible to authenticated.
    REVOKE ALL ON TABLE public.otp_verifications FROM authenticated;
    REVOKE ALL ON TABLE public.organization_counters FROM authenticated;

    REVOKE INSERT, UPDATE, DELETE ON TABLE public.users FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.organizations FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.organization_members FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.staff_invitations FROM authenticated;

    GRANT SELECT ON TABLE public.users TO authenticated;
    GRANT SELECT ON TABLE public.organizations TO authenticated;
    GRANT SELECT ON TABLE public.organization_members TO authenticated;
    GRANT SELECT ON TABLE public.staff_invitations TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE public.users TO service_role;
    GRANT ALL ON TABLE public.otp_verifications TO service_role;
    GRANT ALL ON TABLE public.organizations TO service_role;
    GRANT ALL ON TABLE public.organization_counters TO service_role;
    GRANT ALL ON TABLE public.organization_members TO service_role;
    GRANT ALL ON TABLE public.staff_invitations TO service_role;
  END IF;
END
$$;

COMMIT;
