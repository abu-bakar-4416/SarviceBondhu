-- ============================================================================
-- ServiceBondhu — Phase 8: Authentication, Shop, Staff & Support Access RPCs
-- File: 0008_auth_shop_and_staff_rpcs.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
--   - 0006_support_access_and_audit_logs.sql
--   - 0007_rls_helpers_and_policies.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 8 ONLY):
--   1. Internal normalization & nested JSONB audit sanitizer helpers
--   2. Server-only OTP & Auth support RPCs (Edge Function -> service_role)
--   3. Shop Management RPCs (rpc_get_my_shops, self-registration, additional shop, Super Admin create, update, deactivate/reactivate)
--   4. Staff Lifecycle RPCs (invite, accept, cancel, suspend, deactivate, reactivate, role update, technician payment permission)
--   5. Support Access RPCs (request, approve/extend/reject, end/revoke, allowlisted rpc_audited_support_read)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Internal Normalization & Nested JSONB Sanitization Helpers
-- ----------------------------------------------------------------------------

-- 1a. Normalize Bangladeshi mobile numbers into 11-digit 01XXXXXXXXX format
CREATE OR REPLACE FUNCTION private.normalize_bd_mobile(p_mobile text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_clean text;
BEGIN
  IF p_mobile IS NULL THEN
    RAISE EXCEPTION 'Mobile number is required.' USING ERRCODE = '22023';
  END IF;

  -- Strip whitespace, hyphens, parentheses, and leading '+'
  v_clean := pg_catalog.regexp_replace(pg_catalog.btrim(p_mobile), '[\s\-\(\)]', '', 'g');
  IF pg_catalog.left(v_clean, 3) = '+88' THEN
    v_clean := pg_catalog.substr(v_clean, 4);
  ELSIF pg_catalog.left(v_clean, 2) = '88' AND pg_catalog.length(v_clean) = 13 THEN
    v_clean := pg_catalog.substr(v_clean, 3);
  END IF;

  IF v_clean !~ '^01[3-9][0-9]{8}$' THEN
    RAISE EXCEPTION 'Invalid Bangladeshi mobile number format.' USING ERRCODE = '22023';
  END IF;

  RETURN v_clean;
END;
$$;

-- 1b. Recursively strip sensitive credential keys from nested JSONB payloads before audit logging
CREATE OR REPLACE FUNCTION private.sanitize_audit_jsonb(p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_sensitive_keys text[] := ARRAY[
    'password', 'password_hash', 'otp', 'otp_hash', 'otp_code',
    'token', 'access_token', 'refresh_token',
    'secret', 'api_key', 'service_role_key', 'credential'
  ];
BEGIN
  IF p_data IS NULL THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_data) = 'object' THEN
    RETURN COALESCE(
      (
        SELECT pg_catalog.jsonb_object_agg(
          kv.key,
          private.sanitize_audit_jsonb(kv.value)
        )
        FROM pg_catalog.jsonb_each(p_data) AS kv(key, value)
        WHERE NOT (pg_catalog.lower(kv.key) = ANY (v_sensitive_keys))
      ),
      '{}'::jsonb
    );
  ELSIF pg_catalog.jsonb_typeof(p_data) = 'array' THEN
    RETURN COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(private.sanitize_audit_jsonb(elem))
        FROM pg_catalog.jsonb_array_elements(p_data) AS elem
      ),
      '[]'::jsonb
    );
  END IF;

  RETURN p_data;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Authentication & OTP RPCs (Strictly service_role / Edge Function Only)
--    Designed to pair with Supabase Auth (auth.users); never replaces Supabase Auth sessions.
-- ----------------------------------------------------------------------------

-- 2a. Request & store a hashed OTP with cooldown & rate limiting
CREATE OR REPLACE FUNCTION public.rpc_request_otp(
  p_mobile_number text,
  p_purpose       text,
  p_otp_code      text,
  p_ttl_minutes   integer DEFAULT 5,
  p_ip_address    inet    DEFAULT NULL
)
RETURNS TABLE (
  otp_id     bigint,
  expires_at timestamptz
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_mobile        text;
  v_user_id       uuid;
  v_recent_count  integer;
  v_last_created  timestamptz;
  v_otp_hash      text;
  v_otp_id        bigint;
  v_expires_at    timestamptz;
BEGIN
  IF p_purpose NOT IN ('owner_registration', 'staff_invitation', 'password_reset') THEN
    RAISE EXCEPTION 'Unsupported OTP purpose.' USING ERRCODE = '22023';
  END IF;

  IF p_otp_code IS NULL OR pg_catalog.length(pg_catalog.btrim(p_otp_code)) < 4 THEN
    RAISE EXCEPTION 'Invalid OTP payload.' USING ERRCODE = '22023';
  END IF;

  IF p_ttl_minutes IS NULL OR p_ttl_minutes < 1 OR p_ttl_minutes > 15 THEN
    RAISE EXCEPTION 'OTP TTL must be between 1 and 15 minutes.' USING ERRCODE = '22023';
  END IF;

  v_mobile := private.normalize_bd_mobile(p_mobile_number);

  SELECT u.id INTO v_user_id
  FROM public.users u
  WHERE u.mobile_number = v_mobile;

  -- For password reset, target user must exist
  IF p_purpose = 'password_reset' AND v_user_id IS NULL THEN
    RAISE EXCEPTION 'No registered account found for this mobile number.' USING ERRCODE = 'P0002';
  END IF;

  -- Rate limiting: 60s resend cooldown + max 3 requests per 10 minutes per (mobile, purpose)
  SELECT COUNT(*), MAX(o.created_at)
  INTO v_recent_count, v_last_created
  FROM public.otp_verifications o
  WHERE o.mobile_number = v_mobile
    AND o.purpose = p_purpose
    AND o.created_at > pg_catalog.now() - interval '10 minutes';

  IF v_last_created IS NOT NULL AND v_last_created > pg_catalog.now() - interval '60 seconds' THEN
    RAISE EXCEPTION 'Please wait at least 60 seconds before requesting another OTP.' USING ERRCODE = '42901';
  END IF;

  IF v_recent_count >= 3 THEN
    RAISE EXCEPTION 'Too many OTP requests. Please try again after a few minutes.' USING ERRCODE = '42901';
  END IF;

  -- Invalidate prior unconsumed OTPs for this (mobile, purpose) so old codes cannot be reused
  UPDATE public.otp_verifications
  SET attempts = max_attempts
  WHERE mobile_number = v_mobile
    AND purpose = p_purpose
    AND consumed_at IS NULL
    AND attempts < max_attempts;

  -- Bcrypt hash via pgcrypto (never store plaintext OTP)
  v_otp_hash := extensions.crypt(p_otp_code, extensions.gen_salt('bf', 6));
  v_expires_at := pg_catalog.now() + pg_catalog.make_interval(mins => p_ttl_minutes);

  INSERT INTO public.otp_verifications (
    mobile_number,
    purpose,
    otp_hash,
    expires_at,
    user_id,
    ip_address
  )
  VALUES (
    v_mobile,
    p_purpose,
    v_otp_hash,
    v_expires_at,
    v_user_id,
    p_ip_address
  )
  RETURNING id INTO v_otp_id;

  RETURN QUERY SELECT v_otp_id, v_expires_at;
END;
$$;

-- 2b. Verify OTP (increments failed attempt count cleanly without rollback)
CREATE OR REPLACE FUNCTION public.rpc_verify_otp(
  p_mobile_number       text,
  p_purpose             text,
  p_otp_code            text,
  p_consume_immediately boolean DEFAULT false
)
RETURNS TABLE (
  is_valid           boolean,
  otp_id             bigint,
  user_id            uuid,
  attempts_remaining integer,
  failure_reason     text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_mobile text;
  v_row    public.otp_verifications%ROWTYPE;
BEGIN
  IF p_purpose NOT IN ('owner_registration', 'staff_invitation', 'password_reset') THEN
    RETURN QUERY SELECT false, NULL::bigint, NULL::uuid, 0, 'Invalid OTP purpose.';
    RETURN;
  END IF;

  v_mobile := private.normalize_bd_mobile(p_mobile_number);

  -- Lock the latest OTP row for this mobile & purpose
  SELECT *
  INTO v_row
  FROM public.otp_verifications o
  WHERE o.mobile_number = v_mobile
    AND o.purpose = p_purpose
  ORDER BY o.created_at DESC, o.id DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::bigint, NULL::uuid, 0, 'OTP not found. Please request a new code.';
    RETURN;
  END IF;

  IF v_row.consumed_at IS NOT NULL THEN
    RETURN QUERY SELECT false, v_row.id, v_row.user_id, 0, 'OTP has already been used.';
    RETURN;
  END IF;

  IF pg_catalog.now() >= v_row.expires_at THEN
    RETURN QUERY SELECT false, v_row.id, v_row.user_id, 0, 'OTP has expired.';
    RETURN;
  END IF;

  IF v_row.attempts >= v_row.max_attempts THEN
    RETURN QUERY SELECT false, v_row.id, v_row.user_id, 0, 'Maximum OTP verification attempts exceeded.';
    RETURN;
  END IF;

  IF p_otp_code IS NULL OR extensions.crypt(p_otp_code, v_row.otp_hash) <> v_row.otp_hash THEN
    UPDATE public.otp_verifications
    SET attempts = attempts + 1
    WHERE id = v_row.id;

    RETURN QUERY SELECT
      false,
      v_row.id,
      v_row.user_id,
      GREATEST(v_row.max_attempts - (v_row.attempts + 1), 0)::integer,
      'Invalid OTP code.';
    RETURN;
  END IF;

  UPDATE public.otp_verifications
  SET verified_at = COALESCE(verified_at, pg_catalog.now()),
      consumed_at = CASE WHEN p_consume_immediately THEN pg_catalog.now() ELSE consumed_at END
  WHERE id = v_row.id;

  RETURN QUERY SELECT
    true,
    v_row.id,
    v_row.user_id,
    (v_row.max_attempts - v_row.attempts)::integer,
    NULL::text;
END;
$$;

-- 2c. Consume a previously verified OTP (single-use atomic consumption)
CREATE OR REPLACE FUNCTION public.rpc_consume_otp(
  p_otp_id        bigint,
  p_mobile_number text,
  p_purpose       text
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_mobile text;
  v_row    public.otp_verifications%ROWTYPE;
BEGIN
  v_mobile := private.normalize_bd_mobile(p_mobile_number);

  SELECT *
  INTO v_row
  FROM public.otp_verifications o
  WHERE o.id = p_otp_id
    AND o.mobile_number = v_mobile
    AND o.purpose = p_purpose
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'OTP record not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_row.verified_at IS NULL THEN
    RAISE EXCEPTION 'OTP must be verified before consumption.' USING ERRCODE = '42501';
  END IF;

  IF v_row.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION 'OTP has already been consumed.' USING ERRCODE = '42501';
  END IF;

  IF pg_catalog.now() >= v_row.expires_at THEN
    RAISE EXCEPTION 'OTP has expired.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.otp_verifications
  SET consumed_at = pg_catalog.now()
  WHERE id = v_row.id;

  RETURN true;
END;
$$;

-- 2d. Record password setup / OTP-based password reset completion (after Supabase Auth Admin updates auth.users)
CREATE OR REPLACE FUNCTION public.rpc_record_password_setup(
  p_user_id uuid,
  p_otp_id  bigint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user public.users%ROWTYPE;
BEGIN
  SELECT * INTO v_user
  FROM public.users u
  WHERE u.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.' USING ERRCODE = 'P0002';
  END IF;

  IF p_otp_id IS NOT NULL THEN
    PERFORM public.rpc_consume_otp(p_otp_id, v_user.mobile_number, 'password_reset');
  END IF;

  UPDATE public.users
  SET password_set_at       = pg_catalog.now(),
      failed_login_attempts = 0,
      locked_until          = NULL,
      status                = CASE WHEN status = 'locked' THEN 'active' ELSE status END
  WHERE id = p_user_id;

  PERFORM private.write_audit_log(
    NULL,
    p_user_id,
    NULL,
    CASE WHEN v_user.is_platform_super_admin THEN 'super_admin' ELSE 'system' END,
    'user',
    p_user_id::text,
    CASE WHEN p_otp_id IS NOT NULL THEN 'password_reset_completed' ELSE 'password_set' END,
    NULL,
    jsonb_build_object('password_set_at', pg_catalog.now()),
    NULL,
    NULL,
    NULL
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Shop Management RPCs
-- ----------------------------------------------------------------------------

-- 3a. Get current authenticated user's shop list (strictly auth.uid() scoped)
--     Shows deactivated/suspended shops with is_accessible = false and ZERO operational/financial data.
CREATE OR REPLACE FUNCTION public.rpc_get_my_shops()
RETURNS TABLE (
  organization_id     uuid,
  shop_name           text,
  shop_status         text,
  member_id           uuid,
  member_role         text,
  member_status       text,
  can_collect_payment boolean,
  is_accessible       boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    o.id AS organization_id,
    o.name AS shop_name,
    o.status AS shop_status,
    om.id AS member_id,
    om.role AS member_role,
    om.status AS member_status,
    CASE
      WHEN o.status = 'active' AND om.status = 'active' AND u.status = 'active' AND om.role = 'technician'
      THEN om.can_collect_payment
      ELSE false
    END AS can_collect_payment,
    (o.status = 'active' AND om.status = 'active' AND u.status = 'active') AS is_accessible
  FROM public.organization_members om
  JOIN public.organizations o ON o.id = om.organization_id
  JOIN public.users u ON u.id = om.user_id
  WHERE om.user_id = (SELECT auth.uid())
  ORDER BY (o.status = 'active' AND om.status = 'active') DESC, o.name ASC;
$$;

-- 3b. Owner Self-Registration (called by Edge Function after Supabase Auth signup & OTP verify)
CREATE OR REPLACE FUNCTION public.rpc_register_shop_owner(
  p_user_id       uuid,
  p_otp_id        bigint,
  p_mobile_number text,
  p_full_name     text,
  p_shop_name     text,
  p_shop_phone    text,
  p_address       text DEFAULT NULL,
  p_area          text DEFAULT NULL,
  p_email         text DEFAULT NULL
)
RETURNS TABLE (
  organization_id uuid,
  member_id       uuid
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_mobile     text;
  v_shop_phone text;
  v_org_id     uuid;
  v_member_id  uuid;
  v_existing   public.users%ROWTYPE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required.' USING ERRCODE = '22023';
  END IF;

  v_mobile := private.normalize_bd_mobile(p_mobile_number);
  v_shop_phone := private.normalize_bd_mobile(p_shop_phone);

  -- Consume verified owner_registration OTP (blocks replay or expired OTP)
  PERFORM public.rpc_consume_otp(p_otp_id, v_mobile, 'owner_registration');

  SELECT * INTO v_existing
  FROM public.users u
  WHERE u.id = p_user_id OR u.mobile_number = v_mobile
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.users (
      id,
      mobile_number,
      full_name,
      email,
      status,
      password_set_at
    )
    VALUES (
      p_user_id,
      v_mobile,
      pg_catalog.btrim(p_full_name),
      NULLIF(pg_catalog.btrim(COALESCE(p_email, '')), ''),
      'active',
      pg_catalog.now()
    );
  ELSE
    IF v_existing.id <> p_user_id THEN
      RAISE EXCEPTION 'Mobile number is already linked to another user account.' USING ERRCODE = '23505';
    END IF;
    IF v_existing.mobile_number <> v_mobile THEN
      RAISE EXCEPTION 'Registered mobile number does not match existing user profile.' USING ERRCODE = '42501';
    END IF;
    IF v_existing.status <> 'active' THEN
      RAISE EXCEPTION 'User account is not active.' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.organizations (
    name,
    phone,
    address,
    area,
    status,
    subscription_plan,
    subscription_status,
    created_via,
    created_by_user_id
  )
  VALUES (
    pg_catalog.btrim(p_shop_name),
    v_shop_phone,
    NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
    'active',
    'trial',
    'active',
    'self_registration',
    p_user_id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_counters (organization_id, last_job_sequence)
  VALUES (v_org_id, 0);

  INSERT INTO public.organization_members (
    organization_id,
    user_id,
    role,
    can_collect_payment,
    status,
    display_name
  )
  VALUES (
    v_org_id,
    p_user_id,
    'owner',
    false,
    'active',
    pg_catalog.btrim(p_full_name)
  )
  RETURNING id INTO v_member_id;

  PERFORM private.write_audit_log(
    v_org_id,
    p_user_id,
    v_member_id,
    'owner',
    'organization',
    v_org_id::text,
    'shop_created_self_registration',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', pg_catalog.btrim(p_shop_name),
      'phone', v_shop_phone,
      'created_via', 'self_registration'
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN QUERY SELECT v_org_id, v_member_id;
END;
$$;

-- 3c. Existing authenticated user creates an additional shop (Multi-Shop Owner)
CREATE OR REPLACE FUNCTION public.rpc_create_additional_shop(
  p_shop_name  text,
  p_shop_phone text,
  p_address    text DEFAULT NULL,
  p_area       text DEFAULT NULL
)
RETURNS TABLE (
  organization_id uuid,
  member_id       uuid
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid        uuid;
  v_user       public.users%ROWTYPE;
  v_shop_phone text;
  v_org_id     uuid;
  v_member_id  uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_user
  FROM public.users u
  WHERE u.id = v_uid;

  IF NOT FOUND OR v_user.status <> 'active' THEN
    RAISE EXCEPTION 'Active user profile required.' USING ERRCODE = '42501';
  END IF;

  v_shop_phone := private.normalize_bd_mobile(p_shop_phone);

  INSERT INTO public.organizations (
    name,
    phone,
    address,
    area,
    status,
    subscription_plan,
    subscription_status,
    created_via,
    created_by_user_id
  )
  VALUES (
    pg_catalog.btrim(p_shop_name),
    v_shop_phone,
    NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
    'active',
    'trial',
    'active',
    'self_registration',
    v_uid
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_counters (organization_id, last_job_sequence)
  VALUES (v_org_id, 0);

  INSERT INTO public.organization_members (
    organization_id,
    user_id,
    role,
    can_collect_payment,
    status,
    display_name
  )
  VALUES (
    v_org_id,
    v_uid,
    'owner',
    false,
    'active',
    v_user.full_name
  )
  RETURNING id INTO v_member_id;

  PERFORM private.write_audit_log(
    v_org_id,
    v_uid,
    v_member_id,
    'owner',
    'organization',
    v_org_id::text,
    'shop_created_additional',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', pg_catalog.btrim(p_shop_name),
      'phone', v_shop_phone
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN QUERY SELECT v_org_id, v_member_id;
END;
$$;

-- 3d. Platform Super Admin creates a Shop Account
CREATE OR REPLACE FUNCTION public.rpc_create_shop_by_super_admin(
  p_shop_name         text,
  p_shop_phone        text,
  p_owner_name        text,
  p_owner_mobile      text,
  p_subscription_plan text DEFAULT 'trial',
  p_address           text DEFAULT NULL,
  p_area              text DEFAULT NULL,
  p_new_owner_auth_id uuid DEFAULT NULL
)
RETURNS TABLE (
  organization_id uuid,
  owner_user_id   uuid,
  member_id       uuid
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_uid    uuid;
  v_owner_mobile text;
  v_shop_phone   text;
  v_owner_uid    uuid;
  v_owner_status text;
  v_org_id       uuid;
  v_member_id    uuid;
BEGIN
  v_admin_uid := (SELECT auth.uid());
  IF v_admin_uid IS NULL OR NOT private.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Only an active Platform Super Admin can create shop accounts.' USING ERRCODE = '42501';
  END IF;

  v_owner_mobile := private.normalize_bd_mobile(p_owner_mobile);
  v_shop_phone := private.normalize_bd_mobile(p_shop_phone);

  SELECT u.id, u.status
  INTO v_owner_uid, v_owner_status
  FROM public.users u
  WHERE u.mobile_number = v_owner_mobile;

  IF v_owner_uid IS NULL THEN
    IF p_new_owner_auth_id IS NULL THEN
      RAISE EXCEPTION 'New owner auth account must be provisioned before creating shop.' USING ERRCODE = '22023';
    END IF;
    v_owner_uid := p_new_owner_auth_id;
    INSERT INTO public.users (
      id,
      mobile_number,
      full_name,
      status,
      password_set_at
    )
    VALUES (
      v_owner_uid,
      v_owner_mobile,
      pg_catalog.btrim(p_owner_name),
      'active',
      NULL
    );
  ELSE
    IF v_owner_status <> 'active' THEN
      RAISE EXCEPTION 'Target owner account is not active.' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.organizations (
    name,
    phone,
    address,
    area,
    status,
    subscription_plan,
    subscription_status,
    created_via,
    created_by_user_id
  )
  VALUES (
    pg_catalog.btrim(p_shop_name),
    v_shop_phone,
    NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
    'active',
    COALESCE(NULLIF(pg_catalog.btrim(p_subscription_plan), ''), 'trial'),
    'active',
    'super_admin',
    v_admin_uid
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_counters (organization_id, last_job_sequence)
  VALUES (v_org_id, 0);

  INSERT INTO public.organization_members (
    organization_id,
    user_id,
    role,
    can_collect_payment,
    status,
    display_name
  )
  VALUES (
    v_org_id,
    v_owner_uid,
    'owner',
    false,
    'active',
    pg_catalog.btrim(p_owner_name)
  )
  RETURNING id INTO v_member_id;

  PERFORM private.write_audit_log(
    v_org_id,
    v_admin_uid,
    NULL,
    'super_admin',
    'organization',
    v_org_id::text,
    'shop_created_by_super_admin',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', pg_catalog.btrim(p_shop_name),
      'phone', v_shop_phone,
      'owner_user_id', v_owner_uid,
      'subscription_plan', p_subscription_plan
    )),
    'Created by Platform Super Admin',
    NULL,
    NULL
  );

  RETURN QUERY SELECT v_org_id, v_owner_uid, v_member_id;
END;
$$;

-- 3e. Owner updates Shop Profile (never touches status or subscription)
CREATE OR REPLACE FUNCTION public.rpc_update_shop_profile(
  p_organization_id     uuid,
  p_name                text,
  p_phone               text,
  p_address             text DEFAULT NULL,
  p_area                text DEFAULT NULL,
  p_logo_url            text DEFAULT NULL,
  p_invoice_footer_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid        uuid;
  v_member_id  uuid;
  v_shop_phone text;
  v_old_org    public.organizations%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can update shop profile.' USING ERRCODE = '42501';
  END IF;

  v_member_id := private.get_org_member_id(p_organization_id);
  v_shop_phone := private.normalize_bd_mobile(p_phone);

  SELECT * INTO v_old_org
  FROM public.organizations o
  WHERE o.id = p_organization_id
  FOR UPDATE;

  UPDATE public.organizations
  SET name                = pg_catalog.btrim(p_name),
      phone               = v_shop_phone,
      address             = NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), ''),
      area                = NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
      logo_url            = NULLIF(pg_catalog.btrim(COALESCE(p_logo_url, '')), ''),
      invoice_footer_note = NULLIF(pg_catalog.btrim(COALESCE(p_invoice_footer_note, '')), '')
  WHERE id = p_organization_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_member_id,
    'owner',
    'organization',
    p_organization_id::text,
    'shop_profile_updated',
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', v_old_org.name,
      'phone', v_old_org.phone,
      'address', v_old_org.address,
      'area', v_old_org.area
    )),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', pg_catalog.btrim(p_name),
      'phone', v_shop_phone,
      'address', p_address,
      'area', p_area
    )),
    NULL,
    NULL,
    NULL
  );
END;
$$;

-- 3f. Super Admin activates, suspends, or deactivates a Shop (auto-revokes active support sessions on non-active)
CREATE OR REPLACE FUNCTION public.rpc_manage_shop_status(
  p_organization_id     uuid,
  p_new_status          text,
  p_reason              text,
  p_subscription_plan   text DEFAULT NULL,
  p_subscription_status text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_uid uuid;
  v_old_org   public.organizations%ROWTYPE;
BEGIN
  v_admin_uid := (SELECT auth.uid());
  IF v_admin_uid IS NULL OR NOT private.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Only an active Platform Super Admin can change shop status.' USING ERRCODE = '42501';
  END IF;

  IF p_new_status NOT IN ('active', 'suspended', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid shop status.' USING ERRCODE = '22023';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Reason is required when changing shop status.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_old_org
  FROM public.organizations o
  WHERE o.id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.organizations
  SET status              = p_new_status,
      status_reason       = pg_catalog.btrim(p_reason),
      status_changed_at   = pg_catalog.now(),
      status_changed_by   = v_admin_uid,
      subscription_plan   = COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_subscription_plan, '')), ''), subscription_plan),
      subscription_status = COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_subscription_status, '')), ''), subscription_status)
  WHERE id = p_organization_id;

  -- Close any active support session immediately if shop becomes non-active
  IF p_new_status <> 'active' THEN
    UPDATE public.support_access_sessions
    SET status   = 'closed_by_admin',
        ended_at = pg_catalog.now()
    WHERE organization_id = p_organization_id
      AND status = 'active';
  END IF;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_admin_uid,
    NULL,
    'super_admin',
    'organization',
    p_organization_id::text,
    'shop_status_changed',
    private.sanitize_audit_jsonb(jsonb_build_object(
      'status', v_old_org.status,
      'subscription_plan', v_old_org.subscription_plan,
      'subscription_status', v_old_org.subscription_status
    )),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'status', p_new_status,
      'subscription_plan', COALESCE(p_subscription_plan, v_old_org.subscription_plan),
      'subscription_status', COALESCE(p_subscription_status, v_old_org.subscription_status)
    )),
    pg_catalog.btrim(p_reason),
    NULL,
    NULL
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Staff Management RPCs
-- ----------------------------------------------------------------------------

-- 4a. Owner invites Manager or Technician
CREATE OR REPLACE FUNCTION public.rpc_invite_staff(
  p_organization_id     uuid,
  p_invitee_name        text,
  p_mobile_number       text,
  p_target_role         text,
  p_can_collect_payment boolean DEFAULT false,
  p_specialization      text[]  DEFAULT NULL,
  p_expires_hours       integer DEFAULT 48
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid              uuid;
  v_owner_member_id  uuid;
  v_mobile           text;
  v_existing_member  public.organization_members%ROWTYPE;
  v_can_collect      boolean;
  v_invite_id        uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can invite staff.' USING ERRCODE = '42501';
  END IF;

  IF p_target_role NOT IN ('manager', 'technician') THEN
    RAISE EXCEPTION 'Staff role must be manager or technician.' USING ERRCODE = '22023';
  END IF;

  IF p_expires_hours IS NULL OR p_expires_hours < 1 OR p_expires_hours > 168 THEN
    RAISE EXCEPTION 'Invitation expiry must be between 1 and 168 hours.' USING ERRCODE = '22023';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);
  v_mobile := private.normalize_bd_mobile(p_mobile_number);
  v_can_collect := CASE WHEN p_target_role = 'technician' THEN COALESCE(p_can_collect_payment, false) ELSE false END;

  -- Prevent duplicate membership or bypassing Reactivate on deactivated staff
  SELECT om.* INTO v_existing_member
  FROM public.organization_members om
  JOIN public.users u ON u.id = om.user_id
  WHERE om.organization_id = p_organization_id
    AND u.mobile_number = v_mobile;

  IF FOUND THEN
    IF v_existing_member.status = 'deactivated' THEN
      RAISE EXCEPTION 'This staff member is deactivated in this shop. Reactivate their membership instead of re-inviting.' USING ERRCODE = '23505';
    ELSE
      RAISE EXCEPTION 'This user is already a member of this shop (status: %).', v_existing_member.status USING ERRCODE = '23505';
    END IF;
  END IF;

  INSERT INTO public.staff_invitations (
    organization_id,
    invitee_name,
    mobile_number,
    target_role,
    can_collect_payment,
    specialization,
    status,
    expires_at,
    invited_by_user_id
  )
  VALUES (
    p_organization_id,
    pg_catalog.btrim(p_invitee_name),
    v_mobile,
    p_target_role,
    v_can_collect,
    p_specialization,
    'pending',
    pg_catalog.now() + pg_catalog.make_interval(hours => p_expires_hours),
    v_uid
  )
  RETURNING id INTO v_invite_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'staff_invitation',
    v_invite_id::text,
    'staff_invited',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'invitee_name', pg_catalog.btrim(p_invitee_name),
      'mobile_number', v_mobile,
      'target_role', p_target_role,
      'can_collect_payment', v_can_collect
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN v_invite_id;
END;
$$;

-- 4b. Staff accepts invitation after OTP verification (service_role / Edge Function only)
CREATE OR REPLACE FUNCTION public.rpc_accept_staff_invite(
  p_invitation_id uuid,
  p_otp_id        bigint,
  p_user_id       uuid
)
RETURNS TABLE (
  organization_id uuid,
  member_id       uuid,
  assigned_role   text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inv         public.staff_invitations%ROWTYPE;
  v_org_status  text;
  v_user        public.users%ROWTYPE;
  v_member_id   uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_inv
  FROM public.staff_invitations si
  WHERE si.id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff invitation not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Invitation cannot be accepted (current status: %).', v_inv.status USING ERRCODE = '42501';
  END IF;

  IF pg_catalog.now() >= v_inv.expires_at THEN
    RAISE EXCEPTION 'Staff invitation has expired.' USING ERRCODE = '42501';
  END IF;

  SELECT o.status INTO v_org_status
  FROM public.organizations o
  WHERE o.id = v_inv.organization_id;

  IF v_org_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Cannot join a non-active shop.' USING ERRCODE = '42501';
  END IF;

  -- Consume verified staff_invitation OTP matching invitation mobile number
  PERFORM public.rpc_consume_otp(p_otp_id, v_inv.mobile_number, 'staff_invitation');

  SELECT * INTO v_user
  FROM public.users u
  WHERE u.id = p_user_id OR u.mobile_number = v_inv.mobile_number
  FOR UPDATE;

  IF NOT FOUND THEN
    -- Brand-new user accepting invitation after Auth password setup
    INSERT INTO public.users (
      id,
      mobile_number,
      full_name,
      status,
      password_set_at
    )
    VALUES (
      p_user_id,
      v_inv.mobile_number,
      v_inv.invitee_name,
      'active',
      pg_catalog.now()
    );
  ELSE
    -- Existing user joining an additional shop
    IF v_user.id <> p_user_id THEN
      RAISE EXCEPTION 'Mobile number is already linked to a different user account.' USING ERRCODE = '23505';
    END IF;
    IF v_user.mobile_number <> v_inv.mobile_number THEN
      RAISE EXCEPTION 'User mobile number does not match invitation mobile number.' USING ERRCODE = '42501';
    END IF;
    IF v_user.status <> 'active' THEN
      RAISE EXCEPTION 'User account is not active.' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.organization_members (
    organization_id,
    user_id,
    role,
    can_collect_payment,
    status,
    display_name,
    specialization
  )
  VALUES (
    v_inv.organization_id,
    p_user_id,
    v_inv.target_role,
    v_inv.can_collect_payment,
    'active',
    v_inv.invitee_name,
    v_inv.specialization
  )
  RETURNING id INTO v_member_id;

  UPDATE public.staff_invitations
  SET status           = 'accepted',
      accepted_user_id = p_user_id,
      accepted_at      = pg_catalog.now()
  WHERE id = v_inv.id;

  PERFORM private.write_audit_log(
    v_inv.organization_id,
    p_user_id,
    v_member_id,
    v_inv.target_role,
    'staff_invitation',
    v_inv.id::text,
    'staff_invite_accepted',
    jsonb_build_object('status', 'pending'),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'status', 'accepted',
      'member_id', v_member_id,
      'role', v_inv.target_role,
      'can_collect_payment', v_inv.can_collect_payment
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN QUERY SELECT v_inv.organization_id, v_member_id, v_inv.target_role;
END;
$$;

-- 4c. Owner cancels pending invitation
CREATE OR REPLACE FUNCTION public.rpc_cancel_staff_invitation(
  p_organization_id uuid,
  p_invitation_id   uuid,
  p_reason          text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_inv             public.staff_invitations%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can cancel staff invitations.' USING ERRCODE = '42501';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  SELECT * INTO v_inv
  FROM public.staff_invitations si
  WHERE si.organization_id = p_organization_id
    AND si.id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending invitations can be cancelled (current: %).', v_inv.status USING ERRCODE = '42501';
  END IF;

  UPDATE public.staff_invitations
  SET status       = 'cancelled',
      cancelled_at = pg_catalog.now()
  WHERE id = v_inv.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'staff_invitation',
    v_inv.id::text,
    'staff_invite_cancelled',
    jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', 'cancelled'),
    NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
    NULL,
    NULL
  );
END;
$$;

-- 4d. Owner suspends a staff member (temporary hold)
CREATE OR REPLACE FUNCTION public.rpc_suspend_staff(
  p_organization_id uuid,
  p_member_id       uuid,
  p_reason          text
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_target          public.organization_members%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can suspend staff.' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Reason is required when suspending staff.' USING ERRCODE = '22023';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  SELECT * INTO v_target
  FROM public.organization_members om
  WHERE om.organization_id = p_organization_id
    AND om.id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff member not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.user_id = v_uid OR v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Cannot suspend a Shop Owner membership.' USING ERRCODE = '42501';
  END IF;

  IF v_target.status <> 'active' THEN
    RAISE EXCEPTION 'Only active staff can be suspended (current: %).', v_target.status USING ERRCODE = '42501';
  END IF;

  UPDATE public.organization_members
  SET status            = 'suspended',
      status_reason     = pg_catalog.btrim(p_reason),
      suspended_at      = pg_catalog.now(),
      status_changed_by = v_uid
  WHERE id = v_target.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'organization_member',
    v_target.id::text,
    'staff_suspended',
    jsonb_build_object('status', v_target.status),
    jsonb_build_object('status', 'suspended'),
    pg_catalog.btrim(p_reason),
    NULL,
    NULL
  );
END;
$$;

-- 4e. Owner deactivates a staff member (preserves history; unfinished jobs remain reassignable)
CREATE OR REPLACE FUNCTION public.rpc_deactivate_staff(
  p_organization_id uuid,
  p_member_id       uuid,
  p_reason          text
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_target          public.organization_members%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can deactivate staff.' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Reason is required when deactivating staff.' USING ERRCODE = '22023';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  SELECT * INTO v_target
  FROM public.organization_members om
  WHERE om.organization_id = p_organization_id
    AND om.id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff member not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.user_id = v_uid OR v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Cannot deactivate a Shop Owner membership.' USING ERRCODE = '42501';
  END IF;

  IF v_target.status = 'deactivated' THEN
    RAISE EXCEPTION 'Staff member is already deactivated.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.organization_members
  SET status            = 'deactivated',
      status_reason     = pg_catalog.btrim(p_reason),
      deactivated_at    = pg_catalog.now(),
      status_changed_by = v_uid
  WHERE id = v_target.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'organization_member',
    v_target.id::text,
    'staff_deactivated',
    jsonb_build_object('status', v_target.status),
    jsonb_build_object('status', 'deactivated'),
    pg_catalog.btrim(p_reason),
    NULL,
    NULL
  );
END;
$$;

-- 4f. Owner reactivates a suspended or deactivated staff member
CREATE OR REPLACE FUNCTION public.rpc_reactivate_staff(
  p_organization_id uuid,
  p_member_id       uuid,
  p_reason          text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_target          public.organization_members%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can reactivate staff.' USING ERRCODE = '42501';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  SELECT * INTO v_target
  FROM public.organization_members om
  WHERE om.organization_id = p_organization_id
    AND om.id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff member not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.status = 'active' THEN
    RAISE EXCEPTION 'Staff member is already active.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.organization_members
  SET status            = 'active',
      status_reason     = NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
      reactivated_at    = pg_catalog.now(),
      status_changed_by = v_uid
  WHERE id = v_target.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'organization_member',
    v_target.id::text,
    'staff_reactivated',
    jsonb_build_object('status', v_target.status),
    jsonb_build_object('status', 'active'),
    NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
    NULL,
    NULL
  );
END;
$$;

-- 4g. Owner updates staff role (manager <-> technician)
CREATE OR REPLACE FUNCTION public.rpc_update_staff_role(
  p_organization_id uuid,
  p_member_id       uuid,
  p_new_role        text,
  p_reason          text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_target          public.organization_members%ROWTYPE;
  v_new_collect     boolean;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can update staff roles.' USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('manager', 'technician') THEN
    RAISE EXCEPTION 'Target staff role must be manager or technician.' USING ERRCODE = '22023';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  SELECT * INTO v_target
  FROM public.organization_members om
  WHERE om.organization_id = p_organization_id
    AND om.id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff member not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.user_id = v_uid OR v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Cannot change Shop Owner role via staff role update.' USING ERRCODE = '42501';
  END IF;

  v_new_collect := CASE WHEN p_new_role = 'technician' THEN v_target.can_collect_payment ELSE false END;

  UPDATE public.organization_members
  SET role                = p_new_role,
      can_collect_payment = v_new_collect
  WHERE id = v_target.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'organization_member',
    v_target.id::text,
    'staff_role_updated',
    jsonb_build_object('role', v_target.role, 'can_collect_payment', v_target.can_collect_payment),
    jsonb_build_object('role', p_new_role, 'can_collect_payment', v_new_collect),
    NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
    NULL,
    NULL
  );
END;
$$;

-- 4h. Owner enables or restricts payment collection permission per Technician (Manager blocked)
CREATE OR REPLACE FUNCTION public.rpc_set_technician_payment_permission(
  p_organization_id     uuid,
  p_member_id           uuid,
  p_can_collect_payment boolean,
  p_reason              text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_target          public.organization_members%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can change technician payment permission.' USING ERRCODE = '42501';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  SELECT * INTO v_target
  FROM public.organization_members om
  WHERE om.organization_id = p_organization_id
    AND om.id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Technician not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.role <> 'technician' THEN
    RAISE EXCEPTION 'Payment collection toggle applies only to Technician memberships.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.organization_members
  SET can_collect_payment = p_can_collect_payment
  WHERE id = v_target.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'organization_member',
    v_target.id::text,
    'technician_payment_permission_updated',
    jsonb_build_object('can_collect_payment', v_target.can_collect_payment),
    jsonb_build_object('can_collect_payment', p_can_collect_payment),
    NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
    NULL,
    NULL
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Support Access RPCs (Owner-Approved, Max 60 Minutes, Allowlisted Read-Only)
-- ----------------------------------------------------------------------------

-- 5a. Platform Super Admin requests Support Access to an active shop
CREATE OR REPLACE FUNCTION public.rpc_request_support_access(
  p_organization_id uuid,
  p_reason          text
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_uid  uuid;
  v_session_id uuid;
BEGIN
  v_admin_uid := (SELECT auth.uid());
  IF v_admin_uid IS NULL OR NOT private.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Only an active Platform Super Admin can request support access.' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Support access reason is required.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.support_access_sessions (
    organization_id,
    super_admin_user_id,
    reason,
    status
  )
  VALUES (
    p_organization_id,
    v_admin_uid,
    pg_catalog.btrim(p_reason),
    'requested'
  )
  RETURNING id INTO v_session_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_admin_uid,
    NULL,
    'super_admin',
    'support_access_session',
    v_session_id::text,
    'support_requested',
    NULL,
    jsonb_build_object('status', 'requested'),
    pg_catalog.btrim(p_reason),
    v_session_id,
    NULL
  );

  RETURN v_session_id;
END;
$$;

-- 5b. Shop Owner approves (or extends up to 60 min) or rejects Support Access
CREATE OR REPLACE FUNCTION public.rpc_approve_support_access(
  p_organization_id  uuid,
  p_session_id       uuid,
  p_duration_minutes integer DEFAULT 60,
  p_approve          boolean DEFAULT true,
  p_rejection_reason text    DEFAULT NULL
)
RETURNS TABLE (
  session_id uuid,
  status     text,
  starts_at  timestamptz,
  expires_at timestamptz
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_session         public.support_access_sessions%ROWTYPE;
  v_starts_at       timestamptz;
  v_expires_at      timestamptz;
  v_action          text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can approve or reject support access.' USING ERRCODE = '42501';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  SELECT * INTO v_session
  FROM public.support_access_sessions s
  WHERE s.organization_id = p_organization_id
    AND s.id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Support access session not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT p_approve THEN
    IF v_session.status <> 'requested' THEN
      RAISE EXCEPTION 'Only pending support requests can be rejected.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.support_access_sessions
    SET status                = 'rejected',
        approved_by_member_id = v_owner_member_id,
        rejection_reason      = NULLIF(pg_catalog.btrim(COALESCE(p_rejection_reason, '')), ''),
        ended_at              = pg_catalog.now()
    WHERE id = v_session.id;

    PERFORM private.write_audit_log(
      p_organization_id,
      v_uid,
      v_owner_member_id,
      'owner',
      'support_access_session',
      v_session.id::text,
      'support_rejected',
      jsonb_build_object('status', v_session.status),
      jsonb_build_object('status', 'rejected'),
      NULLIF(pg_catalog.btrim(COALESCE(p_rejection_reason, '')), ''),
      v_session.id,
      NULL
    );

    RETURN QUERY SELECT v_session.id, 'rejected'::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;

  IF p_duration_minutes IS NULL OR p_duration_minutes < 1 OR p_duration_minutes > 60 THEN
    RAISE EXCEPTION 'Support access duration must be between 1 and 60 minutes.' USING ERRCODE = '22023';
  END IF;

  IF v_session.status NOT IN ('requested', 'active') THEN
    RAISE EXCEPTION 'Cannot approve or extend a closed/expired support session.' USING ERRCODE = '42501';
  END IF;

  v_starts_at := pg_catalog.now();
  v_expires_at := v_starts_at + pg_catalog.make_interval(mins => p_duration_minutes);
  v_action := CASE WHEN v_session.status = 'active' THEN 'support_extended' ELSE 'support_approved' END;

  UPDATE public.support_access_sessions
  SET status                = 'active',
      approved_by_member_id = v_owner_member_id,
      starts_at             = v_starts_at,
      expires_at            = v_expires_at
  WHERE id = v_session.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'support_access_session',
    v_session.id::text,
    v_action,
    jsonb_build_object('status', v_session.status, 'expires_at', v_session.expires_at),
    jsonb_build_object('status', 'active', 'starts_at', v_starts_at, 'expires_at', v_expires_at),
    v_session.reason,
    v_session.id,
    jsonb_build_object('duration_minutes', p_duration_minutes)
  );

  RETURN QUERY SELECT v_session.id, 'active'::text, v_starts_at, v_expires_at;
END;
$$;

-- 5c. Shop Owner revokes OR Super Admin closes active Support Access early
CREATE OR REPLACE FUNCTION public.rpc_end_or_revoke_support_access(
  p_organization_id uuid,
  p_session_id      uuid,
  p_reason          text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_is_owner        boolean;
  v_is_admin        boolean;
  v_owner_member_id uuid;
  v_session         public.support_access_sessions%ROWTYPE;
  v_new_status      text;
  v_actor_role      text;
  v_action          text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  v_is_owner := private.has_org_role(p_organization_id, ARRAY['owner']);
  v_is_admin := private.is_platform_super_admin();

  IF NOT v_is_owner AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Not authorized to close or revoke support access.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_session
  FROM public.support_access_sessions s
  WHERE s.organization_id = p_organization_id
    AND s.id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Support access session not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_session.status <> 'active' THEN
    RAISE EXCEPTION 'Only an active support session can be ended or revoked (current: %).', v_session.status USING ERRCODE = '42501';
  END IF;

  IF v_is_owner THEN
    v_new_status := 'revoked_by_owner';
    v_actor_role := 'owner';
    v_action := 'support_revoked';
    v_owner_member_id := private.get_org_member_id(p_organization_id);
  ELSIF v_session.super_admin_user_id = v_uid THEN
    v_new_status := 'closed_by_admin';
    v_actor_role := 'super_admin';
    v_action := 'support_closed';
    v_owner_member_id := NULL;
  ELSE
    RAISE EXCEPTION 'Super Admin can only close their own support session.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.support_access_sessions
  SET status   = v_new_status,
      ended_at = pg_catalog.now()
  WHERE id = v_session.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    v_actor_role,
    'support_access_session',
    v_session.id::text,
    v_action,
    jsonb_build_object('status', 'active'),
    jsonb_build_object('status', v_new_status, 'ended_at', pg_catalog.now()),
    NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
    v_session.id,
    NULL
  );

  RETURN v_new_status;
END;
$$;

-- 5d. Audited Read-Only Support Access Endpoint (Allowlisted Entities, ZERO dynamic SQL)
CREATE OR REPLACE FUNCTION public.rpc_audited_support_read(
  p_organization_id uuid,
  p_entity          text,
  p_record_id       uuid    DEFAULT NULL,
  p_limit           integer DEFAULT 50,
  p_offset          integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_uid  uuid;
  v_check      record;
  v_limit      integer;
  v_offset     integer;
  v_rows       jsonb := '[]'::jsonb;
  v_row_count  integer := 0;
BEGIN
  v_admin_uid := (SELECT auth.uid());
  IF v_admin_uid IS NULL OR NOT private.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Only an active Platform Super Admin can invoke audited support read.' USING ERRCODE = '42501';
  END IF;

  -- Verify active shop, active Owner-approved session, and DB-clock expiry (< expires_at)
  SELECT * INTO v_check
  FROM private.assert_active_support_session(p_organization_id, v_admin_uid);

  IF NOT COALESCE(v_check.is_allowed, false) THEN
    -- Returning structured denial preserves committed 'expired' status & audit log from assert_active_support_session
    RETURN jsonb_build_object(
      'allowed', false,
      'denial_reason', v_check.denial_reason,
      'data', '[]'::jsonb
    );
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
  v_offset := GREATEST(COALESCE(p_offset, 0), 0);

  -- Static allowlisted entities only (never execute dynamic table/column/SQL strings)
  CASE p_entity
    WHEN 'organization_profile' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT o.id, o.name, o.phone, o.address, o.area, o.status, o.subscription_plan, o.subscription_status, o.created_at
        FROM public.organizations o
        WHERE o.id = p_organization_id
      ) t;

    WHEN 'organization_members' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT om.id, om.user_id, om.role, om.can_collect_payment, om.status, om.display_name, om.specialization, om.joined_at
        FROM public.organization_members om
        WHERE om.organization_id = p_organization_id
          AND (p_record_id IS NULL OR om.id = p_record_id)
        ORDER BY om.joined_at DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    WHEN 'customers' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT c.id, c.name, c.mobile_number, c.area, c.status, c.created_at
        FROM public.customers c
        WHERE c.organization_id = p_organization_id
          AND (p_record_id IS NULL OR c.id = p_record_id)
        ORDER BY c.created_at DESC, c.id DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    WHEN 'appliances' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT a.id, a.customer_id, a.appliance_type, a.brand, a.model, a.serial_number, a.warranty_expiry_date, a.created_at
        FROM public.appliances a
        WHERE a.organization_id = p_organization_id
          AND (p_record_id IS NULL OR a.id = p_record_id)
        ORDER BY a.created_at DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    WHEN 'service_jobs' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT sj.id, sj.job_number, sj.customer_id, sj.appliance_id, sj.service_type, sj.priority, sj.status, sj.status_reason_code, sj.scheduled_at, sj.created_at
        FROM public.service_jobs sj
        WHERE sj.organization_id = p_organization_id
          AND (p_record_id IS NULL OR sj.id = p_record_id)
        ORDER BY sj.created_at DESC, sj.id DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    WHEN 'job_bills' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT jb.id, jb.job_id, jb.bill_type, jb.total_amount, jb.service_charge, jb.parts_cost, jb.fixed_discount, jb.final_bill, jb.created_at
        FROM public.job_bills jb
        WHERE jb.organization_id = p_organization_id
          AND (p_record_id IS NULL OR jb.id = p_record_id OR jb.job_id = p_record_id)
        ORDER BY jb.created_at DESC, jb.id DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    WHEN 'payments' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT p.id, p.job_id, p.bill_id, p.amount, p.payment_method, p.payment_date, p.entry_at, p.collected_by_member_id, p.recorded_by_member_id, p.status
        FROM public.payments p
        WHERE p.organization_id = p_organization_id
          AND (p_record_id IS NULL OR p.id = p_record_id OR p.job_id = p_record_id)
        ORDER BY p.entry_at DESC, p.id DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    WHEN 'refunds' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT r.id, r.job_id, r.bill_id, r.refund_trigger, r.amount, r.refund_method, r.refund_date, r.status, r.created_at
        FROM public.refunds r
        WHERE r.organization_id = p_organization_id
          AND (p_record_id IS NULL OR r.id = p_record_id OR r.job_id = p_record_id)
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    WHEN 'audit_logs' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(t), '[]'::jsonb) INTO v_rows
      FROM (
        SELECT al.id, al.actor_user_id, al.actor_role, al.entity_type, al.entity_id, al.action, al.reason, al.created_at
        FROM public.audit_logs al
        WHERE al.organization_id = p_organization_id
        ORDER BY al.created_at DESC, al.id DESC
        LIMIT v_limit OFFSET v_offset
      ) t;

    ELSE
      RAISE EXCEPTION 'Unsupported diagnostic entity requested.' USING ERRCODE = '22023';
  END CASE;

  v_row_count := pg_catalog.jsonb_array_length(v_rows);

  PERFORM private.write_audit_log(
    p_organization_id,
    v_admin_uid,
    NULL,
    'super_admin',
    'support_diagnostic_read',
    COALESCE(p_record_id::text, p_entity),
    'support_read',
    NULL,
    NULL,
    NULL,
    v_check.session_id,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'entity', p_entity,
      'record_id', p_record_id,
      'limit', v_limit,
      'offset', v_offset,
      'row_count', v_row_count
    ))
  );

  RETURN jsonb_build_object(
    'allowed', true,
    'session_id', v_check.session_id,
    'expires_at', v_check.expires_at,
    'entity', p_entity,
    'row_count', v_row_count,
    'data', v_rows
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Function Execution Permissions (Least Privilege)
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION private.normalize_bd_mobile(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.sanitize_audit_jsonb(jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.rpc_request_otp(text, text, text, integer, inet) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_verify_otp(text, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_consume_otp(bigint, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_record_password_setup(uuid, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_register_shop_owner(uuid, bigint, text, text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_accept_staff_invite(uuid, bigint, uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.rpc_get_my_shops() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_create_additional_shop(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_create_shop_by_super_admin(text, text, text, text, text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_manage_shop_status(uuid, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_invite_staff(uuid, text, text, text, boolean, text[], integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_cancel_staff_invitation(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_suspend_staff(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_deactivate_staff(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_reactivate_staff(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_update_staff_role(uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_set_technician_payment_permission(uuid, uuid, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_request_support_access(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_approve_support_access(uuid, uuid, integer, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_end_or_revoke_support_access(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_audited_support_read(uuid, text, uuid, integer, integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION private.normalize_bd_mobile(text) FROM anon;
    REVOKE ALL ON FUNCTION private.sanitize_audit_jsonb(jsonb) FROM anon;

    REVOKE ALL ON FUNCTION public.rpc_request_otp(text, text, text, integer, inet) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_verify_otp(text, text, text, boolean) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_consume_otp(bigint, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_record_password_setup(uuid, bigint) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_register_shop_owner(uuid, bigint, text, text, text, text, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_accept_staff_invite(uuid, bigint, uuid) FROM anon;

    REVOKE ALL ON FUNCTION public.rpc_get_my_shops() FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_create_additional_shop(text, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_create_shop_by_super_admin(text, text, text, text, text, text, text, uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_manage_shop_status(uuid, text, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_invite_staff(uuid, text, text, text, boolean, text[], integer) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_cancel_staff_invitation(uuid, uuid, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_suspend_staff(uuid, uuid, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_deactivate_staff(uuid, uuid, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_reactivate_staff(uuid, uuid, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_update_staff_role(uuid, uuid, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_set_technician_payment_permission(uuid, uuid, boolean, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_request_support_access(uuid, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_approve_support_access(uuid, uuid, integer, boolean, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_end_or_revoke_support_access(uuid, uuid, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_audited_support_read(uuid, text, uuid, integer, integer) FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- Server/Edge-only OTP & Auth registration RPCs MUST NOT be callable directly by authenticated
    REVOKE ALL ON FUNCTION private.normalize_bd_mobile(text) FROM authenticated;
    REVOKE ALL ON FUNCTION private.sanitize_audit_jsonb(jsonb) FROM authenticated;
    REVOKE ALL ON FUNCTION public.rpc_request_otp(text, text, text, integer, inet) FROM authenticated;
    REVOKE ALL ON FUNCTION public.rpc_verify_otp(text, text, text, boolean) FROM authenticated;
    REVOKE ALL ON FUNCTION public.rpc_consume_otp(bigint, text, text) FROM authenticated;
    REVOKE ALL ON FUNCTION public.rpc_record_password_setup(uuid, bigint) FROM authenticated;
    REVOKE ALL ON FUNCTION public.rpc_register_shop_owner(uuid, bigint, text, text, text, text, text, text, text) FROM authenticated;
    REVOKE ALL ON FUNCTION public.rpc_accept_staff_invite(uuid, bigint, uuid) FROM authenticated;

    -- Authenticated RPCs (each internally verifies auth.uid() & role/ownership)
    GRANT EXECUTE ON FUNCTION public.rpc_get_my_shops() TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_create_additional_shop(text, text, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_create_shop_by_super_admin(text, text, text, text, text, text, text, uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_manage_shop_status(uuid, text, text, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_invite_staff(uuid, text, text, text, boolean, text[], integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_cancel_staff_invitation(uuid, uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_suspend_staff(uuid, uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_deactivate_staff(uuid, uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_reactivate_staff(uuid, uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_update_staff_role(uuid, uuid, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_set_technician_payment_permission(uuid, uuid, boolean, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_request_support_access(uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_approve_support_access(uuid, uuid, integer, boolean, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_end_or_revoke_support_access(uuid, uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_audited_support_read(uuid, text, uuid, integer, integer) TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION private.normalize_bd_mobile(text) TO service_role;
    GRANT EXECUTE ON FUNCTION private.sanitize_audit_jsonb(jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_request_otp(text, text, text, integer, inet) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_verify_otp(text, text, text, boolean) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_consume_otp(bigint, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_record_password_setup(uuid, bigint) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_register_shop_owner(uuid, bigint, text, text, text, text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_accept_staff_invite(uuid, bigint, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_get_my_shops() TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_create_additional_shop(text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_create_shop_by_super_admin(text, text, text, text, text, text, text, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_manage_shop_status(uuid, text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_invite_staff(uuid, text, text, text, boolean, text[], integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_cancel_staff_invitation(uuid, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_suspend_staff(uuid, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_deactivate_staff(uuid, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_reactivate_staff(uuid, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_update_staff_role(uuid, uuid, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_set_technician_payment_permission(uuid, uuid, boolean, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_request_support_access(uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_approve_support_access(uuid, uuid, integer, boolean, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_end_or_revoke_support_access(uuid, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_audited_support_read(uuid, text, uuid, integer, integer) TO service_role;
  END IF;
END
$$;

COMMIT;
