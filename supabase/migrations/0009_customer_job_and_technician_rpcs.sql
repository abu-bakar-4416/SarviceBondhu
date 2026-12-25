-- ============================================================================
-- ServiceBondhu — Phase 9: Customer, Appliance, Job & Technician RPCs
-- File: 0009_customer_job_and_technician_rpcs.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
--   - 0003_customers_and_appliances.sql
--   - 0004_service_jobs_technicians_and_history.sql
--   - 0006_support_access_and_audit_logs.sql
--   - 0007_rls_helpers_and_policies.sql
--   - 0008_auth_shop_and_staff_rpcs.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 9 ONLY):
--   1. Customer RPCs: rpc_create_customer, rpc_update_customer, rpc_archive_or_reactivate_customer
--   2. Appliance RPCs: rpc_create_appliance, rpc_update_appliance
--   3. Job RPCs: rpc_create_service_job, rpc_update_service_job, rpc_transition_job_status
--   4. Technician Assignment RPC: rpc_assign_or_replace_technicians (atomic Primary Replacement)
--   5. Work Notes RPC: rpc_add_job_work_note
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Customer Management RPCs
-- ----------------------------------------------------------------------------

-- 1a. Create customer (Owner/Manager; Duplicate mobile allowed with warning metadata)
CREATE OR REPLACE FUNCTION public.rpc_create_customer(
  p_organization_id uuid,
  p_name            text,
  p_mobile_number   text,
  p_alt_phone       text DEFAULT NULL,
  p_address         text DEFAULT NULL,
  p_area            text DEFAULT NULL,
  p_notes           text DEFAULT NULL
)
RETURNS TABLE (
  customer_id       uuid,
  normalized_mobile text,
  duplicate_warning boolean,
  duplicate_count   integer,
  existing_matches  jsonb
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid               uuid;
  v_actor_member_id   uuid;
  v_actor_role        text;
  v_normalized_mobile text;
  v_duplicate_count   integer;
  v_existing_matches  jsonb;
  v_customer_id       uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can create customers.' USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Customer name is required.' USING ERRCODE = '22023';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);
  v_normalized_mobile := private.normalize_bd_mobile(p_mobile_number);

  -- Check duplicate mobile numbers within the same shop (warning only, never blocks)
  SELECT
    COUNT(*)::integer,
    COALESCE(
      pg_catalog.jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'status', c.status
        )
        ORDER BY c.created_at DESC
      ),
      '[]'::jsonb
    )
  INTO v_duplicate_count, v_existing_matches
  FROM public.customers c
  WHERE c.organization_id = p_organization_id
    AND c.normalized_mobile = v_normalized_mobile;

  INSERT INTO public.customers (
    organization_id,
    name,
    mobile_number,
    normalized_mobile,
    alt_phone,
    address,
    area,
    notes,
    status,
    created_by_member_id
  )
  VALUES (
    p_organization_id,
    pg_catalog.btrim(p_name),
    pg_catalog.btrim(p_mobile_number),
    v_normalized_mobile,
    NULLIF(pg_catalog.btrim(COALESCE(p_alt_phone, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), ''),
    'active',
    v_actor_member_id
  )
  RETURNING id INTO v_customer_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'customer',
    v_customer_id::text,
    'customer_created',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', pg_catalog.btrim(p_name),
      'normalized_mobile', v_normalized_mobile,
      'area', NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
      'duplicate_warning', (v_duplicate_count > 0)
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN QUERY SELECT
    v_customer_id,
    v_normalized_mobile,
    (v_duplicate_count > 0),
    v_duplicate_count,
    v_existing_matches;
END;
$$;

-- 1b. Update customer profile (Owner/Manager; Duplicate mobile allowed with warning)
CREATE OR REPLACE FUNCTION public.rpc_update_customer(
  p_organization_id uuid,
  p_customer_id     uuid,
  p_name            text,
  p_mobile_number   text,
  p_alt_phone       text DEFAULT NULL,
  p_address         text DEFAULT NULL,
  p_area            text DEFAULT NULL,
  p_notes           text DEFAULT NULL
)
RETURNS TABLE (
  customer_id       uuid,
  normalized_mobile text,
  duplicate_warning boolean,
  duplicate_count   integer
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid               uuid;
  v_actor_member_id   uuid;
  v_actor_role        text;
  v_old_customer      public.customers%ROWTYPE;
  v_normalized_mobile text;
  v_duplicate_count   integer;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can update customers.' USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Customer name is required.' USING ERRCODE = '22023';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);
  v_normalized_mobile := private.normalize_bd_mobile(p_mobile_number);

  SELECT * INTO v_old_customer
  FROM public.customers c
  WHERE c.organization_id = p_organization_id
    AND c.id = p_customer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  SELECT COUNT(*)::integer INTO v_duplicate_count
  FROM public.customers c
  WHERE c.organization_id = p_organization_id
    AND c.normalized_mobile = v_normalized_mobile
    AND c.id <> p_customer_id;

  UPDATE public.customers
  SET name              = pg_catalog.btrim(p_name),
      mobile_number     = pg_catalog.btrim(p_mobile_number),
      normalized_mobile = v_normalized_mobile,
      alt_phone         = NULLIF(pg_catalog.btrim(COALESCE(p_alt_phone, '')), ''),
      address           = NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), ''),
      area              = NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
      notes             = NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), '')
  WHERE id = p_customer_id
    AND organization_id = p_organization_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'customer',
    p_customer_id::text,
    'customer_updated',
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', v_old_customer.name,
      'normalized_mobile', v_old_customer.normalized_mobile,
      'area', v_old_customer.area,
      'address', v_old_customer.address
    )),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', pg_catalog.btrim(p_name),
      'normalized_mobile', v_normalized_mobile,
      'area', NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
      'address', NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), '')
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN QUERY SELECT
    p_customer_id,
    v_normalized_mobile,
    (v_duplicate_count > 0),
    v_duplicate_count;
END;
$$;

-- 1c. Archive or Reactivate customer (Owner/Manager; preserves all historical jobs/bills/payments)
CREATE OR REPLACE FUNCTION public.rpc_archive_or_reactivate_customer(
  p_organization_id uuid,
  p_customer_id     uuid,
  p_target_status   text,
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
  v_actor_member_id uuid;
  v_actor_role      text;
  v_old_customer    public.customers%ROWTYPE;
  v_action          text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can archive or reactivate customers.' USING ERRCODE = '42501';
  END IF;

  IF p_target_status NOT IN ('active', 'archived') THEN
    RAISE EXCEPTION 'Target customer status must be active or archived.' USING ERRCODE = '22023';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  SELECT * INTO v_old_customer
  FROM public.customers c
  WHERE c.organization_id = p_organization_id
    AND c.id = p_customer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_old_customer.status = p_target_status THEN
    RAISE EXCEPTION 'Customer is already in status %.', p_target_status USING ERRCODE = '42501';
  END IF;

  IF p_target_status = 'archived' THEN
    UPDATE public.customers
    SET status                = 'archived',
        archived_at           = pg_catalog.now(),
        archived_by_member_id = v_actor_member_id
    WHERE id = p_customer_id
      AND organization_id = p_organization_id;

    v_action := 'customer_archived';
  ELSE
    UPDATE public.customers
    SET status                   = 'active',
        reactivated_at           = pg_catalog.now(),
        reactivated_by_member_id = v_actor_member_id
    WHERE id = p_customer_id
      AND organization_id = p_organization_id;

    v_action := 'customer_reactivated';
  END IF;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'customer',
    p_customer_id::text,
    v_action,
    jsonb_build_object('status', v_old_customer.status),
    jsonb_build_object('status', p_target_status),
    NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
    NULL,
    NULL
  );

  RETURN p_target_status;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Appliance Management RPCs
-- ----------------------------------------------------------------------------

-- 2a. Create appliance under an active customer in the same shop
CREATE OR REPLACE FUNCTION public.rpc_create_appliance(
  p_organization_id      uuid,
  p_customer_id          uuid,
  p_appliance_type       text,
  p_brand                text DEFAULT NULL,
  p_model                text DEFAULT NULL,
  p_serial_number        text DEFAULT NULL,
  p_installation_date    date DEFAULT NULL,
  p_warranty_expiry_date date DEFAULT NULL,
  p_notes                text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_actor_member_id uuid;
  v_actor_role      text;
  v_customer_status text;
  v_appliance_id    uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can register appliances.' USING ERRCODE = '42501';
  END IF;

  IF p_appliance_type NOT IN (
    'AC', 'Refrigerator', 'Washing Machine', 'RO Purifier', 'Water Filter', 'IPS', 'Oven', 'Other'
  ) THEN
    RAISE EXCEPTION 'Invalid appliance type.' USING ERRCODE = '22023';
  END IF;

  IF p_warranty_expiry_date IS NOT NULL
     AND p_installation_date IS NOT NULL
     AND p_warranty_expiry_date < p_installation_date THEN
    RAISE EXCEPTION 'Warranty expiry date cannot be earlier than installation date.' USING ERRCODE = '22023';
  END IF;

  SELECT c.status INTO v_customer_status
  FROM public.customers c
  WHERE c.organization_id = p_organization_id
    AND c.id = p_customer_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer does not belong to this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_customer_status <> 'active' THEN
    RAISE EXCEPTION 'Cannot register an appliance for an archived customer. Reactivate the customer first.' USING ERRCODE = '23514';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  INSERT INTO public.appliances (
    organization_id,
    customer_id,
    appliance_type,
    brand,
    model,
    serial_number,
    installation_date,
    warranty_expiry_date,
    notes,
    created_by_member_id
  )
  VALUES (
    p_organization_id,
    p_customer_id,
    p_appliance_type,
    NULLIF(pg_catalog.btrim(COALESCE(p_brand, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_model, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_serial_number, '')), ''),
    p_installation_date,
    p_warranty_expiry_date,
    NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), ''),
    v_actor_member_id
  )
  RETURNING id INTO v_appliance_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'appliance',
    v_appliance_id::text,
    'appliance_created',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'customer_id', p_customer_id,
      'appliance_type', p_appliance_type,
      'brand', NULLIF(pg_catalog.btrim(COALESCE(p_brand, '')), ''),
      'model', NULLIF(pg_catalog.btrim(COALESCE(p_model, '')), ''),
      'serial_number', NULLIF(pg_catalog.btrim(COALESCE(p_serial_number, '')), '')
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN v_appliance_id;
END;
$$;

-- 2b. Update appliance (re-verifies same-shop customer ownership & protects existing job history)
CREATE OR REPLACE FUNCTION public.rpc_update_appliance(
  p_organization_id      uuid,
  p_appliance_id         uuid,
  p_customer_id          uuid,
  p_appliance_type       text,
  p_brand                text DEFAULT NULL,
  p_model                text DEFAULT NULL,
  p_serial_number        text DEFAULT NULL,
  p_installation_date    date DEFAULT NULL,
  p_warranty_expiry_date date DEFAULT NULL,
  p_notes                text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_actor_member_id uuid;
  v_actor_role      text;
  v_old_appliance   public.appliances%ROWTYPE;
  v_customer_status text;
  v_has_jobs        boolean;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can update appliances.' USING ERRCODE = '42501';
  END IF;

  IF p_appliance_type NOT IN (
    'AC', 'Refrigerator', 'Washing Machine', 'RO Purifier', 'Water Filter', 'IPS', 'Oven', 'Other'
  ) THEN
    RAISE EXCEPTION 'Invalid appliance type.' USING ERRCODE = '22023';
  END IF;

  IF p_warranty_expiry_date IS NOT NULL
     AND p_installation_date IS NOT NULL
     AND p_warranty_expiry_date < p_installation_date THEN
    RAISE EXCEPTION 'Warranty expiry date cannot be earlier than installation date.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_old_appliance
  FROM public.appliances a
  WHERE a.organization_id = p_organization_id
    AND a.id = p_appliance_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appliance not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF p_customer_id IS DISTINCT FROM v_old_appliance.customer_id THEN
    SELECT c.status INTO v_customer_status
    FROM public.customers c
    WHERE c.organization_id = p_organization_id
      AND c.id = p_customer_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Target customer does not belong to this shop.' USING ERRCODE = 'P0002';
    END IF;

    IF v_customer_status <> 'active' THEN
      RAISE EXCEPTION 'Cannot reassign appliance to an archived customer.' USING ERRCODE = '23514';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.service_jobs sj
      WHERE sj.organization_id = p_organization_id
        AND sj.appliance_id = p_appliance_id
    ) INTO v_has_jobs;

    IF v_has_jobs THEN
      RAISE EXCEPTION 'Cannot transfer an appliance with existing service job history to another customer.' USING ERRCODE = '42501';
    END IF;
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  UPDATE public.appliances
  SET customer_id          = p_customer_id,
      appliance_type       = p_appliance_type,
      brand                = NULLIF(pg_catalog.btrim(COALESCE(p_brand, '')), ''),
      model                = NULLIF(pg_catalog.btrim(COALESCE(p_model, '')), ''),
      serial_number        = NULLIF(pg_catalog.btrim(COALESCE(p_serial_number, '')), ''),
      installation_date    = p_installation_date,
      warranty_expiry_date = p_warranty_expiry_date,
      notes                = NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), '')
  WHERE id = p_appliance_id
    AND organization_id = p_organization_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'appliance',
    p_appliance_id::text,
    'appliance_updated',
    private.sanitize_audit_jsonb(jsonb_build_object(
      'customer_id', v_old_appliance.customer_id,
      'appliance_type', v_old_appliance.appliance_type,
      'brand', v_old_appliance.brand,
      'model', v_old_appliance.model,
      'serial_number', v_old_appliance.serial_number
    )),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'customer_id', p_customer_id,
      'appliance_type', p_appliance_type,
      'brand', NULLIF(pg_catalog.btrim(COALESCE(p_brand, '')), ''),
      'model', NULLIF(pg_catalog.btrim(COALESCE(p_model, '')), ''),
      'serial_number', NULLIF(pg_catalog.btrim(COALESCE(p_serial_number, '')), '')
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN p_appliance_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Service Job Creation & Update RPCs
-- ----------------------------------------------------------------------------

-- 3a. Create Service Job with atomic sequential job_number & optional multi-tech assignment
CREATE OR REPLACE FUNCTION public.rpc_create_service_job(
  p_organization_id                uuid,
  p_customer_id                    uuid,
  p_appliance_id                   uuid,
  p_service_type                   text,
  p_issue_description              text,
  p_priority                       text        DEFAULT 'normal',
  p_scheduled_at                   timestamptz DEFAULT NULL,
  p_follow_up_of_job_id            uuid        DEFAULT NULL,
  p_primary_technician_member_id   uuid        DEFAULT NULL,
  p_supporting_technician_ids      uuid[]      DEFAULT NULL
)
RETURNS TABLE (
  job_id     uuid,
  job_number text,
  status     text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid              uuid;
  v_actor_member_id  uuid;
  v_actor_role       text;
  v_customer_status  text;
  v_app_customer_id  uuid;
  v_next_seq         bigint;
  v_job_number       text;
  v_initial_status   text;
  v_job_id           uuid;
  v_supporting_ids   uuid[];
  v_tech_id          uuid;
  v_tech_role        text;
  v_tech_status      text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can create service jobs.' USING ERRCODE = '42501';
  END IF;

  IF p_service_type IS NULL OR pg_catalog.length(pg_catalog.btrim(p_service_type)) = 0 THEN
    RAISE EXCEPTION 'Service type is required.' USING ERRCODE = '22023';
  END IF;

  IF p_issue_description IS NULL OR pg_catalog.length(pg_catalog.btrim(p_issue_description)) = 0 THEN
    RAISE EXCEPTION 'Issue description is required.' USING ERRCODE = '22023';
  END IF;

  IF p_priority NOT IN ('normal', 'urgent') THEN
    RAISE EXCEPTION 'Priority must be normal or urgent.' USING ERRCODE = '22023';
  END IF;

  -- Verify active customer belongs to the same shop
  SELECT c.status INTO v_customer_status
  FROM public.customers c
  WHERE c.organization_id = p_organization_id
    AND c.id = p_customer_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer does not belong to this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_customer_status <> 'active' THEN
    RAISE EXCEPTION 'Cannot create a service job for an archived customer.' USING ERRCODE = '23514';
  END IF;

  -- Verify appliance belongs to the same shop AND the selected customer
  SELECT a.customer_id INTO v_app_customer_id
  FROM public.appliances a
  WHERE a.organization_id = p_organization_id
    AND a.id = p_appliance_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appliance does not belong to this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_app_customer_id <> p_customer_id THEN
    RAISE EXCEPTION 'Selected appliance does not belong to the selected customer.' USING ERRCODE = '23514';
  END IF;

  -- Verify follow-up original job belongs to the same shop
  IF p_follow_up_of_job_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.service_jobs sj
      WHERE sj.organization_id = p_organization_id
        AND sj.id = p_follow_up_of_job_id
    ) THEN
      RAISE EXCEPTION 'Original follow-up job not found in this shop.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  v_supporting_ids := COALESCE(p_supporting_technician_ids, ARRAY[]::uuid[]);

  IF p_primary_technician_member_id IS NULL AND COALESCE(pg_catalog.array_length(v_supporting_ids, 1), 0) > 0 THEN
    RAISE EXCEPTION 'A primary technician must be assigned when supporting technicians are selected.' USING ERRCODE = '23514';
  END IF;

  -- Validate no duplicate or overlapping technicians
  IF COALESCE(pg_catalog.array_length(v_supporting_ids, 1), 0) > 0 THEN
    IF p_primary_technician_member_id = ANY (v_supporting_ids) THEN
      RAISE EXCEPTION 'Primary technician cannot also be listed as a supporting technician.' USING ERRCODE = '23514';
    END IF;

    IF (SELECT COUNT(DISTINCT x) FROM pg_catalog.unnest(v_supporting_ids) AS t(x))
       <> pg_catalog.array_length(v_supporting_ids, 1) THEN
      RAISE EXCEPTION 'Duplicate supporting technicians are not allowed on the same job.' USING ERRCODE = '23514';
    END IF;
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  -- Atomic per-shop job sequence counter lock
  UPDATE public.organization_counters oc
  SET last_job_sequence = oc.last_job_sequence + 1
  WHERE oc.organization_id = p_organization_id
  RETURNING oc.last_job_sequence INTO v_next_seq;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization counter missing for shop %.', p_organization_id USING ERRCODE = 'P0002';
  END IF;

  v_job_number := 'JOB-' || pg_catalog.lpad(v_next_seq::text, 4, '0');
  v_initial_status := CASE WHEN p_primary_technician_member_id IS NOT NULL THEN 'Assigned' ELSE 'Pending' END;

  INSERT INTO public.service_jobs (
    organization_id,
    job_number,
    customer_id,
    appliance_id,
    follow_up_of_job_id,
    service_type,
    issue_description,
    priority,
    status,
    scheduled_at,
    created_by_member_id,
    status_changed_by_member_id
  )
  VALUES (
    p_organization_id,
    v_job_number,
    p_customer_id,
    p_appliance_id,
    p_follow_up_of_job_id,
    pg_catalog.btrim(p_service_type),
    pg_catalog.btrim(p_issue_description),
    p_priority,
    v_initial_status,
    p_scheduled_at,
    v_actor_member_id,
    v_actor_member_id
  )
  RETURNING id INTO v_job_id;

  -- Record initial job status history
  INSERT INTO public.job_status_history (
    organization_id,
    job_id,
    from_status,
    to_status,
    is_workflow_exception,
    changed_by_member_id
  )
  VALUES (
    p_organization_id,
    v_job_id,
    NULL,
    v_initial_status,
    false,
    v_actor_member_id
  );

  -- Assign primary + supporting technicians if provided
  IF p_primary_technician_member_id IS NOT NULL THEN
    SELECT om.role, om.status
    INTO v_tech_role, v_tech_status
    FROM public.organization_members om
    WHERE om.organization_id = p_organization_id
      AND om.id = p_primary_technician_member_id;

    IF NOT FOUND OR v_tech_role <> 'technician' OR v_tech_status <> 'active' THEN
      RAISE EXCEPTION 'Primary technician must be an active technician in this shop.' USING ERRCODE = '23514';
    END IF;

    INSERT INTO public.job_technicians (
      organization_id, job_id, member_id, assignment_role, assigned_by_member_id
    )
    VALUES (
      p_organization_id, v_job_id, p_primary_technician_member_id, 'primary', v_actor_member_id
    );

    INSERT INTO public.job_technician_history (
      organization_id, job_id, member_id, action, previous_role, new_role, actor_member_id
    )
    VALUES (
      p_organization_id, v_job_id, p_primary_technician_member_id, 'assigned', NULL, 'primary', v_actor_member_id
    );

    FOREACH v_tech_id IN ARRAY v_supporting_ids
    LOOP
      SELECT om.role, om.status
      INTO v_tech_role, v_tech_status
      FROM public.organization_members om
      WHERE om.organization_id = p_organization_id
        AND om.id = v_tech_id;

      IF NOT FOUND OR v_tech_role <> 'technician' OR v_tech_status <> 'active' THEN
        RAISE EXCEPTION 'Every supporting technician must be an active technician in this shop.' USING ERRCODE = '23514';
      END IF;

      INSERT INTO public.job_technicians (
        organization_id, job_id, member_id, assignment_role, assigned_by_member_id
      )
      VALUES (
        p_organization_id, v_job_id, v_tech_id, 'supporting', v_actor_member_id
      );

      INSERT INTO public.job_technician_history (
        organization_id, job_id, member_id, action, previous_role, new_role, actor_member_id
      )
      VALUES (
        p_organization_id, v_job_id, v_tech_id, 'assigned', NULL, 'supporting', v_actor_member_id
      );
    END LOOP;
  END IF;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'service_job',
    v_job_id::text,
    'service_job_created',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'job_number', v_job_number,
      'customer_id', p_customer_id,
      'appliance_id', p_appliance_id,
      'status', v_initial_status,
      'primary_technician_member_id', p_primary_technician_member_id,
      'supporting_technician_ids', v_supporting_ids
    )),
    NULL,
    NULL,
    NULL
  );

  IF p_primary_technician_member_id IS NOT NULL THEN
    PERFORM private.write_audit_log(
      p_organization_id,
      v_uid,
      v_actor_member_id,
      v_actor_role,
      'service_job',
      v_job_id::text,
      'technician_assigned',
      NULL,
      private.sanitize_audit_jsonb(jsonb_build_object(
        'primary_technician_member_id', p_primary_technician_member_id,
        'supporting_technician_ids', v_supporting_ids
      )),
      NULL,
      NULL,
      NULL
    );
  END IF;

  RETURN QUERY SELECT v_job_id, v_job_number, v_initial_status;
END;
$$;

-- 3b. Update service job operational details (Owner/Manager; blocked for Completed/Cancelled)
CREATE OR REPLACE FUNCTION public.rpc_update_service_job(
  p_organization_id   uuid,
  p_job_id            uuid,
  p_service_type      text,
  p_issue_description text,
  p_priority          text,
  p_scheduled_at      timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_actor_member_id uuid;
  v_actor_role      text;
  v_old_job         public.service_jobs%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can update service jobs.' USING ERRCODE = '42501';
  END IF;

  IF p_service_type IS NULL OR pg_catalog.length(pg_catalog.btrim(p_service_type)) = 0 THEN
    RAISE EXCEPTION 'Service type is required.' USING ERRCODE = '22023';
  END IF;

  IF p_issue_description IS NULL OR pg_catalog.length(pg_catalog.btrim(p_issue_description)) = 0 THEN
    RAISE EXCEPTION 'Issue description is required.' USING ERRCODE = '22023';
  END IF;

  IF p_priority NOT IN ('normal', 'urgent') THEN
    RAISE EXCEPTION 'Priority must be normal or urgent.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_old_job
  FROM public.service_jobs sj
  WHERE sj.organization_id = p_organization_id
    AND sj.id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service job not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_old_job.status IN ('Completed', 'Cancelled') THEN
    RAISE EXCEPTION 'Cannot edit a % job. Create a follow-up job instead.', v_old_job.status USING ERRCODE = '42501';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  UPDATE public.service_jobs
  SET service_type      = pg_catalog.btrim(p_service_type),
      issue_description = pg_catalog.btrim(p_issue_description),
      priority          = p_priority,
      scheduled_at      = p_scheduled_at
  WHERE id = p_job_id
    AND organization_id = p_organization_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'service_job',
    p_job_id::text,
    'service_job_updated',
    private.sanitize_audit_jsonb(jsonb_build_object(
      'service_type', v_old_job.service_type,
      'issue_description', v_old_job.issue_description,
      'priority', v_old_job.priority,
      'scheduled_at', v_old_job.scheduled_at
    )),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'service_type', pg_catalog.btrim(p_service_type),
      'issue_description', pg_catalog.btrim(p_issue_description),
      'priority', p_priority,
      'scheduled_at', p_scheduled_at
    )),
    NULL,
    NULL,
    NULL
  );

  RETURN p_job_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Multi-Technician Assignment & Atomic Primary Replacement RPC
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_assign_or_replace_technicians(
  p_organization_id                uuid,
  p_job_id                         uuid,
  p_primary_technician_member_id   uuid   DEFAULT NULL,
  p_supporting_technician_ids      uuid[] DEFAULT ARRAY[]::uuid[],
  p_reason                         text   DEFAULT NULL
)
RETURNS TABLE (
  job_id              uuid,
  new_job_status      text,
  primary_member_id   uuid,
  supporting_count    integer
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid               uuid;
  v_actor_member_id   uuid;
  v_actor_role        text;
  v_job               public.service_jobs%ROWTYPE;
  v_supporting_ids    uuid[];
  v_target_all_ids    uuid[];
  v_tech_id           uuid;
  v_tech_role         text;
  v_tech_status       text;
  v_old_primary_id    uuid;
  v_old_row           record;
  v_action            text;
  v_new_status        text;
  v_new_prev_status   text;
  v_clean_reason      text;
  v_promoted_primary  boolean := false;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can assign or replace technicians.' USING ERRCODE = '42501';
  END IF;

  -- Lock service job row to prevent concurrent assignment race conditions
  SELECT * INTO v_job
  FROM public.service_jobs sj
  WHERE sj.organization_id = p_organization_id
    AND sj.id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service job not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  IF v_job.status IN ('Completed', 'Cancelled') THEN
    RAISE EXCEPTION 'Cannot change technician assignments on a % job.', v_job.status USING ERRCODE = '42501';
  END IF;

  v_supporting_ids := COALESCE(p_supporting_technician_ids, ARRAY[]::uuid[]);
  v_clean_reason := NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), '');

  -- Supporting technicians cannot exist without a Primary technician
  IF p_primary_technician_member_id IS NULL AND COALESCE(pg_catalog.array_length(v_supporting_ids, 1), 0) > 0 THEN
    RAISE EXCEPTION 'Cannot remove primary technician while supporting technicians remain. Select a supporting technician as the new primary first.' USING ERRCODE = '23514';
  END IF;

  IF p_primary_technician_member_id IS NOT NULL THEN
    IF p_primary_technician_member_id = ANY (v_supporting_ids) THEN
      RAISE EXCEPTION 'Primary technician cannot also be assigned as supporting on the same job.' USING ERRCODE = '23514';
    END IF;

    IF COALESCE(pg_catalog.array_length(v_supporting_ids, 1), 0) > 0 THEN
      IF (SELECT COUNT(DISTINCT x) FROM pg_catalog.unnest(v_supporting_ids) AS t(x))
         <> pg_catalog.array_length(v_supporting_ids, 1) THEN
        RAISE EXCEPTION 'Duplicate supporting technicians are not allowed.' USING ERRCODE = '23514';
      END IF;
    END IF;

    v_target_all_ids := ARRAY[p_primary_technician_member_id] || v_supporting_ids;
  ELSE
    v_target_all_ids := ARRAY[]::uuid[];
  END IF;

  -- Verify all target technicians are active technicians in this shop
  FOREACH v_tech_id IN ARRAY v_target_all_ids
  LOOP
    SELECT om.role, om.status
    INTO v_tech_role, v_tech_status
    FROM public.organization_members om
    WHERE om.organization_id = p_organization_id
      AND om.id = v_tech_id;

    IF NOT FOUND OR v_tech_role <> 'technician' OR v_tech_status <> 'active' THEN
      RAISE EXCEPTION 'Technician % must be an active technician in this shop.', v_tech_id USING ERRCODE = '23514';
    END IF;
  END LOOP;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  -- Capture existing primary before modifications
  SELECT jt.member_id INTO v_old_primary_id
  FROM public.job_technicians jt
  WHERE jt.organization_id = p_organization_id
    AND jt.job_id = p_job_id
    AND jt.assignment_role = 'primary';

  -- Rule 7: If replacing an existing primary while supporting techs exist (or existed),
  --         if the target still has supporting techs and primary changed, ensure a primary is selected.
  --         (Already guaranteed by v_supporting_ids check + p_primary_technician_member_id NOT NULL.)

  -- Step A: Log & remove technicians no longer in target roster
  FOR v_old_row IN
    SELECT jt.id, jt.member_id, jt.assignment_role, om.status AS member_status
    FROM public.job_technicians jt
    JOIN public.organization_members om
      ON om.organization_id = jt.organization_id
     AND om.id = jt.member_id
    WHERE jt.organization_id = p_organization_id
      AND jt.job_id = p_job_id
      AND NOT (jt.member_id = ANY (v_target_all_ids))
  LOOP
    v_action := CASE
      WHEN v_old_row.member_status IN ('suspended', 'deactivated') THEN 'reassigned_on_deactivation'
      ELSE 'unassigned'
    END;

    DELETE FROM public.job_technicians WHERE id = v_old_row.id;

    INSERT INTO public.job_technician_history (
      organization_id, job_id, member_id, action, previous_role, new_role, reason, actor_member_id
    )
    VALUES (
      p_organization_id, p_job_id, v_old_row.member_id, v_action, v_old_row.assignment_role, NULL, v_clean_reason, v_actor_member_id
    );
  END LOOP;

  -- Step B: Demote old primary if it remains as supporting (must happen BEFORE promoting new primary due to unique index)
  IF v_old_primary_id IS NOT NULL
     AND p_primary_technician_member_id IS DISTINCT FROM v_old_primary_id
     AND v_old_primary_id = ANY (v_supporting_ids) THEN
    UPDATE public.job_technicians
    SET assignment_role       = 'supporting',
        assigned_by_member_id = v_actor_member_id,
        assigned_at           = pg_catalog.now()
    WHERE organization_id = p_organization_id
      AND job_id = p_job_id
      AND member_id = v_old_primary_id;

    INSERT INTO public.job_technician_history (
      organization_id, job_id, member_id, action, previous_role, new_role, reason, actor_member_id
    )
    VALUES (
      p_organization_id, p_job_id, v_old_primary_id, 'demoted_to_supporting', 'primary', 'supporting', v_clean_reason, v_actor_member_id
    );
  END IF;

  -- Step C: Assign or promote new Primary technician
  IF p_primary_technician_member_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.job_technicians jt
      WHERE jt.organization_id = p_organization_id
        AND jt.job_id = p_job_id
        AND jt.member_id = p_primary_technician_member_id
    ) THEN
      IF v_old_primary_id IS DISTINCT FROM p_primary_technician_member_id THEN
        UPDATE public.job_technicians
        SET assignment_role       = 'primary',
            assigned_by_member_id = v_actor_member_id,
            assigned_at           = pg_catalog.now()
        WHERE organization_id = p_organization_id
          AND job_id = p_job_id
          AND member_id = p_primary_technician_member_id;

        INSERT INTO public.job_technician_history (
          organization_id, job_id, member_id, action, previous_role, new_role, reason, actor_member_id
        )
        VALUES (
          p_organization_id, p_job_id, p_primary_technician_member_id, 'promoted_to_primary', 'supporting', 'primary', v_clean_reason, v_actor_member_id
        );
        v_promoted_primary := true;
      END IF;
    ELSE
      INSERT INTO public.job_technicians (
        organization_id, job_id, member_id, assignment_role, assigned_by_member_id
      )
      VALUES (
        p_organization_id, p_job_id, p_primary_technician_member_id, 'primary', v_actor_member_id
      );

      INSERT INTO public.job_technician_history (
        organization_id, job_id, member_id, action, previous_role, new_role, reason, actor_member_id
      )
      VALUES (
        p_organization_id, p_job_id, p_primary_technician_member_id, 'assigned', NULL, 'primary', v_clean_reason, v_actor_member_id
      );
    END IF;

    -- Step D: Add newly assigned supporting technicians
    FOREACH v_tech_id IN ARRAY v_supporting_ids
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.job_technicians jt
        WHERE jt.organization_id = p_organization_id
          AND jt.job_id = p_job_id
          AND jt.member_id = v_tech_id
      ) THEN
        INSERT INTO public.job_technicians (
          organization_id, job_id, member_id, assignment_role, assigned_by_member_id
        )
        VALUES (
          p_organization_id, p_job_id, v_tech_id, 'supporting', v_actor_member_id
        );

        INSERT INTO public.job_technician_history (
          organization_id, job_id, member_id, action, previous_role, new_role, reason, actor_member_id
        )
        VALUES (
          p_organization_id, p_job_id, v_tech_id, 'assigned', NULL, 'supporting', v_clean_reason, v_actor_member_id
        );
      END IF;
    END LOOP;
  END IF;

  -- Step E: Sync job status when transitioning between unassigned (Pending) and assigned
  v_new_status := v_job.status;
  v_new_prev_status := v_job.previous_status;

  IF p_primary_technician_member_id IS NULL THEN
    IF v_job.status IN ('Assigned', 'In Progress') THEN
      v_new_status := 'Pending';
    ELSIF v_job.status = 'On Hold' THEN
      v_new_prev_status := 'Pending';
    END IF;
  ELSE
    IF v_job.status = 'Pending' THEN
      v_new_status := 'Assigned';
    ELSIF v_job.status = 'On Hold' AND v_job.previous_status = 'Pending' THEN
      v_new_prev_status := 'Assigned';
    END IF;
  END IF;

  IF v_new_status IS DISTINCT FROM v_job.status OR v_new_prev_status IS DISTINCT FROM v_job.previous_status THEN
    UPDATE public.service_jobs
    SET status                      = v_new_status,
        previous_status             = v_new_prev_status,
        status_changed_by_member_id = v_actor_member_id
    WHERE id = p_job_id
      AND organization_id = p_organization_id;

    IF v_new_status IS DISTINCT FROM v_job.status THEN
      INSERT INTO public.job_status_history (
        organization_id, job_id, from_status, to_status, reason_note, is_workflow_exception, changed_by_member_id
      )
      VALUES (
        p_organization_id, p_job_id, v_job.status, v_new_status, v_clean_reason, false, v_actor_member_id
      );
    END IF;
  END IF;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'service_job',
    p_job_id::text,
    CASE
      WHEN v_promoted_primary THEN 'primary_technician_promoted'
      WHEN p_primary_technician_member_id IS NULL THEN 'technician_unassigned'
      WHEN v_old_primary_id IS NOT NULL AND v_old_primary_id IS DISTINCT FROM p_primary_technician_member_id THEN 'technician_reassigned'
      ELSE 'technician_assigned'
    END,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'primary_member_id', v_old_primary_id,
      'status', v_job.status
    )),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'primary_member_id', p_primary_technician_member_id,
      'supporting_member_ids', v_supporting_ids,
      'status', v_new_status
    )),
    v_clean_reason,
    NULL,
    NULL
  );

  RETURN QUERY SELECT
    p_job_id,
    v_new_status,
    p_primary_technician_member_id,
    COALESCE(pg_catalog.array_length(v_supporting_ids, 1), 0)::integer;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Job Status Transition RPC
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_transition_job_status(
  p_organization_id       uuid,
  p_job_id                uuid,
  p_new_status            text,
  p_reason_code           text    DEFAULT NULL,
  p_reason_note           text    DEFAULT NULL,
  p_is_workflow_exception boolean DEFAULT false
)
RETURNS TABLE (
  job_id     uuid,
  old_status text,
  new_status text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid                uuid;
  v_actor_member_id    uuid;
  v_actor_role         text;
  v_is_manager_owner   boolean;
  v_is_primary         boolean;
  v_job                public.service_jobs%ROWTYPE;
  v_has_primary        boolean;
  v_clean_reason_code  text;
  v_clean_reason_note  text;
  v_new_prev_status    text;
  v_started_at         timestamptz;
  v_completed_at       timestamptz;
  v_cancelled_at       timestamptz;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.is_active_org_member(p_organization_id) THEN
    RAISE EXCEPTION 'Active organization membership is required.' USING ERRCODE = '42501';
  END IF;

  IF p_new_status NOT IN ('Pending', 'Assigned', 'In Progress', 'On Hold', 'Completed', 'Cancelled') THEN
    RAISE EXCEPTION 'Invalid job status: %.', p_new_status USING ERRCODE = '22023';
  END IF;

  v_is_manager_owner := private.has_org_role(p_organization_id, ARRAY['owner', 'manager']);
  v_is_primary := private.is_primary_on_job(p_organization_id, p_job_id);

  -- Supporting technicians and unassigned users cannot change job status
  IF NOT v_is_manager_owner AND NOT v_is_primary THEN
    RAISE EXCEPTION 'Only Owner, Manager, or the assigned Primary Technician can change job status.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_job
  FROM public.service_jobs sj
  WHERE sj.organization_id = p_organization_id
    AND sj.id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service job not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  -- Terminal state guard
  IF v_job.status IN ('Completed', 'Cancelled') THEN
    RAISE EXCEPTION 'Completed and Cancelled jobs cannot be reopened. Create a follow-up job instead.' USING ERRCODE = '42501';
  END IF;

  IF p_new_status = v_job.status THEN
    RAISE EXCEPTION 'Job is already in status %.', v_job.status USING ERRCODE = '22023';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);
  v_clean_reason_code := NULLIF(pg_catalog.btrim(COALESCE(p_reason_code, '')), '');
  v_clean_reason_note := NULLIF(pg_catalog.btrim(COALESCE(p_reason_note, '')), '');

  SELECT EXISTS (
    SELECT 1 FROM public.job_technicians jt
    WHERE jt.organization_id = p_organization_id
      AND jt.job_id = p_job_id
      AND jt.assignment_role = 'primary'
  ) INTO v_has_primary;

  -- Role & workflow validation
  IF NOT v_is_manager_owner THEN
    -- Primary Technician path
    IF p_new_status = 'Cancelled' THEN
      RAISE EXCEPTION 'Technicians are not authorized to cancel jobs. Contact Owner or Manager.' USING ERRCODE = '42501';
    END IF;

    IF p_is_workflow_exception THEN
      RAISE EXCEPTION 'Only Owner or Manager can perform a workflow exception.' USING ERRCODE = '42501';
    END IF;

    IF NOT (
      (v_job.status = 'Assigned' AND p_new_status IN ('In Progress', 'On Hold'))
      OR (v_job.status = 'In Progress' AND p_new_status IN ('Completed', 'On Hold'))
      OR (v_job.status = 'On Hold' AND p_new_status = v_job.previous_status)
    ) THEN
      RAISE EXCEPTION 'Invalid status transition from % to % for Primary Technician.', v_job.status, p_new_status USING ERRCODE = '42501';
    END IF;
  ELSE
    -- Owner / Manager path
    IF p_is_workflow_exception THEN
      IF v_clean_reason_note IS NULL THEN
        RAISE EXCEPTION 'A detailed reason note is mandatory for workflow exceptions.' USING ERRCODE = '22023';
      END IF;
    ELSE
      IF NOT (
        (v_job.status = 'Pending' AND p_new_status IN ('Assigned', 'On Hold', 'Cancelled'))
        OR (v_job.status = 'Assigned' AND p_new_status IN ('In Progress', 'On Hold', 'Cancelled'))
        OR (v_job.status = 'In Progress' AND p_new_status IN ('Completed', 'On Hold', 'Cancelled'))
        OR (v_job.status = 'On Hold' AND (p_new_status = v_job.previous_status OR p_new_status = 'Cancelled'))
      ) THEN
        RAISE EXCEPTION 'Invalid workflow transition from % to % (enable workflow exception with reason if required).', v_job.status, p_new_status USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  -- Require primary technician when moving into Assigned or In Progress (normal flow)
  IF p_new_status IN ('Assigned', 'In Progress') AND NOT v_has_primary AND NOT p_is_workflow_exception THEN
    RAISE EXCEPTION 'A Primary Technician must be assigned before moving job to %.', p_new_status USING ERRCODE = '23514';
  END IF;

  -- Validate On Hold & Cancelled reasons
  IF p_new_status = 'On Hold' THEN
    IF v_clean_reason_code IS NULL OR v_clean_reason_code NOT IN (
      'Waiting for Parts',
      'Waiting for Customer Decision',
      'Technician Issue',
      'Waiting for Additional Work Approval',
      'Other'
    ) THEN
      RAISE EXCEPTION 'A valid On Hold reason is required.' USING ERRCODE = '22023';
    END IF;
    IF v_clean_reason_code = 'Other' AND v_clean_reason_note IS NULL THEN
      RAISE EXCEPTION 'Additional note is required when On Hold reason is Other.' USING ERRCODE = '22023';
    END IF;
    v_new_prev_status := v_job.status;
  ELSIF p_new_status = 'Cancelled' THEN
    IF v_clean_reason_code IS NULL OR v_clean_reason_code NOT IN (
      'Customer Cancelled',
      'Customer Unreachable',
      'Job Created by Mistake',
      'Parts Unavailable',
      'Other'
    ) THEN
      RAISE EXCEPTION 'A valid Cancel reason is required.' USING ERRCODE = '22023';
    END IF;
    IF v_clean_reason_code = 'Other' AND v_clean_reason_note IS NULL THEN
      RAISE EXCEPTION 'Additional note is required when Cancel reason is Other.' USING ERRCODE = '22023';
    END IF;
    v_new_prev_status := NULL;
  ELSE
    v_new_prev_status := NULL;
    IF v_job.status = 'On Hold' THEN
      -- Clear hold reason upon resuming/progressing
      v_clean_reason_code := NULL;
    END IF;
  END IF;

  v_started_at   := CASE WHEN p_new_status = 'In Progress' THEN COALESCE(v_job.started_at, pg_catalog.now()) ELSE v_job.started_at END;
  v_completed_at := CASE WHEN p_new_status = 'Completed' THEN pg_catalog.now() ELSE v_job.completed_at END;
  v_cancelled_at := CASE WHEN p_new_status = 'Cancelled' THEN pg_catalog.now() ELSE v_job.cancelled_at END;

  UPDATE public.service_jobs
  SET status                      = p_new_status,
      previous_status             = v_new_prev_status,
      status_reason_code          = CASE WHEN p_new_status IN ('On Hold', 'Cancelled') THEN v_clean_reason_code ELSE NULL END,
      status_reason_note          = CASE WHEN p_new_status IN ('On Hold', 'Cancelled') THEN v_clean_reason_note ELSE NULL END,
      started_at                  = v_started_at,
      completed_at                = v_completed_at,
      cancelled_at                = v_cancelled_at,
      status_changed_by_member_id = v_actor_member_id
  WHERE id = p_job_id
    AND organization_id = p_organization_id;

  INSERT INTO public.job_status_history (
    organization_id,
    job_id,
    from_status,
    to_status,
    reason_code,
    reason_note,
    is_workflow_exception,
    changed_by_member_id
  )
  VALUES (
    p_organization_id,
    p_job_id,
    v_job.status,
    p_new_status,
    v_clean_reason_code,
    v_clean_reason_note,
    COALESCE(p_is_workflow_exception, false),
    v_actor_member_id
  );

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'service_job',
    p_job_id::text,
    'job_status_changed',
    jsonb_build_object('status', v_job.status),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'status', p_new_status,
      'reason_code', v_clean_reason_code,
      'is_workflow_exception', COALESCE(p_is_workflow_exception, false)
    )),
    COALESCE(v_clean_reason_note, v_clean_reason_code),
    NULL,
    NULL
  );

  RETURN QUERY SELECT p_job_id, v_job.status, p_new_status;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Job Work Notes RPC (Central Audited Entry for Owner, Manager & Assigned Techs)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_add_job_work_note(
  p_organization_id uuid,
  p_job_id          uuid,
  p_note            text
)
RETURNS bigint
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_actor_member_id uuid;
  v_actor_role      text;
  v_note_id         bigint;
  v_clean_note      text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.is_active_org_member(p_organization_id) THEN
    RAISE EXCEPTION 'Active organization membership is required.' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    private.has_org_role(p_organization_id, ARRAY['owner', 'manager'])
    OR (
      private.has_org_role(p_organization_id, ARRAY['technician'])
      AND private.is_assigned_to_job(p_organization_id, p_job_id)
    )
  ) THEN
    RAISE EXCEPTION 'Only Owner, Manager, or an assigned Technician can add work notes to this job.' USING ERRCODE = '42501';
  END IF;

  v_clean_note := pg_catalog.btrim(COALESCE(p_note, ''));
  IF pg_catalog.length(v_clean_note) = 0 THEN
    RAISE EXCEPTION 'Work note cannot be empty.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.service_jobs sj
    WHERE sj.organization_id = p_organization_id
      AND sj.id = p_job_id
  ) THEN
    RAISE EXCEPTION 'Service job not found in this shop.' USING ERRCODE = 'P0002';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  INSERT INTO public.job_work_notes (
    organization_id,
    job_id,
    author_member_id,
    note
  )
  VALUES (
    p_organization_id,
    p_job_id,
    v_actor_member_id,
    v_clean_note
  )
  RETURNING id INTO v_note_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'job_work_note',
    v_note_id::text,
    'job_work_note_created',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object('job_id', p_job_id)),
    NULL,
    NULL,
    NULL
  );

  RETURN v_note_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Function Execution Permissions (Least Privilege)
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.rpc_create_customer(uuid, text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_update_customer(uuid, uuid, text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_archive_or_reactivate_customer(uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_create_appliance(uuid, uuid, text, text, text, text, date, date, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_update_appliance(uuid, uuid, uuid, text, text, text, text, date, date, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_create_service_job(uuid, uuid, uuid, text, text, text, timestamptz, uuid, uuid, uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_update_service_job(uuid, uuid, text, text, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_assign_or_replace_technicians(uuid, uuid, uuid, uuid[], text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_transition_job_status(uuid, uuid, text, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_add_job_work_note(uuid, uuid, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.rpc_create_customer(uuid, text, text, text, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_update_customer(uuid, uuid, text, text, text, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_archive_or_reactivate_customer(uuid, uuid, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_create_appliance(uuid, uuid, text, text, text, text, date, date, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_update_appliance(uuid, uuid, uuid, text, text, text, text, date, date, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_create_service_job(uuid, uuid, uuid, text, text, text, timestamptz, uuid, uuid, uuid[]) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_update_service_job(uuid, uuid, text, text, text, timestamptz) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_assign_or_replace_technicians(uuid, uuid, uuid, uuid[], text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_transition_job_status(uuid, uuid, text, text, text, boolean) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_add_job_work_note(uuid, uuid, text) FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.rpc_create_customer(uuid, text, text, text, text, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_update_customer(uuid, uuid, text, text, text, text, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_archive_or_reactivate_customer(uuid, uuid, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_create_appliance(uuid, uuid, text, text, text, text, date, date, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_update_appliance(uuid, uuid, uuid, text, text, text, text, date, date, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_create_service_job(uuid, uuid, uuid, text, text, text, timestamptz, uuid, uuid, uuid[]) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_update_service_job(uuid, uuid, text, text, text, timestamptz) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_assign_or_replace_technicians(uuid, uuid, uuid, uuid[], text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_transition_job_status(uuid, uuid, text, text, text, boolean) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_add_job_work_note(uuid, uuid, text) TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.rpc_create_customer(uuid, text, text, text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_update_customer(uuid, uuid, text, text, text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_archive_or_reactivate_customer(uuid, uuid, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_create_appliance(uuid, uuid, text, text, text, text, date, date, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_update_appliance(uuid, uuid, uuid, text, text, text, text, date, date, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_create_service_job(uuid, uuid, uuid, text, text, text, timestamptz, uuid, uuid, uuid[]) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_update_service_job(uuid, uuid, text, text, text, timestamptz) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_assign_or_replace_technicians(uuid, uuid, uuid, uuid[], text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_transition_job_status(uuid, uuid, text, text, text, boolean) TO service_role;
    GRANT EXECUTE ON FUNCTION public.rpc_add_job_work_note(uuid, uuid, text) TO service_role;
  END IF;
END
$$;

COMMIT;
