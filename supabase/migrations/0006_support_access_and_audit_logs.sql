-- ============================================================================
-- ServiceBondhu — Phase 6: Super Admin Support Access & Central Audit Logs
-- File: 0006_support_access_and_audit_logs.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 6 ONLY):
--   1. public.support_access_sessions (Owner consent, <= 60 min, read-only, active-shop only)
--   2. public.audit_logs (Immutable central audit trail, secret-key rejection)
--   3. private.write_audit_log() (Sanitized audit interface for Phase 8/9/10 RPCs & Support API)
--   4. private.assert_active_support_session() (Trusted DB time expiry check + auto-expire)
--   + Trigger Guards, Indexes, Default-Deny RLS & Privilege Hardening
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. public.support_access_sessions (Owner-Approved Temporary Support Access)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.support_access_sessions (
  id                    uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  super_admin_user_id   uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reason                text NOT NULL,
  status                text NOT NULL DEFAULT 'requested',
  approved_by_member_id uuid,
  starts_at             timestamptz,
  expires_at            timestamptz,
  ended_at              timestamptz,
  rejection_reason      text,
  created_at            timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at            timestamptz NOT NULL DEFAULT pg_catalog.now(),

  -- Required by audit_logs Composite FK to ensure session belongs to same organization
  CONSTRAINT support_sessions_org_id_key UNIQUE (organization_id, id),

  -- Ensures approver member belongs to the exact same organization
  CONSTRAINT support_sessions_approved_by_fk
    FOREIGN KEY (organization_id, approved_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT support_sessions_reason_chk CHECK (length(trim(reason)) > 0),
  CONSTRAINT support_sessions_status_chk CHECK (
    status IN ('requested', 'active', 'expired', 'closed_by_admin', 'revoked_by_owner', 'rejected')
  ),
  -- Max 1 hour (60 minutes) duration enforced at database constraint level
  CONSTRAINT support_sessions_duration_chk CHECK (
    expires_at IS NULL
    OR (
      starts_at IS NOT NULL
      AND expires_at > starts_at
      AND expires_at <= starts_at + interval '60 minutes'
    )
  ),
  -- Owner approval & timestamps required for active or post-active lifecycle states
  CONSTRAINT support_sessions_active_meta_chk CHECK (
    status NOT IN ('active', 'expired', 'closed_by_admin', 'revoked_by_owner')
    OR (
      approved_by_member_id IS NOT NULL
      AND starts_at IS NOT NULL
      AND expires_at IS NOT NULL
    )
  )
);

COMMENT ON TABLE public.support_access_sessions IS
  'Tracks Owner-approved, read-only, max 60-minute support access sessions for Platform Super Admin. Prohibited on deactivated/suspended shops.';

-- Prevent accidental multiple active support sessions on the same shop
CREATE UNIQUE INDEX IF NOT EXISTS uidx_support_sessions_one_active_per_org
  ON public.support_access_sessions (organization_id)
  WHERE status = 'active';

-- Prevent duplicate open pending requests by the same Super Admin on the same shop
CREATE UNIQUE INDEX IF NOT EXISTS uidx_support_sessions_one_requested_per_admin_org
  ON public.support_access_sessions (organization_id, super_admin_user_id)
  WHERE status = 'requested';

CREATE INDEX IF NOT EXISTS idx_support_sessions_org_status
  ON public.support_access_sessions (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_sessions_admin_active
  ON public.support_access_sessions (super_admin_user_id, expires_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_support_sessions_approved_by
  ON public.support_access_sessions (organization_id, approved_by_member_id)
  WHERE approved_by_member_id IS NOT NULL;

-- Database-level guard: active shop check, active Super Admin check, Owner-only consent, no reopen
CREATE OR REPLACE FUNCTION private.guard_support_sessions_before_insert()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_org_status        text;
  v_is_super_admin    boolean;
  v_admin_user_status text;
BEGIN
  -- Support access requests must start in 'requested' state (cannot bypass Owner consent)
  IF NEW.status <> 'requested' THEN
    RAISE EXCEPTION
      'Support access sessions must start with status = requested and require explicit Owner approval.'
      USING ERRCODE = '42501';
  END IF;

  SELECT o.status
  INTO v_org_status
  FROM public.organizations o
  WHERE o.id = NEW.organization_id;

  IF v_org_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION
      'Support access cannot be requested for non-active shop % (status: %).',
      NEW.organization_id,
      COALESCE(v_org_status, 'missing')
      USING ERRCODE = '42501';
  END IF;

  SELECT u.is_platform_super_admin, u.status
  INTO v_is_super_admin, v_admin_user_status
  FROM public.users u
  WHERE u.id = NEW.super_admin_user_id;

  IF COALESCE(v_is_super_admin, false) IS NOT TRUE OR v_admin_user_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION
      'User % is not an active Platform Super Admin.',
      NEW.super_admin_user_id
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.guard_support_sessions_before_update()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_org_status      text;
  v_approver_role   text;
  v_approver_status text;
BEGIN
  IF OLD.status IN ('expired', 'closed_by_admin', 'revoked_by_owner', 'rejected') THEN
    RAISE EXCEPTION
      'Support access session % is in terminal status (%) and cannot be modified or reopened.',
      OLD.id,
      OLD.status
      USING ERRCODE = '42501';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.super_admin_user_id IS DISTINCT FROM OLD.super_admin_user_id
     OR NEW.reason IS DISTINCT FROM OLD.reason
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION
      'Immutable support session attributes cannot be altered.'
      USING ERRCODE = '42501';
  END IF;

  -- Enforce valid lifecycle state transitions
  IF NOT (
    (OLD.status = 'requested' AND NEW.status IN ('active', 'rejected'))
    OR (OLD.status = 'active' AND NEW.status IN ('active', 'expired', 'closed_by_admin', 'revoked_by_owner'))
  ) THEN
    RAISE EXCEPTION
      'Invalid support session transition from % to % on session %.',
      OLD.status,
      NEW.status,
      OLD.id
      USING ERRCODE = '42501';
  END IF;

  -- When approving or extending an active session, verify shop is active & approver is active Owner
  IF NEW.status = 'active' THEN
    SELECT o.status
    INTO v_org_status
    FROM public.organizations o
    WHERE o.id = NEW.organization_id;

    IF v_org_status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION
        'Cannot activate support session on non-active shop % (status: %).',
        NEW.organization_id,
        COALESCE(v_org_status, 'missing')
        USING ERRCODE = '42501';
    END IF;

    SELECT om.role, om.status
    INTO v_approver_role, v_approver_status
    FROM public.organization_members om
    WHERE om.organization_id = NEW.organization_id
      AND om.id = NEW.approved_by_member_id;

    IF v_approver_role IS DISTINCT FROM 'owner' OR v_approver_status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION
        'Explicit approval from an active Shop Owner is required for Support Access.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_support_sessions_before_insert ON public.support_access_sessions;
CREATE TRIGGER trg_support_sessions_before_insert
  BEFORE INSERT ON public.support_access_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_support_sessions_before_insert();

DROP TRIGGER IF EXISTS trg_support_sessions_before_update ON public.support_access_sessions;
CREATE TRIGGER trg_support_sessions_before_update
  BEFORE UPDATE ON public.support_access_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_support_sessions_before_update();

DROP TRIGGER IF EXISTS trg_support_sessions_set_updated_at ON public.support_access_sessions;
CREATE TRIGGER trg_support_sessions_set_updated_at
  BEFORE UPDATE ON public.support_access_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_support_sessions_prevent_hard_delete ON public.support_access_sessions;
CREATE TRIGGER trg_support_sessions_prevent_hard_delete
  BEFORE DELETE ON public.support_access_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 2. public.audit_logs (Immutable Central Audit Trail)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id    uuid REFERENCES public.organizations(id) ON DELETE RESTRICT,
  actor_user_id      uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  actor_member_id    uuid,
  actor_role         text NOT NULL,
  support_session_id uuid,
  entity_type        text NOT NULL,
  entity_id          text NOT NULL,
  action             text NOT NULL,
  old_data           jsonb,
  new_data           jsonb,
  reason             text,
  metadata           jsonb,
  created_at         timestamptz NOT NULL DEFAULT pg_catalog.now(),

  -- Composite FKs when optional shop-scoped references are provided (MATCH SIMPLE)
  CONSTRAINT audit_logs_actor_member_fk
    FOREIGN KEY (organization_id, actor_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT audit_logs_support_session_fk
    FOREIGN KEY (organization_id, support_session_id)
    REFERENCES public.support_access_sessions(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT audit_logs_actor_role_chk CHECK (
    actor_role IN ('super_admin', 'owner', 'manager', 'technician', 'system')
  ),
  CONSTRAINT audit_logs_entity_type_chk CHECK (length(trim(entity_type)) > 0),
  CONSTRAINT audit_logs_entity_id_chk CHECK (length(trim(entity_id)) > 0),
  CONSTRAINT audit_logs_action_chk CHECK (length(trim(action)) > 0),
  -- Defense-in-depth: reject top-level secret/credential keys in audit payloads
  CONSTRAINT audit_logs_no_secrets_chk CHECK (
    NOT (
      COALESCE(old_data, '{}'::jsonb) ?| ARRAY[
        'password', 'password_hash', 'otp', 'otp_hash',
        'token', 'access_token', 'refresh_token',
        'secret', 'api_key', 'service_role_key'
      ]
      OR COALESCE(new_data, '{}'::jsonb) ?| ARRAY[
        'password', 'password_hash', 'otp', 'otp_hash',
        'token', 'access_token', 'refresh_token',
        'secret', 'api_key', 'service_role_key'
      ]
      OR COALESCE(metadata, '{}'::jsonb) ?| ARRAY[
        'password', 'password_hash', 'otp', 'otp_hash',
        'token', 'access_token', 'refresh_token',
        'secret', 'api_key', 'service_role_key'
      ]
    )
  )
);

COMMENT ON TABLE public.audit_logs IS
  'Immutable append-only audit trail for financial changes, corrections, refunds, user/org/member changes, and Super Admin support sessions & reads.';

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created
  ON public.audit_logs (organization_id, created_at DESC, id DESC)
  WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_platform_created
  ON public.audit_logs (created_at DESC, id DESC)
  WHERE organization_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs (organization_id, entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_user
  ON public.audit_logs (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_support_session
  ON public.audit_logs (support_session_id, created_at DESC)
  WHERE support_session_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_append_only_mutation();

-- ----------------------------------------------------------------------------
-- 3. Internal Audit & Support Access Enforcement Interfaces
--    (Used by Phase 8/9/10 Trusted RPCs & Audited Diagnostic Edge Endpoints)
-- ----------------------------------------------------------------------------

-- 3a. Sanitized central audit log writer interface
CREATE OR REPLACE FUNCTION private.write_audit_log(
  p_organization_id    uuid,
  p_actor_user_id      uuid,
  p_actor_member_id    uuid,
  p_actor_role         text,
  p_entity_type        text,
  p_entity_id          text,
  p_action             text,
  p_old_data           jsonb DEFAULT NULL,
  p_new_data           jsonb DEFAULT NULL,
  p_reason             text  DEFAULT NULL,
  p_support_session_id uuid  DEFAULT NULL,
  p_metadata           jsonb DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sensitive_keys text[] := ARRAY[
    'password', 'password_hash', 'otp', 'otp_hash',
    'token', 'access_token', 'refresh_token',
    'secret', 'api_key', 'service_role_key'
  ];
  v_clean_old      jsonb;
  v_clean_new      jsonb;
  v_clean_meta     jsonb;
  v_audit_id       bigint;
BEGIN
  -- Strip top-level sensitive keys defensively before inserting into audit_logs
  v_clean_old  := CASE WHEN p_old_data  IS NOT NULL THEN p_old_data  - v_sensitive_keys ELSE NULL END;
  v_clean_new  := CASE WHEN p_new_data  IS NOT NULL THEN p_new_data  - v_sensitive_keys ELSE NULL END;
  v_clean_meta := CASE WHEN p_metadata  IS NOT NULL THEN p_metadata  - v_sensitive_keys ELSE NULL END;

  INSERT INTO public.audit_logs (
    organization_id,
    actor_user_id,
    actor_member_id,
    actor_role,
    support_session_id,
    entity_type,
    entity_id,
    action,
    old_data,
    new_data,
    reason,
    metadata
  )
  VALUES (
    p_organization_id,
    p_actor_user_id,
    p_actor_member_id,
    p_actor_role,
    p_support_session_id,
    p_entity_type,
    p_entity_id,
    p_action,
    v_clean_old,
    v_clean_new,
    p_reason,
    v_clean_meta
  )
  RETURNING id INTO v_audit_id;

  RETURN v_audit_id;
END;
$$;

COMMENT ON FUNCTION private.write_audit_log(uuid, uuid, uuid, text, text, text, text, jsonb, jsonb, text, uuid, jsonb) IS
  'Internal sanitized audit log writer interface for Phase 8/9/10 RPCs and audited Super Admin diagnostic endpoints.';

-- 3b. Trusted DB-clock Support Session verifier with automatic expiry transition
-- Returns a structured result (instead of raising on expiry) so the 'expired'
-- update and 'support_expired' audit_log insert commit cleanly when called by Edge/API.
CREATE OR REPLACE FUNCTION private.assert_active_support_session(
  p_organization_id     uuid,
  p_super_admin_user_id uuid
)
RETURNS TABLE (
  is_allowed    boolean,
  session_id    uuid,
  expires_at    timestamptz,
  denial_reason text
)
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_org_status        text;
  v_is_super_admin    boolean;
  v_admin_user_status text;
  v_session_id        uuid;
  v_expires_at        timestamptz;
BEGIN
  SELECT o.status
  INTO v_org_status
  FROM public.organizations o
  WHERE o.id = p_organization_id;

  IF v_org_status IS DISTINCT FROM 'active' THEN
    RETURN QUERY SELECT
      false,
      NULL::uuid,
      NULL::timestamptz,
      pg_catalog.format('Shop %s is not active (status: %s).', p_organization_id, COALESCE(v_org_status, 'missing'));
    RETURN;
  END IF;

  SELECT u.is_platform_super_admin, u.status
  INTO v_is_super_admin, v_admin_user_status
  FROM public.users u
  WHERE u.id = p_super_admin_user_id;

  IF COALESCE(v_is_super_admin, false) IS NOT TRUE OR v_admin_user_status IS DISTINCT FROM 'active' THEN
    RETURN QUERY SELECT
      false,
      NULL::uuid,
      NULL::timestamptz,
      pg_catalog.format('User %s is not an active Platform Super Admin.', p_super_admin_user_id);
    RETURN;
  END IF;

  -- Lock the active session row so concurrent expiry transition is atomic
  SELECT s.id, s.expires_at
  INTO v_session_id, v_expires_at
  FROM public.support_access_sessions s
  WHERE s.organization_id = p_organization_id
    AND s.super_admin_user_id = p_super_admin_user_id
    AND s.status = 'active'
  FOR UPDATE;

  IF v_session_id IS NULL THEN
    RETURN QUERY SELECT
      false,
      NULL::uuid,
      NULL::timestamptz,
      pg_catalog.format('No active Owner-approved support session exists for shop %s.', p_organization_id);
    RETURN;
  END IF;

  -- Always evaluate expiry using database server clock (pg_catalog.now())
  IF pg_catalog.now() >= v_expires_at THEN
    UPDATE public.support_access_sessions
    SET status   = 'expired',
        ended_at = v_expires_at
    WHERE id = v_session_id;

    PERFORM private.write_audit_log(
      p_organization_id,
      p_super_admin_user_id,
      NULL,
      'system',
      'support_access_session',
      v_session_id::text,
      'support_expired',
      jsonb_build_object('status', 'active'),
      jsonb_build_object('status', 'expired', 'ended_at', v_expires_at),
      'Support session reached maximum duration and expired automatically.',
      v_session_id,
      NULL
    );

    RETURN QUERY SELECT
      false,
      v_session_id,
      v_expires_at,
      pg_catalog.format('Support access session %s expired at %s.', v_session_id, v_expires_at);
    RETURN;
  END IF;

  RETURN QUERY SELECT true, v_session_id, v_expires_at, NULL::text;
END;
$$;

COMMENT ON FUNCTION private.assert_active_support_session(uuid, uuid) IS
  'Verifies active shop, active Super Admin, and DB-clock expiry (< expires_at) for Audited Diagnostic Read endpoints; auto-expires stale sessions without rolling back audit logs.';

-- ----------------------------------------------------------------------------
-- 4. Privilege Hardening & Default-Deny RLS
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION private.guard_support_sessions_before_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.guard_support_sessions_before_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.write_audit_log(uuid, uuid, uuid, text, text, text, text, jsonb, jsonb, text, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.assert_active_support_session(uuid, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION private.guard_support_sessions_before_insert() TO postgres;
GRANT EXECUTE ON FUNCTION private.guard_support_sessions_before_update() TO postgres;
GRANT EXECUTE ON FUNCTION private.write_audit_log(uuid, uuid, uuid, text, text, text, text, jsonb, jsonb, text, uuid, jsonb) TO postgres;
GRANT EXECUTE ON FUNCTION private.assert_active_support_session(uuid, uuid) TO postgres;

ALTER TABLE public.support_access_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.support_access_sessions FROM PUBLIC;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION private.guard_support_sessions_before_insert() FROM anon;
    REVOKE ALL ON FUNCTION private.guard_support_sessions_before_update() FROM anon;
    REVOKE ALL ON FUNCTION private.write_audit_log(uuid, uuid, uuid, text, text, text, text, jsonb, jsonb, text, uuid, jsonb) FROM anon;
    REVOKE ALL ON FUNCTION private.assert_active_support_session(uuid, uuid) FROM anon;

    REVOKE ALL ON TABLE public.support_access_sessions FROM anon;
    REVOKE ALL ON TABLE public.audit_logs FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION private.guard_support_sessions_before_insert() FROM authenticated;
    REVOKE ALL ON FUNCTION private.guard_support_sessions_before_update() FROM authenticated;
    REVOKE ALL ON FUNCTION private.write_audit_log(uuid, uuid, uuid, text, text, text, text, jsonb, jsonb, text, uuid, jsonb) FROM authenticated;
    REVOKE ALL ON FUNCTION private.assert_active_support_session(uuid, uuid) FROM authenticated;

    -- Direct writes blocked; Phase 7 RLS + Phase 8 RPCs govern session lifecycle & read access.
    -- audit_logs is permanently non-updatable and non-deletable.
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.support_access_sessions FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.audit_logs FROM authenticated;

    GRANT SELECT ON TABLE public.support_access_sessions TO authenticated;
    GRANT SELECT ON TABLE public.audit_logs TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION private.guard_support_sessions_before_insert() TO service_role;
    GRANT EXECUTE ON FUNCTION private.guard_support_sessions_before_update() TO service_role;
    GRANT EXECUTE ON FUNCTION private.write_audit_log(uuid, uuid, uuid, text, text, text, text, jsonb, jsonb, text, uuid, jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION private.assert_active_support_session(uuid, uuid) TO service_role;

    GRANT ALL ON TABLE public.support_access_sessions TO service_role;
    GRANT ALL ON TABLE public.audit_logs TO service_role;
  END IF;
END
$$;

COMMIT;
