-- ============================================================================
-- ServiceBondhu — Phase 10: Financial RPCs & Concurrency Locking
-- File: 0010_financial_rpcs_and_locking.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
--   - 0004_service_jobs_technicians_and_history.sql
--   - 0005_billing_payments_corrections_and_refunds.sql
--   - 0006_support_access_and_audit_logs.sql
--   - 0007_rls_helpers_and_policies.sql
--   - 0008_auth_shop_and_staff_rpcs.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 10 ONLY):
--   1. Billing RPC: rpc_upsert_job_bill (Simple & Detailed, advance backfill)
--   2. Payment RPC: rpc_record_payment (Role/Perm/Method/BDT/Overpayment/Idempotency)
--   3. Payment Correction & Void RPCs:
--        - rpc_request_payment_correction
--        - rpc_review_payment_correction
--        - rpc_void_or_reverse_payment
--   4. Bill Correction RPCs:
--        - rpc_request_bill_correction
--        - rpc_apply_or_review_bill_correction
--   5. Refund Workflow RPCs:
--        - rpc_request_refund (pending reservation & per-payment cap)
--        - rpc_review_refund (Owner approval/rejection)
--
-- Uniform Lock Acquisition Order (Deadlock Prevention):
--   Every financial RPC acquires FOR UPDATE on public.service_jobs first via
--   private.lock_job_financial_state(p_organization_id, p_job_id) before locking
--   job_bills -> payments -> correction_requests -> refunds.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Billing RPC (Simple & Detailed Bill; Advance Backfill; Pre-Payment Edits)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_upsert_job_bill(
  p_organization_id uuid,
  p_job_id          uuid,
  p_bill_type       text,
  p_total_amount    numeric(12, 2) DEFAULT 0,
  p_service_charge  numeric(12, 2) DEFAULT 0,
  p_parts_cost      numeric(12, 2) DEFAULT 0,
  p_fixed_discount  numeric(12, 2) DEFAULT 0
)
RETURNS TABLE (
  job_id               uuid,
  bill_id              uuid,
  bill_type            text,
  final_bill           numeric(12, 2),
  total_paid           numeric(12, 2),
  total_refunded       numeric(12, 2),
  net_paid             numeric(12, 2),
  due_amount           numeric(12, 2),
  refundable_amount    numeric(12, 2),
  job_payment_status   text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_actor_member_id uuid;
  v_actor_role      text;
  v_state           record;
  v_old_bill        public.job_bills%ROWTYPE;
  v_bill_id         uuid;
  v_total_amount    numeric(12, 2);
  v_service_charge  numeric(12, 2);
  v_parts_cost      numeric(12, 2);
  v_fixed_discount  numeric(12, 2);
  v_final_bill      numeric(12, 2);
  v_action          text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can create or edit bills.' USING ERRCODE = '42501';
  END IF;

  IF p_bill_type NOT IN ('simple', 'detailed') THEN
    RAISE EXCEPTION 'Bill type must be simple or detailed.' USING ERRCODE = '22023';
  END IF;

  v_total_amount   := COALESCE(p_total_amount, 0)::numeric(12, 2);
  v_service_charge := COALESCE(p_service_charge, 0)::numeric(12, 2);
  v_parts_cost     := COALESCE(p_parts_cost, 0)::numeric(12, 2);
  v_fixed_discount := COALESCE(p_fixed_discount, 0)::numeric(12, 2);

  IF v_total_amount < 0 OR v_service_charge < 0 OR v_parts_cost < 0 OR v_fixed_discount < 0 THEN
    RAISE EXCEPTION 'Bill amounts and discount cannot be negative.' USING ERRCODE = '22023';
  END IF;

  IF p_bill_type = 'simple' THEN
    v_service_charge := 0;
    v_parts_cost     := 0;
    v_fixed_discount := 0;
    v_final_bill     := v_total_amount;
  ELSE
    IF v_fixed_discount > (v_service_charge + v_parts_cost) THEN
      RAISE EXCEPTION 'Fixed discount (%) cannot exceed subtotal (%).', v_fixed_discount, (v_service_charge + v_parts_cost) USING ERRCODE = '23514';
    END IF;
    v_total_amount := 0;
    v_final_bill   := (v_service_charge + v_parts_cost) - v_fixed_discount;
  END IF;

  -- Lock parent job row first (uniform lock order)
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  IF v_state.job_status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cannot create or edit a bill on a Cancelled job.' USING ERRCODE = '23514';
  END IF;

  -- Lock if bill already exists AND valid payment(s) exist
  IF v_state.bill_id IS NOT NULL AND v_state.total_paid > 0 THEN
    RAISE EXCEPTION 'Bill is locked after payment has been recorded. Use the Bill Correction workflow.' USING ERRCODE = '42501';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  IF v_state.bill_id IS NULL THEN
    INSERT INTO public.job_bills (
      organization_id,
      job_id,
      bill_type,
      total_amount,
      service_charge,
      parts_cost,
      fixed_discount,
      final_bill,
      created_by_member_id,
      updated_by_member_id
    )
    VALUES (
      p_organization_id,
      p_job_id,
      p_bill_type,
      v_total_amount,
      v_service_charge,
      v_parts_cost,
      v_fixed_discount,
      v_final_bill,
      v_actor_member_id,
      v_actor_member_id
    )
    RETURNING id INTO v_bill_id;

    -- Backfill bill_id on any Advance Payments recorded before the bill existed
    UPDATE public.payments p
    SET bill_id = v_bill_id
    WHERE p.organization_id = p_organization_id
      AND p.job_id = p_job_id
      AND p.bill_id IS NULL
      AND p.status = 'valid';

    v_action := 'job_bill_created';

    PERFORM private.write_audit_log(
      p_organization_id,
      v_uid,
      v_actor_member_id,
      v_actor_role,
      'job_bill',
      v_bill_id::text,
      v_action,
      NULL,
      private.sanitize_audit_jsonb(jsonb_build_object(
        'job_id', p_job_id,
        'bill_type', p_bill_type,
        'total_amount', v_total_amount,
        'service_charge', v_service_charge,
        'parts_cost', v_parts_cost,
        'fixed_discount', v_fixed_discount,
        'final_bill', v_final_bill
      )),
      NULL,
      NULL,
      NULL
    );
  ELSE
    SELECT * INTO v_old_bill
    FROM public.job_bills jb
    WHERE jb.organization_id = p_organization_id
      AND jb.id = v_state.bill_id
    FOR UPDATE;

    v_bill_id := v_old_bill.id;

    UPDATE public.job_bills
    SET bill_type            = p_bill_type,
        total_amount         = v_total_amount,
        service_charge       = v_service_charge,
        parts_cost           = v_parts_cost,
        fixed_discount       = v_fixed_discount,
        final_bill           = v_final_bill,
        updated_by_member_id = v_actor_member_id
    WHERE id = v_bill_id
      AND organization_id = p_organization_id;

    v_action := 'job_bill_updated';

    PERFORM private.write_audit_log(
      p_organization_id,
      v_uid,
      v_actor_member_id,
      v_actor_role,
      'job_bill',
      v_bill_id::text,
      v_action,
      private.sanitize_audit_jsonb(jsonb_build_object(
        'bill_type', v_old_bill.bill_type,
        'total_amount', v_old_bill.total_amount,
        'service_charge', v_old_bill.service_charge,
        'parts_cost', v_old_bill.parts_cost,
        'fixed_discount', v_old_bill.fixed_discount,
        'final_bill', v_old_bill.final_bill
      )),
      private.sanitize_audit_jsonb(jsonb_build_object(
        'bill_type', p_bill_type,
        'total_amount', v_total_amount,
        'service_charge', v_service_charge,
        'parts_cost', v_parts_cost,
        'fixed_discount', v_fixed_discount,
        'final_bill', v_final_bill
      )),
      NULL,
      NULL,
      NULL
    );
  END IF;

  RETURN QUERY
  SELECT
    s.job_id,
    s.bill_id,
    s.bill_type,
    s.effective_final_bill AS final_bill,
    s.total_paid,
    s.total_refunded,
    s.net_paid,
    s.due_amount,
    s.refundable_amount,
    s.job_payment_status
  FROM public.v_job_financial_summary s
  WHERE s.job_id = p_job_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Payment Recording RPC (Advance, Partial, Full, Idempotent, Role-Enforced)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_record_payment(
  p_organization_id        uuid,
  p_job_id                 uuid,
  p_amount                 numeric(12, 2),
  p_payment_method         text,
  p_payment_date           date,
  p_collected_by_member_id uuid DEFAULT NULL,
  p_transaction_id         text DEFAULT NULL,
  p_reference_note         text DEFAULT NULL,
  p_idempotency_key        text DEFAULT NULL
)
RETURNS TABLE (
  payment_id         uuid,
  job_id             uuid,
  bill_id            uuid,
  amount             numeric(12, 2),
  total_paid         numeric(12, 2),
  net_paid           numeric(12, 2),
  due_amount         numeric(12, 2),
  job_payment_status text,
  is_duplicate_retry boolean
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
  v_collected_by     uuid;
  v_collector_status text;
  v_state            record;
  v_clean_txn        text;
  v_clean_ref        text;
  v_clean_idem       text;
  v_existing_pay     public.payments%ROWTYPE;
  v_payment_id       uuid;
  v_summary          record;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.is_active_org_member(p_organization_id) THEN
    RAISE EXCEPTION 'Active organization membership is required.' USING ERRCODE = '42501';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  IF p_payment_method NOT IN ('Cash', 'bKash', 'Nagad', 'Rocket', 'Bank Transfer') THEN
    RAISE EXCEPTION 'Invalid payment method: %.', p_payment_method USING ERRCODE = '22023';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.' USING ERRCODE = '22023';
  END IF;

  IF p_payment_date IS NULL OR p_payment_date > private.bdt_today() THEN
    RAISE EXCEPTION 'Future payment dates are not permitted (Bangladesh date: %).', private.bdt_today() USING ERRCODE = '23514';
  END IF;

  v_clean_txn  := NULLIF(pg_catalog.btrim(COALESCE(p_transaction_id, '')), '');
  v_clean_ref  := NULLIF(pg_catalog.btrim(COALESCE(p_reference_note, '')), '');
  v_clean_idem := NULLIF(pg_catalog.btrim(COALESCE(p_idempotency_key, '')), '');

  IF p_payment_method <> 'Cash' AND v_clean_txn IS NULL AND v_clean_ref IS NULL THEN
    RAISE EXCEPTION 'Transaction ID or Reference/Note is required for % payments.', p_payment_method USING ERRCODE = '22023';
  END IF;

  -- Enforce Role-based collection permissions
  IF v_actor_role = 'technician' THEN
    IF NOT private.can_technician_collect_payment(p_organization_id) THEN
      RAISE EXCEPTION 'Technician does not have permission to collect or record payments.' USING ERRCODE = '42501';
    END IF;

    IF NOT private.is_assigned_to_job(p_organization_id, p_job_id) THEN
      RAISE EXCEPTION 'Technicians can only record payments for jobs assigned to them.' USING ERRCODE = '42501';
    END IF;

    IF p_payment_method NOT IN ('Cash', 'bKash', 'Nagad') THEN
      RAISE EXCEPTION 'Technicians may only record Cash, bKash, or Nagad payments.' USING ERRCODE = '42501';
    END IF;

    IF p_collected_by_member_id IS NOT NULL AND p_collected_by_member_id <> v_actor_member_id THEN
      RAISE EXCEPTION 'Technicians can only record payments collected by themselves.' USING ERRCODE = '42501';
    END IF;

    v_collected_by := v_actor_member_id;
  ELSIF v_actor_role IN ('owner', 'manager') THEN
    v_collected_by := COALESCE(p_collected_by_member_id, v_actor_member_id);

    SELECT om.status INTO v_collector_status
    FROM public.organization_members om
    WHERE om.organization_id = p_organization_id
      AND om.id = v_collected_by;

    IF NOT FOUND OR v_collector_status <> 'active' THEN
      RAISE EXCEPTION 'Selected collector must be an active member of this shop.' USING ERRCODE = '23514';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unauthorized role for payment recording.' USING ERRCODE = '42501';
  END IF;

  -- Lock parent service job row first to serialize concurrent payments
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  -- Idempotency check under job lock
  IF v_clean_idem IS NOT NULL THEN
    SELECT * INTO v_existing_pay
    FROM public.payments p
    WHERE p.organization_id = p_organization_id
      AND p.idempotency_key = v_clean_idem;

    IF FOUND THEN
      IF v_existing_pay.job_id <> p_job_id THEN
        RAISE EXCEPTION 'Idempotency key has already been used for another job.' USING ERRCODE = '23505';
      END IF;

      IF v_existing_pay.amount IS DISTINCT FROM p_amount::numeric(12, 2)
         OR v_existing_pay.payment_method IS DISTINCT FROM p_payment_method
         OR v_existing_pay.payment_date IS DISTINCT FROM p_payment_date
         OR v_existing_pay.collected_by_member_id IS DISTINCT FROM v_collected_by
         OR v_existing_pay.transaction_id IS DISTINCT FROM v_clean_txn
         OR v_existing_pay.reference_note IS DISTINCT FROM v_clean_ref THEN
        RAISE EXCEPTION 'Idempotency key "%" was already used with a different payment payload.', v_clean_idem USING ERRCODE = '23505';
      END IF;

      SELECT s.total_paid, s.net_paid, s.due_amount,
        CASE
          WHEN s.job_status = 'Cancelled' THEN CASE WHEN s.net_paid > 0 OR s.bill_id IS NOT NULL THEN 'No Charge' ELSE 'Unbilled' END
          WHEN s.bill_id IS NULL THEN CASE WHEN s.net_paid > 0 THEN 'Advance Collected' ELSE 'Unbilled' END
          WHEN s.effective_final_bill = 0 THEN 'No Charge'
          WHEN s.net_paid <= 0 THEN 'Unpaid'
          WHEN s.net_paid < s.effective_final_bill THEN 'Partial'
          ELSE 'Paid'
        END AS job_payment_status
      INTO v_summary
      FROM private.lock_job_financial_state(p_organization_id, p_job_id) s;

      RETURN QUERY SELECT
        v_existing_pay.id,
        v_existing_pay.job_id,
        v_existing_pay.bill_id,
        v_existing_pay.amount,
        v_summary.total_paid,
        v_summary.net_paid,
        v_summary.due_amount,
        v_summary.job_payment_status,
        true;
      RETURN;
    END IF;
  END IF;

  IF v_state.job_status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cannot record payments on a Cancelled job.' USING ERRCODE = '23514';
  END IF;

  -- Overpayment prevention when bill exists
  IF v_state.bill_id IS NOT NULL AND p_amount > v_state.due_amount THEN
    RAISE EXCEPTION 'Payment amount (%) exceeds current due amount (%). Overpayment is not allowed.', p_amount, v_state.due_amount USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.payments (
    organization_id,
    job_id,
    bill_id,
    amount,
    payment_method,
    transaction_id,
    reference_note,
    payment_date,
    collected_by_member_id,
    recorded_by_member_id,
    idempotency_key,
    status
  )
  VALUES (
    p_organization_id,
    p_job_id,
    v_state.bill_id, -- NULL when Advance payment precedes bill creation
    p_amount,
    p_payment_method,
    v_clean_txn,
    v_clean_ref,
    p_payment_date,
    v_collected_by,
    v_actor_member_id,
    v_clean_idem,
    'valid'
  )
  RETURNING id INTO v_payment_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'payment',
    v_payment_id::text,
    'payment_recorded',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'job_id', p_job_id,
      'bill_id', v_state.bill_id,
      'amount', p_amount,
      'payment_method', p_payment_method,
      'payment_date', p_payment_date,
      'collected_by_member_id', v_collected_by,
      'recorded_by_member_id', v_actor_member_id,
      'is_advance_before_bill', (v_state.bill_id IS NULL)
    )),
    NULL,
    NULL,
    NULL
  );

  SELECT s.total_paid, s.net_paid, s.due_amount,
    CASE
      WHEN s.job_status = 'Cancelled' THEN CASE WHEN s.net_paid > 0 OR s.bill_id IS NOT NULL THEN 'No Charge' ELSE 'Unbilled' END
      WHEN s.bill_id IS NULL THEN CASE WHEN s.net_paid > 0 THEN 'Advance Collected' ELSE 'Unbilled' END
      WHEN s.effective_final_bill = 0 THEN 'No Charge'
      WHEN s.net_paid <= 0 THEN 'Unpaid'
      WHEN s.net_paid < s.effective_final_bill THEN 'Partial'
      ELSE 'Paid'
    END AS job_payment_status
  INTO v_summary
  FROM private.lock_job_financial_state(p_organization_id, p_job_id) s;

  RETURN QUERY SELECT
    v_payment_id,
    p_job_id,
    v_state.bill_id,
    p_amount,
    v_summary.total_paid,
    v_summary.net_paid,
    v_summary.due_amount,
    v_summary.job_payment_status,
    false;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Payment Correction Request, Review & Void/Reverse RPCs
-- ----------------------------------------------------------------------------

-- 3a. Manager (or Owner) requests correction for an erroneous payment
CREATE OR REPLACE FUNCTION public.rpc_request_payment_correction(
  p_organization_id  uuid,
  p_job_id           uuid,
  p_payment_id       uuid,
  p_reason           text,
  p_proposed_details jsonb DEFAULT NULL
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
  v_state           record;
  v_payment         public.payments%ROWTYPE;
  v_request_id      uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can request payment correction.' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Reason is required for payment correction requests.' USING ERRCODE = '22023';
  END IF;

  -- Lock parent job row first
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  SELECT * INTO v_payment
  FROM public.payments p
  WHERE p.organization_id = p_organization_id
    AND p.job_id = p_job_id
    AND p.id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found for this job.' USING ERRCODE = 'P0002';
  END IF;

  IF v_payment.status <> 'valid' THEN
    RAISE EXCEPTION 'Only valid payments can be requested for correction (current: %).', v_payment.status USING ERRCODE = '42501';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  INSERT INTO public.payment_correction_requests (
    organization_id,
    job_id,
    payment_id,
    requested_by_member_id,
    proposed_details,
    reason,
    status
  )
  VALUES (
    p_organization_id,
    p_job_id,
    p_payment_id,
    v_actor_member_id,
    private.sanitize_audit_jsonb(p_proposed_details),
    pg_catalog.btrim(p_reason),
    'pending'
  )
  RETURNING id INTO v_request_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'payment_correction_request',
    v_request_id::text,
    'payment_correction_requested',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'job_id', p_job_id,
      'payment_id', p_payment_id,
      'proposed_details', p_proposed_details
    )),
    pg_catalog.btrim(p_reason),
    NULL,
    NULL
  );

  RETURN v_request_id;
END;
$$;

-- 3b. Owner directly Voids/Reverses a valid payment (preserves immutable record)
CREATE OR REPLACE FUNCTION public.rpc_void_or_reverse_payment(
  p_organization_id       uuid,
  p_job_id                uuid,
  p_payment_id            uuid,
  p_reason                text,
  p_correction_request_id uuid DEFAULT NULL
)
RETURNS TABLE (
  payment_id         uuid,
  total_paid         numeric(12, 2),
  total_refunded     numeric(12, 2),
  net_paid           numeric(12, 2),
  due_amount         numeric(12, 2),
  refundable_amount  numeric(12, 2),
  job_payment_status text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid               uuid;
  v_owner_member_id   uuid;
  v_state             record;
  v_payment           public.payments%ROWTYPE;
  v_req               public.payment_correction_requests%ROWTYPE;
  v_remaining_paid    numeric(12, 2);
  v_linked_refunds    numeric(12, 2);
  v_summary           record;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can void or reverse payments.' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'A reason is mandatory to void or reverse a payment.' USING ERRCODE = '22023';
  END IF;

  -- Uniform lock order: service_jobs -> payments -> payment_correction_requests
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  SELECT * INTO v_payment
  FROM public.payments p
  WHERE p.organization_id = p_organization_id
    AND p.job_id = p_job_id
    AND p.id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found for this job.' USING ERRCODE = 'P0002';
  END IF;

  IF v_payment.status = 'voided' THEN
    RAISE EXCEPTION 'Payment % has already been voided.', p_payment_id USING ERRCODE = '42501';
  END IF;

  -- Accounting safety: cannot void a payment if approved/pending refunds would exceed remaining valid payments
  v_remaining_paid := (v_state.total_paid - v_payment.amount)::numeric(12, 2);
  IF v_remaining_paid < (v_state.total_refunded + v_state.pending_refund_amount) THEN
    RAISE EXCEPTION 'Cannot void payment %: total approved/pending refunds exceed remaining valid payments.', p_payment_id USING ERRCODE = '23514';
  END IF;

  SELECT COALESCE(SUM(r.amount), 0)::numeric(12, 2)
  INTO v_linked_refunds
  FROM public.refunds r
  WHERE r.organization_id = p_organization_id
    AND r.job_id = p_job_id
    AND r.payment_id = p_payment_id
    AND r.status IN ('approved', 'pending_approval');

  IF v_linked_refunds > 0 THEN
    RAISE EXCEPTION 'Cannot void payment % because an approved or pending refund is linked to it.', p_payment_id USING ERRCODE = '23514';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  UPDATE public.payments
  SET status              = 'voided',
      voided_by_member_id = v_owner_member_id,
      voided_at           = pg_catalog.now(),
      void_reason         = pg_catalog.btrim(p_reason)
  WHERE id = v_payment.id
    AND organization_id = p_organization_id;

  IF p_correction_request_id IS NOT NULL THEN
    SELECT * INTO v_req
    FROM public.payment_correction_requests pcr
    WHERE pcr.organization_id = p_organization_id
      AND pcr.job_id = p_job_id
      AND pcr.payment_id = p_payment_id
      AND pcr.id = p_correction_request_id
    FOR UPDATE;

    IF FOUND AND v_req.status = 'pending' THEN
      UPDATE public.payment_correction_requests
      SET status                = 'approved',
          reviewed_by_member_id = v_owner_member_id,
          review_note           = pg_catalog.btrim(p_reason),
          reviewed_at           = pg_catalog.now()
      WHERE id = v_req.id;
    END IF;
  END IF;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'payment',
    v_payment.id::text,
    'payment_voided',
    private.sanitize_audit_jsonb(jsonb_build_object(
      'status', 'valid',
      'amount', v_payment.amount,
      'payment_method', v_payment.payment_method,
      'payment_date', v_payment.payment_date
    )),
    jsonb_build_object('status', 'voided', 'voided_at', pg_catalog.now()),
    pg_catalog.btrim(p_reason),
    NULL,
    jsonb_build_object('job_id', p_job_id, 'correction_request_id', p_correction_request_id)
  );

  SELECT s.total_paid, s.total_refunded, s.net_paid, s.due_amount, s.refundable_amount, s.job_payment_status
  INTO v_summary
  FROM public.v_job_financial_summary s
  WHERE s.job_id = p_job_id;

  RETURN QUERY SELECT
    v_payment.id,
    v_summary.total_paid,
    v_summary.total_refunded,
    v_summary.net_paid,
    v_summary.due_amount,
    v_summary.refundable_amount,
    v_summary.job_payment_status;
END;
$$;

-- 3c. Owner Approves/Rejects Manager Payment Correction Request (with optional atomic Replacement Payment)
CREATE OR REPLACE FUNCTION public.rpc_review_payment_correction(
  p_organization_id             uuid,
  p_job_id                      uuid,
  p_correction_request_id       uuid,
  p_approve                     boolean,
  p_review_note                 text           DEFAULT NULL,
  p_record_replacement          boolean        DEFAULT false,
  p_replacement_amount          numeric(12, 2) DEFAULT NULL,
  p_replacement_method          text           DEFAULT NULL,
  p_replacement_date            date           DEFAULT NULL,
  p_replacement_collected_by    uuid           DEFAULT NULL,
  p_replacement_transaction_id  text           DEFAULT NULL,
  p_replacement_reference_note  text           DEFAULT NULL,
  p_replacement_idempotency_key text           DEFAULT NULL
)
RETURNS TABLE (
  request_id             uuid,
  request_status         text,
  voided_payment_id      uuid,
  replacement_payment_id uuid,
  due_amount             numeric(12, 2),
  refundable_amount      numeric(12, 2)
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid              uuid;
  v_owner_member_id  uuid;
  v_state            record;
  v_req_payment_id   uuid;
  v_req              public.payment_correction_requests%ROWTYPE;
  v_old_pay          public.payments%ROWTYPE;
  v_void_reason      text;
  v_rep_payment_id   uuid := NULL;
  v_rep_rec          record;
  v_summary          record;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can approve or reject payment correction requests.' USING ERRCODE = '42501';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  -- Uniform lock order: service_jobs -> payments (when approving) -> payment_correction_requests
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  SELECT pcr.payment_id
  INTO v_req_payment_id
  FROM public.payment_correction_requests pcr
  WHERE pcr.organization_id = p_organization_id
    AND pcr.job_id = p_job_id
    AND pcr.id = p_correction_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment correction request not found.' USING ERRCODE = 'P0002';
  END IF;

  IF p_approve THEN
    SELECT * INTO v_old_pay
    FROM public.payments p
    WHERE p.organization_id = p_organization_id
      AND p.job_id = p_job_id
      AND p.id = v_req_payment_id
    FOR UPDATE;
  END IF;

  SELECT * INTO v_req
  FROM public.payment_correction_requests pcr
  WHERE pcr.organization_id = p_organization_id
    AND pcr.job_id = p_job_id
    AND pcr.id = p_correction_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment correction request not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment correction request has already been %.', v_req.status USING ERRCODE = '42501';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.payment_correction_requests
    SET status                = 'rejected',
        reviewed_by_member_id = v_owner_member_id,
        review_note           = NULLIF(pg_catalog.btrim(COALESCE(p_review_note, '')), ''),
        reviewed_at           = pg_catalog.now()
    WHERE id = v_req.id;

    PERFORM private.write_audit_log(
      p_organization_id,
      v_uid,
      v_owner_member_id,
      'owner',
      'payment_correction_request',
      v_req.id::text,
      'payment_correction_rejected',
      jsonb_build_object('status', 'pending'),
      jsonb_build_object('status', 'rejected', 'payment_id', v_req.payment_id),
      NULLIF(pg_catalog.btrim(COALESCE(p_review_note, '')), ''),
      NULL,
      NULL
    );

    SELECT s.due_amount, s.refundable_amount INTO v_summary
    FROM public.v_job_financial_summary s WHERE s.job_id = p_job_id;

    RETURN QUERY SELECT v_req.id, 'rejected'::text, NULL::uuid, NULL::uuid, v_summary.due_amount, v_summary.refundable_amount;
    RETURN;
  END IF;

  -- Approve: void the erroneous payment first
  v_void_reason := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_review_note, '')), ''), v_req.reason);

  PERFORM public.rpc_void_or_reverse_payment(
    p_organization_id,
    p_job_id,
    v_req.payment_id,
    v_void_reason,
    v_req.id
  );

  -- Optionally record the corrected replacement payment inside the same atomic transaction
  IF p_record_replacement THEN
    SELECT r.payment_id INTO v_rep_payment_id
    FROM public.rpc_record_payment(
      p_organization_id,
      p_job_id,
      p_replacement_amount,
      p_replacement_method,
      p_replacement_date,
      p_replacement_collected_by,
      p_replacement_transaction_id,
      p_replacement_reference_note,
      p_replacement_idempotency_key
    ) r;

    UPDATE public.payment_correction_requests
    SET replacement_payment_id = v_rep_payment_id
    WHERE id = v_req.id;
  END IF;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'payment_correction_request',
    v_req.id::text,
    'payment_correction_approved',
    jsonb_build_object('status', 'pending'),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'status', 'approved',
      'voided_payment_id', v_req.payment_id,
      'replacement_payment_id', v_rep_payment_id
    )),
    v_void_reason,
    NULL,
    NULL
  );

  SELECT s.due_amount, s.refundable_amount INTO v_summary
  FROM public.v_job_financial_summary s WHERE s.job_id = p_job_id;

  RETURN QUERY SELECT v_req.id, 'approved'::text, v_req.payment_id, v_rep_payment_id, v_summary.due_amount, v_summary.refundable_amount;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Bill Correction Workflow RPCs
-- ----------------------------------------------------------------------------

-- 4a. Manager (or Owner) requests a bill correction after payment
CREATE OR REPLACE FUNCTION public.rpc_request_bill_correction(
  p_organization_id         uuid,
  p_job_id                  uuid,
  p_proposed_bill_type      text,
  p_proposed_total_amount   numeric(12, 2) DEFAULT 0,
  p_proposed_service_charge numeric(12, 2) DEFAULT 0,
  p_proposed_parts_cost     numeric(12, 2) DEFAULT 0,
  p_proposed_fixed_discount numeric(12, 2) DEFAULT 0,
  p_reason                  text           DEFAULT NULL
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
  v_state           record;
  v_total_amount    numeric(12, 2);
  v_service_charge  numeric(12, 2);
  v_parts_cost      numeric(12, 2);
  v_fixed_discount  numeric(12, 2);
  v_final_bill      numeric(12, 2);
  v_request_id      uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can request bill correction.' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Reason is required for bill correction requests.' USING ERRCODE = '22023';
  END IF;

  IF p_proposed_bill_type NOT IN ('simple', 'detailed') THEN
    RAISE EXCEPTION 'Proposed bill type must be simple or detailed.' USING ERRCODE = '22023';
  END IF;

  v_total_amount   := COALESCE(p_proposed_total_amount, 0)::numeric(12, 2);
  v_service_charge := COALESCE(p_proposed_service_charge, 0)::numeric(12, 2);
  v_parts_cost     := COALESCE(p_proposed_parts_cost, 0)::numeric(12, 2);
  v_fixed_discount := COALESCE(p_proposed_fixed_discount, 0)::numeric(12, 2);

  IF v_total_amount < 0 OR v_service_charge < 0 OR v_parts_cost < 0 OR v_fixed_discount < 0 THEN
    RAISE EXCEPTION 'Proposed bill amounts and discount cannot be negative.' USING ERRCODE = '22023';
  END IF;

  IF p_proposed_bill_type = 'simple' THEN
    v_service_charge := 0;
    v_parts_cost     := 0;
    v_fixed_discount := 0;
    v_final_bill     := v_total_amount;
  ELSE
    IF v_fixed_discount > (v_service_charge + v_parts_cost) THEN
      RAISE EXCEPTION 'Proposed fixed discount exceeds subtotal.' USING ERRCODE = '23514';
    END IF;
    v_total_amount := 0;
    v_final_bill   := (v_service_charge + v_parts_cost) - v_fixed_discount;
  END IF;

  -- Lock parent job row first
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  IF v_state.bill_id IS NULL THEN
    RAISE EXCEPTION 'Cannot request bill correction before a bill exists.' USING ERRCODE = 'P0002';
  END IF;

  IF v_state.job_status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cannot request bill correction on a Cancelled job.' USING ERRCODE = '23514';
  END IF;

  IF v_state.total_paid = 0 THEN
    RAISE EXCEPTION 'No valid payment recorded yet; edit the bill directly using rpc_upsert_job_bill.' USING ERRCODE = '23514';
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  INSERT INTO public.bill_correction_requests (
    organization_id,
    job_id,
    bill_id,
    requested_by_member_id,
    proposed_bill_type,
    proposed_total_amount,
    proposed_service_charge,
    proposed_parts_cost,
    proposed_fixed_discount,
    proposed_final_bill,
    reason,
    status
  )
  VALUES (
    p_organization_id,
    p_job_id,
    v_state.bill_id,
    v_actor_member_id,
    p_proposed_bill_type,
    v_total_amount,
    v_service_charge,
    v_parts_cost,
    v_fixed_discount,
    v_final_bill,
    pg_catalog.btrim(p_reason),
    'pending'
  )
  RETURNING id INTO v_request_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'bill_correction_request',
    v_request_id::text,
    'bill_correction_requested',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'job_id', p_job_id,
      'bill_id', v_state.bill_id,
      'proposed_bill_type', p_proposed_bill_type,
      'proposed_final_bill', v_final_bill
    )),
    pg_catalog.btrim(p_reason),
    NULL,
    NULL
  );

  RETURN v_request_id;
END;
$$;

-- 4b. Owner approves/rejects a Bill Correction Request OR performs direct Bill Correction
CREATE OR REPLACE FUNCTION public.rpc_apply_or_review_bill_correction(
  p_organization_id       uuid,
  p_job_id                uuid,
  p_correction_request_id uuid           DEFAULT NULL,
  p_approve               boolean        DEFAULT true,
  p_review_note           text           DEFAULT NULL,
  p_direct_bill_type      text           DEFAULT NULL,
  p_direct_total_amount   numeric(12, 2) DEFAULT 0,
  p_direct_service_charge numeric(12, 2) DEFAULT 0,
  p_direct_parts_cost     numeric(12, 2) DEFAULT 0,
  p_direct_fixed_discount numeric(12, 2) DEFAULT 0,
  p_direct_reason         text           DEFAULT NULL
)
RETURNS TABLE (
  bill_id            uuid,
  final_bill         numeric(12, 2),
  total_paid         numeric(12, 2),
  total_refunded     numeric(12, 2),
  net_paid           numeric(12, 2),
  due_amount         numeric(12, 2),
  refundable_amount  numeric(12, 2),
  job_payment_status text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid             uuid;
  v_owner_member_id uuid;
  v_state           record;
  v_bill            public.job_bills%ROWTYPE;
  v_req             public.bill_correction_requests%ROWTYPE;
  v_new_type        text;
  v_new_total       numeric(12, 2);
  v_new_service     numeric(12, 2);
  v_new_parts       numeric(12, 2);
  v_new_discount    numeric(12, 2);
  v_new_final       numeric(12, 2);
  v_reason          text;
  v_old_snapshot    jsonb;
  v_new_snapshot    jsonb;
  v_summary         record;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can approve, reject, or apply bill corrections.' USING ERRCODE = '42501';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);

  -- Uniform lock order: service_jobs -> job_bills -> bill_correction_requests
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  IF v_state.bill_id IS NULL THEN
    RAISE EXCEPTION 'Bill not found for this job.' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_bill
  FROM public.job_bills jb
  WHERE jb.organization_id = p_organization_id
    AND jb.id = v_state.bill_id
  FOR UPDATE;

  IF p_correction_request_id IS NOT NULL THEN
    SELECT * INTO v_req
    FROM public.bill_correction_requests bcr
    WHERE bcr.organization_id = p_organization_id
      AND bcr.job_id = p_job_id
      AND bcr.bill_id = v_bill.id
      AND bcr.id = p_correction_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Bill correction request not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_req.status <> 'pending' THEN
      RAISE EXCEPTION 'Bill correction request has already been %.', v_req.status USING ERRCODE = '42501';
    END IF;

    IF NOT p_approve THEN
      UPDATE public.bill_correction_requests
      SET status                = 'rejected',
          reviewed_by_member_id = v_owner_member_id,
          review_note           = NULLIF(pg_catalog.btrim(COALESCE(p_review_note, '')), ''),
          reviewed_at           = pg_catalog.now()
      WHERE id = v_req.id;

      PERFORM private.write_audit_log(
        p_organization_id,
        v_uid,
        v_owner_member_id,
        'owner',
        'bill_correction_request',
        v_req.id::text,
        'bill_correction_rejected',
        jsonb_build_object('status', 'pending'),
        jsonb_build_object('status', 'rejected', 'bill_id', v_bill.id),
        NULLIF(pg_catalog.btrim(COALESCE(p_review_note, '')), ''),
        NULL,
        NULL
      );

      SELECT s.bill_id, s.effective_final_bill, s.total_paid, s.total_refunded, s.net_paid, s.due_amount, s.refundable_amount, s.job_payment_status
      INTO v_summary FROM public.v_job_financial_summary s WHERE s.job_id = p_job_id;

      RETURN QUERY SELECT
        v_summary.bill_id, v_summary.effective_final_bill, v_summary.total_paid,
        v_summary.total_refunded, v_summary.net_paid, v_summary.due_amount,
        v_summary.refundable_amount, v_summary.job_payment_status;
      RETURN;
    END IF;

    v_new_type     := v_req.proposed_bill_type;
    v_new_total    := v_req.proposed_total_amount;
    v_new_service  := v_req.proposed_service_charge;
    v_new_parts    := v_req.proposed_parts_cost;
    v_new_discount := v_req.proposed_fixed_discount;
    v_new_final    := v_req.proposed_final_bill;
    v_reason       := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_review_note, '')), ''), v_req.reason);

    UPDATE public.bill_correction_requests
    SET status                = 'approved',
        reviewed_by_member_id = v_owner_member_id,
        review_note           = NULLIF(pg_catalog.btrim(COALESCE(p_review_note, '')), ''),
        reviewed_at           = pg_catalog.now()
    WHERE id = v_req.id;
  ELSE
    -- Direct Owner Bill Correction
    IF v_state.job_status = 'Cancelled' THEN
      RAISE EXCEPTION 'Cannot correct a bill on a Cancelled job.' USING ERRCODE = '23514';
    END IF;

    IF p_direct_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_direct_reason)) = 0 THEN
      RAISE EXCEPTION 'Correction reason is mandatory.' USING ERRCODE = '22023';
    END IF;

    IF p_direct_bill_type NOT IN ('simple', 'detailed') THEN
      RAISE EXCEPTION 'Bill type must be simple or detailed.' USING ERRCODE = '22023';
    END IF;

    v_new_type     := p_direct_bill_type;
    v_new_total    := COALESCE(p_direct_total_amount, 0)::numeric(12, 2);
    v_new_service  := COALESCE(p_direct_service_charge, 0)::numeric(12, 2);
    v_new_parts    := COALESCE(p_direct_parts_cost, 0)::numeric(12, 2);
    v_new_discount := COALESCE(p_direct_fixed_discount, 0)::numeric(12, 2);

    IF v_new_total < 0 OR v_new_service < 0 OR v_new_parts < 0 OR v_new_discount < 0 THEN
      RAISE EXCEPTION 'Bill amounts and discount cannot be negative.' USING ERRCODE = '22023';
    END IF;

    IF v_new_type = 'simple' THEN
      v_new_service  := 0;
      v_new_parts    := 0;
      v_new_discount := 0;
      v_new_final    := v_new_total;
    ELSE
      IF v_new_discount > (v_new_service + v_new_parts) THEN
        RAISE EXCEPTION 'Fixed discount cannot exceed subtotal.' USING ERRCODE = '23514';
      END IF;
      v_new_total := 0;
      v_new_final := (v_new_service + v_new_parts) - v_new_discount;
    END IF;

    v_reason := pg_catalog.btrim(p_direct_reason);
  END IF;

  v_old_snapshot := private.sanitize_audit_jsonb(jsonb_build_object(
    'bill_type', v_bill.bill_type,
    'total_amount', v_bill.total_amount,
    'service_charge', v_bill.service_charge,
    'parts_cost', v_bill.parts_cost,
    'fixed_discount', v_bill.fixed_discount,
    'final_bill', v_bill.final_bill
  ));

  v_new_snapshot := private.sanitize_audit_jsonb(jsonb_build_object(
    'bill_type', v_new_type,
    'total_amount', v_new_total,
    'service_charge', v_new_service,
    'parts_cost', v_new_parts,
    'fixed_discount', v_new_discount,
    'final_bill', v_new_final
  ));

  UPDATE public.job_bills
  SET bill_type            = v_new_type,
      total_amount         = v_new_total,
      service_charge       = v_new_service,
      parts_cost           = v_new_parts,
      fixed_discount       = v_new_discount,
      final_bill           = v_new_final,
      updated_by_member_id = v_owner_member_id
  WHERE id = v_bill.id
    AND organization_id = p_organization_id;

  INSERT INTO public.bill_correction_history (
    organization_id,
    job_id,
    bill_id,
    correction_request_id,
    old_bill_snapshot,
    new_bill_snapshot,
    reason,
    corrected_by_member_id
  )
  VALUES (
    p_organization_id,
    p_job_id,
    v_bill.id,
    p_correction_request_id,
    v_old_snapshot,
    v_new_snapshot,
    v_reason,
    v_owner_member_id
  );

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'job_bill',
    v_bill.id::text,
    'bill_correction_approved',
    v_old_snapshot,
    v_new_snapshot,
    v_reason,
    NULL,
    jsonb_build_object(
      'job_id', p_job_id,
      'correction_request_id', p_correction_request_id,
      'direct_owner_correction', (p_correction_request_id IS NULL)
    )
  );

  SELECT s.bill_id, s.effective_final_bill, s.total_paid, s.total_refunded, s.net_paid, s.due_amount, s.refundable_amount, s.job_payment_status
  INTO v_summary FROM public.v_job_financial_summary s WHERE s.job_id = p_job_id;

  RETURN QUERY SELECT
    v_summary.bill_id,
    v_summary.effective_final_bill,
    v_summary.total_paid,
    v_summary.total_refunded,
    v_summary.net_paid,
    v_summary.due_amount,
    v_summary.refundable_amount,
    v_summary.job_payment_status;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Refund Workflow RPCs (Reservation-Safe & Owner Approval Mandatory)
-- ----------------------------------------------------------------------------

-- 5a. Request a Refund (Manager or Owner; reserves against refundable_amount)
CREATE OR REPLACE FUNCTION public.rpc_request_refund(
  p_organization_id       uuid,
  p_job_id                uuid,
  p_refund_trigger        text,
  p_amount                numeric(12, 2),
  p_refund_method         text,
  p_refund_date           date,
  p_reason                text,
  p_payment_id            uuid DEFAULT NULL,
  p_transaction_reference text DEFAULT NULL,
  p_idempotency_key       text DEFAULT NULL
)
RETURNS TABLE (
  refund_id             uuid,
  status                text,
  refundable_amount     numeric(12, 2),
  pending_refund_amount numeric(12, 2),
  available_to_refund   numeric(12, 2),
  is_duplicate_retry    boolean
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
  v_state             record;
  v_clean_idem        text;
  v_clean_ref         text;
  v_clean_reason      text;
  v_existing_refund   public.refunds%ROWTYPE;
  v_available_refund  numeric(12, 2);
  v_pay               public.payments%ROWTYPE;
  v_pay_reserved      numeric(12, 2);
  v_refund_id         uuid;
  v_new_pending       numeric(12, 2);
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner or Manager can initiate refund requests.' USING ERRCODE = '42501';
  END IF;

  IF p_refund_trigger NOT IN ('job_cancelled', 'no_charge', 'bill_correction_excess') THEN
    RAISE EXCEPTION 'Invalid refund trigger.' USING ERRCODE = '22023';
  END IF;

  IF p_refund_method NOT IN ('Cash', 'bKash', 'Nagad', 'Rocket', 'Bank Transfer') THEN
    RAISE EXCEPTION 'Invalid refund method.' USING ERRCODE = '22023';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Refund amount must be greater than zero.' USING ERRCODE = '22023';
  END IF;

  IF p_refund_date IS NULL OR p_refund_date > private.bdt_today() THEN
    RAISE EXCEPTION 'Future refund dates are not allowed (Bangladesh date: %).', private.bdt_today() USING ERRCODE = '23514';
  END IF;

  v_clean_reason := pg_catalog.btrim(COALESCE(p_reason, ''));
  IF pg_catalog.length(v_clean_reason) = 0 THEN
    RAISE EXCEPTION 'Refund reason is mandatory.' USING ERRCODE = '22023';
  END IF;

  v_clean_idem := NULLIF(pg_catalog.btrim(COALESCE(p_idempotency_key, '')), '');
  v_clean_ref  := NULLIF(pg_catalog.btrim(COALESCE(p_transaction_reference, '')), '');

  -- Lock parent job row first
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  -- Idempotency check under job lock
  IF v_clean_idem IS NOT NULL THEN
    SELECT * INTO v_existing_refund
    FROM public.refunds r
    WHERE r.organization_id = p_organization_id
      AND r.idempotency_key = v_clean_idem;

    IF FOUND THEN
      IF v_existing_refund.job_id <> p_job_id THEN
        RAISE EXCEPTION 'Idempotency key has already been used for another job.' USING ERRCODE = '23505';
      END IF;

      IF v_existing_refund.payment_id IS DISTINCT FROM p_payment_id
         OR v_existing_refund.refund_trigger IS DISTINCT FROM p_refund_trigger
         OR v_existing_refund.amount IS DISTINCT FROM p_amount::numeric(12, 2)
         OR v_existing_refund.refund_method IS DISTINCT FROM p_refund_method
         OR v_existing_refund.refund_date IS DISTINCT FROM p_refund_date
         OR v_existing_refund.reason IS DISTINCT FROM v_clean_reason
         OR (
           v_existing_refund.status = 'pending_approval'
           AND v_existing_refund.transaction_reference IS DISTINCT FROM v_clean_ref
         )
         OR (
           v_clean_ref IS NOT NULL
           AND v_existing_refund.transaction_reference IS DISTINCT FROM v_clean_ref
         ) THEN
        RAISE EXCEPTION 'Idempotency key "%" was already used with a different refund payload.', v_clean_idem USING ERRCODE = '23505';
      END IF;

      RETURN QUERY SELECT
        v_existing_refund.id,
        v_existing_refund.status,
        v_state.refundable_amount,
        v_state.pending_refund_amount,
        GREATEST(v_state.refundable_amount - v_state.pending_refund_amount, 0)::numeric(12, 2),
        true;
      RETURN;
    END IF;
  END IF;

  -- Verify trigger matches actual job & bill state
  IF p_refund_trigger = 'job_cancelled' AND v_state.job_status <> 'Cancelled' THEN
    RAISE EXCEPTION 'Trigger job_cancelled requires the job to be Cancelled.' USING ERRCODE = '23514';
  ELSIF p_refund_trigger = 'no_charge' AND (
    v_state.job_status = 'Cancelled' OR v_state.bill_id IS NULL OR v_state.effective_final_bill <> 0
  ) THEN
    RAISE EXCEPTION 'Trigger no_charge requires an active No Charge (0) bill.' USING ERRCODE = '23514';
  ELSIF p_refund_trigger = 'bill_correction_excess' AND (
    v_state.job_status = 'Cancelled' OR v_state.bill_id IS NULL OR v_state.effective_final_bill <= 0 OR v_state.net_paid <= v_state.effective_final_bill
  ) THEN
    RAISE EXCEPTION 'Trigger bill_correction_excess requires Net Paid to exceed Final Bill.' USING ERRCODE = '23514';
  END IF;

  -- Reservation check: pending requests cannot double-reserve the same refundable balance
  v_available_refund := GREATEST(v_state.refundable_amount - v_state.pending_refund_amount, 0)::numeric(12, 2);
  IF p_amount > v_available_refund THEN
    RAISE EXCEPTION 'Requested refund (%) exceeds available refundable balance (%). Total refundable: %, already pending: %.',
      p_amount, v_available_refund, v_state.refundable_amount, v_state.pending_refund_amount
      USING ERRCODE = '23514';
  END IF;

  -- Per-payment cap check if linked to a specific payment
  IF p_payment_id IS NOT NULL THEN
    SELECT * INTO v_pay
    FROM public.payments p
    WHERE p.organization_id = p_organization_id
      AND p.job_id = p_job_id
      AND p.id = p_payment_id
    FOR UPDATE;

    IF NOT FOUND OR v_pay.status <> 'valid' THEN
      RAISE EXCEPTION 'Referenced payment not found or not valid for this job.' USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(r.amount), 0)::numeric(12, 2)
    INTO v_pay_reserved
    FROM public.refunds r
    WHERE r.organization_id = p_organization_id
      AND r.job_id = p_job_id
      AND r.payment_id = p_payment_id
      AND r.status IN ('approved', 'pending_approval');

    IF (v_pay_reserved + p_amount) > v_pay.amount THEN
      RAISE EXCEPTION 'Total refunds against payment % (% + %) cannot exceed payment amount (%).',
        p_payment_id, v_pay_reserved, p_amount, v_pay.amount
        USING ERRCODE = '23514';
    END IF;
  END IF;

  v_actor_member_id := private.get_org_member_id(p_organization_id);
  v_actor_role := private.get_org_role(p_organization_id);

  INSERT INTO public.refunds (
    organization_id,
    job_id,
    bill_id,
    payment_id,
    refund_trigger,
    amount,
    refund_method,
    refund_date,
    transaction_reference,
    reason,
    idempotency_key,
    status,
    requested_by_member_id
  )
  VALUES (
    p_organization_id,
    p_job_id,
    v_state.bill_id,
    p_payment_id,
    p_refund_trigger,
    p_amount,
    p_refund_method,
    p_refund_date,
    v_clean_ref,
    v_clean_reason,
    v_clean_idem,
    'pending_approval',
    v_actor_member_id
  )
  RETURNING id INTO v_refund_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_actor_member_id,
    v_actor_role,
    'refund',
    v_refund_id::text,
    'refund_requested',
    NULL,
    private.sanitize_audit_jsonb(jsonb_build_object(
      'job_id', p_job_id,
      'payment_id', p_payment_id,
      'refund_trigger', p_refund_trigger,
      'amount', p_amount,
      'refund_method', p_refund_method,
      'refund_date', p_refund_date,
      'status', 'pending_approval'
    )),
    v_clean_reason,
    NULL,
    NULL
  );

  v_new_pending := (v_state.pending_refund_amount + p_amount)::numeric(12, 2);

  RETURN QUERY SELECT
    v_refund_id,
    'pending_approval'::text,
    v_state.refundable_amount,
    v_new_pending,
    GREATEST(v_state.refundable_amount - v_new_pending, 0)::numeric(12, 2),
    false;
END;
$$;

-- 5b. Owner Approves or Rejects a Refund Request
CREATE OR REPLACE FUNCTION public.rpc_review_refund(
  p_organization_id       uuid,
  p_job_id                uuid,
  p_refund_id             uuid,
  p_approve               boolean,
  p_approval_note         text DEFAULT NULL,
  p_transaction_reference text DEFAULT NULL
)
RETURNS TABLE (
  refund_id             uuid,
  refund_status         text,
  total_paid            numeric(12, 2),
  total_refunded        numeric(12, 2),
  net_paid              numeric(12, 2),
  due_amount            numeric(12, 2),
  refundable_amount     numeric(12, 2),
  pending_refund_amount numeric(12, 2),
  job_payment_status    text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid               uuid;
  v_owner_member_id   uuid;
  v_state             record;
  v_refund_payment_id uuid;
  v_refund            public.refunds%ROWTYPE;
  v_pay               public.payments%ROWTYPE;
  v_pay_found         boolean := false;
  v_other_pending     numeric(12, 2);
  v_pay_approved      numeric(12, 2);
  v_pay_other_pending numeric(12, 2);
  v_clean_note        text;
  v_clean_ref         text;
  v_summary           record;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can approve or reject refunds.' USING ERRCODE = '42501';
  END IF;

  v_owner_member_id := private.get_org_member_id(p_organization_id);
  v_clean_note := NULLIF(pg_catalog.btrim(COALESCE(p_approval_note, '')), '');
  v_clean_ref  := NULLIF(pg_catalog.btrim(COALESCE(p_transaction_reference, '')), '');

  -- Uniform lock order: service_jobs -> payments (when required) -> refunds
  SELECT * INTO v_state
  FROM private.lock_job_financial_state(p_organization_id, p_job_id);

  -- Read payment_id without locking refunds first so payments can be locked before refunds
  SELECT r.payment_id
  INTO v_refund_payment_id
  FROM public.refunds r
  WHERE r.organization_id = p_organization_id
    AND r.job_id = p_job_id
    AND r.id = p_refund_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund record not found for this job.' USING ERRCODE = 'P0002';
  END IF;

  IF p_approve AND v_refund_payment_id IS NOT NULL THEN
    SELECT * INTO v_pay
    FROM public.payments p
    WHERE p.organization_id = p_organization_id
      AND p.job_id = p_job_id
      AND p.id = v_refund_payment_id
    FOR UPDATE;
    v_pay_found := FOUND;
  END IF;

  SELECT * INTO v_refund
  FROM public.refunds r
  WHERE r.organization_id = p_organization_id
    AND r.job_id = p_job_id
    AND r.id = p_refund_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund record not found for this job.' USING ERRCODE = 'P0002';
  END IF;

  IF v_refund.status <> 'pending_approval' THEN
    RAISE EXCEPTION 'Refund has already been finalized (status: %).', v_refund.status USING ERRCODE = '42501';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.refunds
    SET status                = 'rejected',
        approved_by_member_id = v_owner_member_id,
        approval_note         = v_clean_note,
        rejected_at           = pg_catalog.now()
    WHERE id = v_refund.id;

    PERFORM private.write_audit_log(
      p_organization_id,
      v_uid,
      v_owner_member_id,
      'owner',
      'refund',
      v_refund.id::text,
      'refund_rejected',
      jsonb_build_object('status', 'pending_approval', 'amount', v_refund.amount),
      jsonb_build_object('status', 'rejected', 'job_id', p_job_id),
      COALESCE(v_clean_note, v_refund.reason),
      NULL,
      NULL
    );

    SELECT s.total_paid, s.total_refunded, s.net_paid, s.due_amount, s.refundable_amount, s.pending_refund_amount, s.job_payment_status
    INTO v_summary FROM public.v_job_financial_summary s WHERE s.job_id = p_job_id;

    RETURN QUERY SELECT
      v_refund.id, 'rejected'::text,
      v_summary.total_paid, v_summary.total_refunded, v_summary.net_paid,
      v_summary.due_amount, v_summary.refundable_amount, v_summary.pending_refund_amount,
      v_summary.job_payment_status;
    RETURN;
  END IF;

  -- Re-verify under job lock that approved refund does not exceed current refundable_amount
  IF v_refund.amount > v_state.refundable_amount THEN
    RAISE EXCEPTION 'Cannot approve refund (%): current refundable amount for job is only (%).',
      v_refund.amount, v_state.refundable_amount
      USING ERRCODE = '23514';
  END IF;

  -- Ensure this approval plus any remaining pending refunds on the job do not exceed current refundable balance
  SELECT COALESCE(SUM(r.amount), 0)::numeric(12, 2)
  INTO v_other_pending
  FROM public.refunds r
  WHERE r.organization_id = p_organization_id
    AND r.job_id = p_job_id
    AND r.status = 'pending_approval'
    AND r.id <> v_refund.id;

  IF (v_refund.amount + v_other_pending) > v_state.refundable_amount THEN
    RAISE EXCEPTION 'Cannot approve refund (%): approved amount plus remaining pending refunds (%) exceeds current refundable balance (%). Reject stale pending refund requests first.',
      v_refund.amount, v_other_pending, v_state.refundable_amount
      USING ERRCODE = '23514';
  END IF;

  -- Re-verify per-payment cap if linked to a specific payment (row already locked prior to refunds)
  IF v_refund.payment_id IS NOT NULL THEN
    IF NOT v_pay_found OR v_pay.id <> v_refund.payment_id OR v_pay.status <> 'valid' THEN
      RAISE EXCEPTION 'Linked payment % is no longer valid.', v_refund.payment_id USING ERRCODE = '23514';
    END IF;

    SELECT
      COALESCE(SUM(r.amount) FILTER (WHERE r.status = 'approved'), 0)::numeric(12, 2),
      COALESCE(SUM(r.amount) FILTER (WHERE r.status = 'pending_approval' AND r.id <> v_refund.id), 0)::numeric(12, 2)
    INTO v_pay_approved, v_pay_other_pending
    FROM public.refunds r
    WHERE r.organization_id = p_organization_id
      AND r.job_id = p_job_id
      AND r.payment_id = v_refund.payment_id
      AND r.status IN ('approved', 'pending_approval');

    IF (v_pay_approved + v_refund.amount) > v_pay.amount THEN
      RAISE EXCEPTION 'Cannot approve refund: approved refunds against payment % would exceed payment amount.',
        v_refund.payment_id
        USING ERRCODE = '23514';
    END IF;

    IF (v_pay_approved + v_pay_other_pending + v_refund.amount) > v_pay.amount THEN
      RAISE EXCEPTION 'Cannot approve refund: approved plus remaining pending refunds against payment % would exceed payment amount (%).',
        v_refund.payment_id, v_pay.amount
        USING ERRCODE = '23514';
    END IF;
  END IF;

  UPDATE public.refunds
  SET status                = 'approved',
      approved_by_member_id = v_owner_member_id,
      approval_note         = v_clean_note,
      transaction_reference = COALESCE(v_clean_ref, transaction_reference),
      approved_at           = pg_catalog.now()
  WHERE id = v_refund.id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_owner_member_id,
    'owner',
    'refund',
    v_refund.id::text,
    'refund_approved',
    jsonb_build_object('status', 'pending_approval'),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'status', 'approved',
      'job_id', p_job_id,
      'payment_id', v_refund.payment_id,
      'amount', v_refund.amount,
      'refund_method', v_refund.refund_method,
      'refund_date', v_refund.refund_date
    )),
    COALESCE(v_clean_note, v_refund.reason),
    NULL,
    NULL
  );

  SELECT s.total_paid, s.total_refunded, s.net_paid, s.due_amount, s.refundable_amount, s.pending_refund_amount, s.job_payment_status
  INTO v_summary FROM public.v_job_financial_summary s WHERE s.job_id = p_job_id;

  RETURN QUERY SELECT
    v_refund.id,
    'approved'::text,
    v_summary.total_paid,
    v_summary.total_refunded,
    v_summary.net_paid,
    v_summary.due_amount,
    v_summary.refundable_amount,
    v_summary.pending_refund_amount,
    v_summary.job_payment_status;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Function Execution Permissions (Least Privilege)
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.rpc_upsert_job_bill(uuid, uuid, text, numeric, numeric, numeric, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_record_payment(uuid, uuid, numeric, text, date, uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_request_payment_correction(uuid, uuid, uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_review_payment_correction(uuid, uuid, uuid, boolean, text, boolean, numeric, text, date, uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_void_or_reverse_payment(uuid, uuid, uuid, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_request_bill_correction(uuid, uuid, text, numeric, numeric, numeric, numeric, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_apply_or_review_bill_correction(uuid, uuid, uuid, boolean, text, text, numeric, numeric, numeric, numeric, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_request_refund(uuid, uuid, text, numeric, text, date, text, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_review_refund(uuid, uuid, uuid, boolean, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.rpc_upsert_job_bill(uuid, uuid, text, numeric, numeric, numeric, numeric) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_record_payment(uuid, uuid, numeric, text, date, uuid, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_request_payment_correction(uuid, uuid, uuid, text, jsonb) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_review_payment_correction(uuid, uuid, uuid, boolean, text, boolean, numeric, text, date, uuid, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_void_or_reverse_payment(uuid, uuid, uuid, text, uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_request_bill_correction(uuid, uuid, text, numeric, numeric, numeric, numeric, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_apply_or_review_bill_correction(uuid, uuid, uuid, boolean, text, text, numeric, numeric, numeric, numeric, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_request_refund(uuid, uuid, text, numeric, text, date, text, uuid, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.rpc_review_refund(uuid, uuid, uuid, boolean, text, text) FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.rpc_upsert_job_bill(uuid, uuid, text, numeric, numeric, numeric, numeric) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_record_payment(uuid, uuid, numeric, text, date, uuid, text, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_request_payment_correction(uuid, uuid, uuid, text, jsonb) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_review_payment_correction(uuid, uuid, uuid, boolean, text, boolean, numeric, text, date, uuid, text, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_void_or_reverse_payment(uuid, uuid, uuid, text, uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_request_bill_correction(uuid, uuid, text, numeric, numeric, numeric, numeric, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_apply_or_review_bill_correction(uuid, uuid, uuid, boolean, text, text, numeric, numeric, numeric, numeric, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_request_refund(uuid, uuid, text, numeric, text, date, text, uuid, text, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.rpc_review_refund(uuid, uuid, uuid, boolean, text, text) TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    -- These RPCs strictly enforce auth.uid() and shop membership; service_role is not required
    REVOKE ALL ON FUNCTION public.rpc_upsert_job_bill(uuid, uuid, text, numeric, numeric, numeric, numeric) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_record_payment(uuid, uuid, numeric, text, date, uuid, text, text, text) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_request_payment_correction(uuid, uuid, uuid, text, jsonb) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_review_payment_correction(uuid, uuid, uuid, boolean, text, boolean, numeric, text, date, uuid, text, text, text) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_void_or_reverse_payment(uuid, uuid, uuid, text, uuid) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_request_bill_correction(uuid, uuid, text, numeric, numeric, numeric, numeric, text) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_apply_or_review_bill_correction(uuid, uuid, uuid, boolean, text, text, numeric, numeric, numeric, numeric, text) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_request_refund(uuid, uuid, text, numeric, text, date, text, uuid, text, text) FROM service_role;
    REVOKE ALL ON FUNCTION public.rpc_review_refund(uuid, uuid, uuid, boolean, text, text) FROM service_role;
  END IF;
END
$$;

COMMIT;
