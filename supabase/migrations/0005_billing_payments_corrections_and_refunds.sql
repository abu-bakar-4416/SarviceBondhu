-- ============================================================================
-- ServiceBondhu — Phase 5: Billing, Payments, Corrections, Refunds & Summary
-- File: 0005_billing_payments_corrections_and_refunds.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
--   - 0004_service_jobs_technicians_and_history.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 5 ONLY):
--   1. public.job_bills (Simple & Detailed Bill, max 1 per job)
--   2. public.bill_correction_requests (Manager request -> Owner approve/reject)
--   3. public.bill_correction_history (Immutable Old/New bill snapshots)
--   4. public.payments (Advance/Partial/Full, Collected vs Recorded By, Idempotency, Void/Reverse)
--   5. public.payment_correction_requests (Manager request -> Owner approve/reject -> Void & Re-record)
--   6. public.refunds (Owner-approved Refund ledger for Cancelled, No Charge & Excess)
--   7. public.v_job_financial_summary (security_invoker view, Cartesian-safe aggregation)
--   8. private.lock_job_financial_state() (FOR UPDATE parent-row lock helper for Phase 10 RPCs)
--   + Composite FKs, BDT Date & Immutability Triggers, Indexes, Default-Deny RLS
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. public.job_bills (1:0..1 with service_jobs)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_bills (
  id                   uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id      uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id               uuid NOT NULL,
  bill_type            text NOT NULL,
  total_amount         numeric(12, 2) NOT NULL DEFAULT 0,
  service_charge       numeric(12, 2) NOT NULL DEFAULT 0,
  parts_cost           numeric(12, 2) NOT NULL DEFAULT 0,
  fixed_discount       numeric(12, 2) NOT NULL DEFAULT 0,
  final_bill           numeric(12, 2) NOT NULL,
  created_by_member_id uuid NOT NULL,
  updated_by_member_id uuid NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at           timestamptz NOT NULL DEFAULT pg_catalog.now(),

  -- Strictly one bill per service job
  CONSTRAINT job_bills_job_id_key UNIQUE (job_id),
  -- Required for Composite FKs from bill_correction_requests, payments, and refunds
  CONSTRAINT job_bills_org_job_id_key UNIQUE (organization_id, job_id, id),

  CONSTRAINT job_bills_org_job_fk
    FOREIGN KEY (organization_id, job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_bills_created_by_member_fk
    FOREIGN KEY (organization_id, created_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_bills_updated_by_member_fk
    FOREIGN KEY (organization_id, updated_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT job_bills_type_chk CHECK (bill_type IN ('simple', 'detailed')),
  CONSTRAINT job_bills_non_negative_chk CHECK (
    total_amount >= 0
    AND service_charge >= 0
    AND parts_cost >= 0
    AND fixed_discount >= 0
    AND final_bill >= 0
  ),
  CONSTRAINT job_bills_discount_limit_chk CHECK (
    bill_type <> 'detailed' OR fixed_discount <= (service_charge + parts_cost)
  ),
  CONSTRAINT job_bills_simple_formula_chk CHECK (
    bill_type <> 'simple' OR final_bill = total_amount
  ),
  CONSTRAINT job_bills_detailed_formula_chk CHECK (
    bill_type <> 'detailed' OR final_bill = (service_charge + parts_cost) - fixed_discount
  )
);

COMMENT ON TABLE public.job_bills IS
  'Single bill per service job supporting Simple Bill and Detailed Bill (Service Charge + Parts Cost - Fixed Discount). Locked against direct edits after payment.';

CREATE INDEX IF NOT EXISTS idx_job_bills_org_created
  ON public.job_bills (organization_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_job_bills_created_by
  ON public.job_bills (organization_id, created_by_member_id);

CREATE INDEX IF NOT EXISTS idx_job_bills_updated_by
  ON public.job_bills (organization_id, updated_by_member_id);

DROP TRIGGER IF EXISTS trg_job_bills_set_updated_at ON public.job_bills;
CREATE TRIGGER trg_job_bills_set_updated_at
  BEFORE UPDATE ON public.job_bills
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_job_bills_prevent_hard_delete ON public.job_bills;
CREATE TRIGGER trg_job_bills_prevent_hard_delete
  BEFORE DELETE ON public.job_bills
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 2. public.bill_correction_requests (Manager Request -> Owner Approval)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.bill_correction_requests (
  id                      uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id         uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id                  uuid NOT NULL,
  bill_id                 uuid NOT NULL,
  requested_by_member_id  uuid NOT NULL,
  proposed_bill_type      text NOT NULL,
  proposed_total_amount   numeric(12, 2) NOT NULL DEFAULT 0,
  proposed_service_charge numeric(12, 2) NOT NULL DEFAULT 0,
  proposed_parts_cost     numeric(12, 2) NOT NULL DEFAULT 0,
  proposed_fixed_discount numeric(12, 2) NOT NULL DEFAULT 0,
  proposed_final_bill     numeric(12, 2) NOT NULL,
  reason                  text NOT NULL,
  status                  text NOT NULL DEFAULT 'pending',
  reviewed_by_member_id   uuid,
  review_note             text,
  reviewed_at             timestamptz,
  created_at              timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at              timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT bill_corr_req_org_job_bill_fk
    FOREIGN KEY (organization_id, job_id, bill_id)
    REFERENCES public.job_bills(organization_id, job_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT bill_corr_req_requested_by_fk
    FOREIGN KEY (organization_id, requested_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT bill_corr_req_reviewed_by_fk
    FOREIGN KEY (organization_id, reviewed_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT bill_corr_req_status_chk CHECK (status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT bill_corr_req_reason_chk CHECK (length(trim(reason)) > 0),
  CONSTRAINT bill_corr_req_type_chk CHECK (proposed_bill_type IN ('simple', 'detailed')),
  CONSTRAINT bill_corr_req_non_negative_chk CHECK (
    proposed_total_amount >= 0
    AND proposed_service_charge >= 0
    AND proposed_parts_cost >= 0
    AND proposed_fixed_discount >= 0
    AND proposed_final_bill >= 0
  ),
  CONSTRAINT bill_corr_req_detailed_chk CHECK (
    proposed_bill_type <> 'detailed'
    OR (
      proposed_fixed_discount <= (proposed_service_charge + proposed_parts_cost)
      AND proposed_final_bill = (proposed_service_charge + proposed_parts_cost) - proposed_fixed_discount
    )
  ),
  CONSTRAINT bill_corr_req_simple_chk CHECK (
    proposed_bill_type <> 'simple' OR proposed_final_bill = proposed_total_amount
  ),
  CONSTRAINT bill_corr_req_reviewed_meta_chk CHECK (
    status = 'pending' OR (reviewed_by_member_id IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);

COMMENT ON TABLE public.bill_correction_requests IS
  'Manager-submitted bill amendment requests awaiting Owner approval/rejection after payment has been recorded.';

-- At most one pending correction request per bill
CREATE UNIQUE INDEX IF NOT EXISTS uidx_bill_correction_requests_pending
  ON public.bill_correction_requests (bill_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_bill_corr_req_org_pending
  ON public.bill_correction_requests (organization_id, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_bill_corr_req_org_job
  ON public.bill_correction_requests (organization_id, job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bill_corr_req_requested_by
  ON public.bill_correction_requests (organization_id, requested_by_member_id);

CREATE INDEX IF NOT EXISTS idx_bill_corr_req_reviewed_by
  ON public.bill_correction_requests (organization_id, reviewed_by_member_id)
  WHERE reviewed_by_member_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_bill_corr_req_set_updated_at ON public.bill_correction_requests;
CREATE TRIGGER trg_bill_corr_req_set_updated_at
  BEFORE UPDATE ON public.bill_correction_requests
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_bill_corr_req_prevent_hard_delete ON public.bill_correction_requests;
CREATE TRIGGER trg_bill_corr_req_prevent_hard_delete
  BEFORE DELETE ON public.bill_correction_requests
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 3. public.bill_correction_history (Immutable Bill Amendment Snapshots)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.bill_correction_history (
  id                     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id                 uuid NOT NULL,
  bill_id                uuid NOT NULL,
  correction_request_id  uuid REFERENCES public.bill_correction_requests(id) ON DELETE RESTRICT,
  old_bill_snapshot      jsonb NOT NULL,
  new_bill_snapshot      jsonb NOT NULL,
  reason                 text NOT NULL,
  corrected_by_member_id uuid NOT NULL,
  created_at             timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT bill_corr_hist_org_job_bill_fk
    FOREIGN KEY (organization_id, job_id, bill_id)
    REFERENCES public.job_bills(organization_id, job_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT bill_corr_hist_corrected_by_fk
    FOREIGN KEY (organization_id, corrected_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT bill_corr_hist_reason_chk CHECK (length(trim(reason)) > 0)
);

COMMENT ON TABLE public.bill_correction_history IS
  'Immutable append-only history capturing Old/New bill snapshots for both Owner direct corrections and approved Manager requests.';

CREATE INDEX IF NOT EXISTS idx_bill_corr_hist_bill_created
  ON public.bill_correction_history (bill_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_bill_corr_hist_org_job
  ON public.bill_correction_history (organization_id, job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bill_corr_hist_request
  ON public.bill_correction_history (correction_request_id)
  WHERE correction_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bill_corr_hist_corrected_by
  ON public.bill_correction_history (organization_id, corrected_by_member_id);

DROP TRIGGER IF EXISTS trg_bill_corr_hist_immutable ON public.bill_correction_history;
CREATE TRIGGER trg_bill_corr_hist_immutable
  BEFORE UPDATE OR DELETE ON public.bill_correction_history
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_append_only_mutation();

-- ----------------------------------------------------------------------------
-- 4. public.payments (Advance, Partial & Full Payment Ledger)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.payments (
  id                     uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id                 uuid NOT NULL,
  bill_id                uuid,
  amount                 numeric(12, 2) NOT NULL,
  payment_method         text NOT NULL,
  transaction_id         text,
  reference_note         text,
  payment_date           date NOT NULL,
  entry_at               timestamptz NOT NULL DEFAULT pg_catalog.now(),
  collected_by_member_id uuid NOT NULL,
  recorded_by_member_id  uuid NOT NULL,
  idempotency_key        text,
  status                 text NOT NULL DEFAULT 'valid',
  voided_by_member_id    uuid,
  voided_at              timestamptz,
  void_reason            text,

  -- Composite key referenced by payment_correction_requests and refunds
  CONSTRAINT payments_org_job_id_key UNIQUE (organization_id, job_id, id),

  -- Composite FKs guarantee cross-job & cross-tenant integrity
  CONSTRAINT payments_org_job_fk
    FOREIGN KEY (organization_id, job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT payments_org_job_bill_fk
    FOREIGN KEY (organization_id, job_id, bill_id)
    REFERENCES public.job_bills(organization_id, job_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT payments_collected_by_fk
    FOREIGN KEY (organization_id, collected_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT payments_recorded_by_fk
    FOREIGN KEY (organization_id, recorded_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT payments_voided_by_fk
    FOREIGN KEY (organization_id, voided_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT payments_amount_chk CHECK (amount > 0),
  CONSTRAINT payments_method_chk CHECK (
    payment_method IN ('Cash', 'bKash', 'Nagad', 'Rocket', 'Bank Transfer')
  ),
  CONSTRAINT payments_digital_ref_chk CHECK (
    payment_method = 'Cash'
    OR length(trim(coalesce(transaction_id, ''))) > 0
    OR length(trim(coalesce(reference_note, ''))) > 0
  ),
  CONSTRAINT payments_idempotency_chk CHECK (
    idempotency_key IS NULL OR length(trim(idempotency_key)) > 0
  ),
  CONSTRAINT payments_status_chk CHECK (status IN ('valid', 'voided')),
  CONSTRAINT payments_voided_meta_chk CHECK (
    status <> 'voided'
    OR (
      voided_by_member_id IS NOT NULL
      AND voided_at IS NOT NULL
      AND length(trim(coalesce(void_reason, ''))) > 0
    )
  )
);

COMMENT ON TABLE public.payments IS
  'Immutable-amount payment ledger supporting Advance (nullable bill_id), Partial, Full, and Backdated payments. Never deleted; only voided by Owner with reason.';

CREATE UNIQUE INDEX IF NOT EXISTS uidx_payments_org_idempotency
  ON public.payments (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_valid_job_date
  ON public.payments (job_id, payment_date)
  WHERE status = 'valid';

CREATE INDEX IF NOT EXISTS idx_payments_org_entry_at
  ON public.payments (organization_id, entry_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_payments_org_payment_date
  ON public.payments (organization_id, payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_payments_org_bill
  ON public.payments (organization_id, bill_id)
  WHERE bill_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_collected_by
  ON public.payments (organization_id, collected_by_member_id);

CREATE INDEX IF NOT EXISTS idx_payments_recorded_by
  ON public.payments (organization_id, recorded_by_member_id);

CREATE INDEX IF NOT EXISTS idx_payments_voided_by
  ON public.payments (organization_id, voided_by_member_id)
  WHERE voided_by_member_id IS NOT NULL;

-- Trigger guards for payments: BDT future-date block, cancelled-job block, and update immutability
CREATE OR REPLACE FUNCTION private.guard_payments_before_insert()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_job_status text;
BEGIN
  IF NEW.payment_date > private.bdt_today() THEN
    RAISE EXCEPTION
      'Future payment date (%) is not allowed. Current Bangladesh date is %.',
      NEW.payment_date,
      private.bdt_today()
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status <> 'valid' THEN
    RAISE EXCEPTION
      'New payment rows must start with status = valid.'
      USING ERRCODE = '23514';
  END IF;

  SELECT sj.status
  INTO v_job_status
  FROM public.service_jobs sj
  WHERE sj.organization_id = NEW.organization_id
    AND sj.id = NEW.job_id;

  IF v_job_status = 'Cancelled' THEN
    RAISE EXCEPTION
      'Cannot record payment on a Cancelled job (%).',
      NEW.job_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.guard_payments_before_update()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF OLD.status = 'voided' THEN
    RAISE EXCEPTION
      'Voided payment (%) is immutable and cannot be modified.',
      OLD.id
      USING ERRCODE = '42501';
  END IF;

  -- Core financial and audit attributes on payments are strictly immutable
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.job_id IS DISTINCT FROM OLD.job_id
     OR NEW.amount IS DISTINCT FROM OLD.amount
     OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
     OR NEW.transaction_id IS DISTINCT FROM OLD.transaction_id
     OR NEW.reference_note IS DISTINCT FROM OLD.reference_note
     OR NEW.payment_date IS DISTINCT FROM OLD.payment_date
     OR NEW.entry_at IS DISTINCT FROM OLD.entry_at
     OR NEW.collected_by_member_id IS DISTINCT FROM OLD.collected_by_member_id
     OR NEW.recorded_by_member_id IS DISTINCT FROM OLD.recorded_by_member_id
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key THEN
    RAISE EXCEPTION
      'Payment financial fields are immutable; only bill_id backfill (NULL -> bill_id) or Owner void/reverse is permitted.'
      USING ERRCODE = '42501';
  END IF;

  -- Only allow: (1) bill_id NULL -> valid bill_id backfill while staying valid, OR (2) valid -> voided
  IF NOT (
    (OLD.bill_id IS NULL AND NEW.bill_id IS NOT NULL AND NEW.status = 'valid')
    OR (NEW.bill_id IS NOT DISTINCT FROM OLD.bill_id AND OLD.status = 'valid' AND NEW.status = 'voided')
  ) THEN
    RAISE EXCEPTION
      'Unsupported payment update transition on payment %.',
      OLD.id
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_before_insert ON public.payments;
CREATE TRIGGER trg_payments_before_insert
  BEFORE INSERT ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_payments_before_insert();

DROP TRIGGER IF EXISTS trg_payments_before_update ON public.payments;
CREATE TRIGGER trg_payments_before_update
  BEFORE UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_payments_before_update();

DROP TRIGGER IF EXISTS trg_payments_prevent_hard_delete ON public.payments;
CREATE TRIGGER trg_payments_prevent_hard_delete
  BEFORE DELETE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 5. public.payment_correction_requests (Manager Request -> Owner Void/Reverse)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.payment_correction_requests (
  id                     uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id                 uuid NOT NULL,
  payment_id             uuid NOT NULL,
  requested_by_member_id uuid NOT NULL,
  proposed_details       jsonb,
  reason                 text NOT NULL,
  status                 text NOT NULL DEFAULT 'pending',
  reviewed_by_member_id  uuid,
  review_note            text,
  reviewed_at            timestamptz,
  replacement_payment_id uuid,
  created_at             timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at             timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT pay_corr_req_org_job_payment_fk
    FOREIGN KEY (organization_id, job_id, payment_id)
    REFERENCES public.payments(organization_id, job_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT pay_corr_req_replacement_fk
    FOREIGN KEY (organization_id, job_id, replacement_payment_id)
    REFERENCES public.payments(organization_id, job_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT pay_corr_req_requested_by_fk
    FOREIGN KEY (organization_id, requested_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT pay_corr_req_reviewed_by_fk
    FOREIGN KEY (organization_id, reviewed_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT pay_corr_req_status_chk CHECK (status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT pay_corr_req_reason_chk CHECK (length(trim(reason)) > 0),
  CONSTRAINT pay_corr_req_reviewed_meta_chk CHECK (
    status = 'pending' OR (reviewed_by_member_id IS NOT NULL AND reviewed_at IS NOT NULL)
  ),
  CONSTRAINT pay_corr_req_replacement_diff_chk CHECK (
    replacement_payment_id IS NULL OR replacement_payment_id <> payment_id
  )
);

COMMENT ON TABLE public.payment_correction_requests IS
  'Manager requests to correct an erroneous payment; Owner approves/rejects and voids/reverses the erroneous payment.';

CREATE UNIQUE INDEX IF NOT EXISTS uidx_payment_correction_requests_pending
  ON public.payment_correction_requests (payment_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_pay_corr_req_org_pending
  ON public.payment_correction_requests (organization_id, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_pay_corr_req_org_job
  ON public.payment_correction_requests (organization_id, job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pay_corr_req_requested_by
  ON public.payment_correction_requests (organization_id, requested_by_member_id);

CREATE INDEX IF NOT EXISTS idx_pay_corr_req_reviewed_by
  ON public.payment_correction_requests (organization_id, reviewed_by_member_id)
  WHERE reviewed_by_member_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pay_corr_req_replacement
  ON public.payment_correction_requests (organization_id, replacement_payment_id)
  WHERE replacement_payment_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_pay_corr_req_set_updated_at ON public.payment_correction_requests;
CREATE TRIGGER trg_pay_corr_req_set_updated_at
  BEFORE UPDATE ON public.payment_correction_requests
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_pay_corr_req_prevent_hard_delete ON public.payment_correction_requests;
CREATE TRIGGER trg_pay_corr_req_prevent_hard_delete
  BEFORE DELETE ON public.payment_correction_requests
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 6. public.refunds (Owner-Approved Immutable Refund Ledger)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.refunds (
  id                     uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id                 uuid NOT NULL,
  bill_id                uuid,
  payment_id             uuid,
  refund_trigger         text NOT NULL,
  amount                 numeric(12, 2) NOT NULL,
  refund_method          text NOT NULL,
  refund_date            date NOT NULL,
  transaction_reference  text,
  reason                 text NOT NULL,
  idempotency_key        text,
  status                 text NOT NULL DEFAULT 'pending_approval',
  requested_by_member_id uuid NOT NULL,
  approved_by_member_id  uuid,
  approval_note          text,
  approved_at            timestamptz,
  rejected_at            timestamptz,
  created_at             timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at             timestamptz NOT NULL DEFAULT pg_catalog.now(),

  -- Composite FKs guarantee cross-job & cross-tenant integrity
  CONSTRAINT refunds_org_job_fk
    FOREIGN KEY (organization_id, job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT refunds_org_job_bill_fk
    FOREIGN KEY (organization_id, job_id, bill_id)
    REFERENCES public.job_bills(organization_id, job_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT refunds_org_job_payment_fk
    FOREIGN KEY (organization_id, job_id, payment_id)
    REFERENCES public.payments(organization_id, job_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT refunds_requested_by_fk
    FOREIGN KEY (organization_id, requested_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT refunds_approved_by_fk
    FOREIGN KEY (organization_id, approved_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT refunds_amount_chk CHECK (amount > 0),
  CONSTRAINT refunds_trigger_chk CHECK (
    refund_trigger IN ('job_cancelled', 'no_charge', 'bill_correction_excess')
  ),
  CONSTRAINT refunds_method_chk CHECK (
    refund_method IN ('Cash', 'bKash', 'Nagad', 'Rocket', 'Bank Transfer')
  ),
  CONSTRAINT refunds_reason_chk CHECK (length(trim(reason)) > 0),
  CONSTRAINT refunds_idempotency_chk CHECK (
    idempotency_key IS NULL OR length(trim(idempotency_key)) > 0
  ),
  CONSTRAINT refunds_status_chk CHECK (
    status IN ('pending_approval', 'approved', 'rejected')
  ),
  CONSTRAINT refunds_approved_meta_chk CHECK (
    status <> 'approved' OR (approved_by_member_id IS NOT NULL AND approved_at IS NOT NULL)
  ),
  CONSTRAINT refunds_rejected_meta_chk CHECK (
    status <> 'rejected' OR (approved_by_member_id IS NOT NULL AND rejected_at IS NOT NULL)
  )
);

COMMENT ON TABLE public.refunds IS
  'Owner-approved refund ledger for cancelled jobs, no-charge jobs, and bill correction excesses. Never deleted; immutable after decision.';

CREATE UNIQUE INDEX IF NOT EXISTS uidx_refunds_org_idempotency
  ON public.refunds (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_refunds_approved_job
  ON public.refunds (job_id)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_refunds_org_pending
  ON public.refunds (organization_id, created_at DESC)
  WHERE status = 'pending_approval';

CREATE INDEX IF NOT EXISTS idx_refunds_org_created
  ON public.refunds (organization_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_refunds_bill
  ON public.refunds (organization_id, bill_id)
  WHERE bill_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_refunds_payment
  ON public.refunds (organization_id, payment_id)
  WHERE payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_refunds_requested_by
  ON public.refunds (organization_id, requested_by_member_id);

CREATE INDEX IF NOT EXISTS idx_refunds_approved_by
  ON public.refunds (organization_id, approved_by_member_id)
  WHERE approved_by_member_id IS NOT NULL;

-- Trigger guards for refunds: BDT future-date block & post-decision immutability
CREATE OR REPLACE FUNCTION private.guard_refunds_before_insert()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.refund_date > private.bdt_today() THEN
    RAISE EXCEPTION
      'Future refund date (%) is not allowed. Current Bangladesh date is %.',
      NEW.refund_date,
      private.bdt_today()
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.guard_refunds_before_update()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF OLD.status IN ('approved', 'rejected') THEN
    RAISE EXCEPTION
      'Finalized refund (%) with status % is immutable and cannot be modified.',
      OLD.id,
      OLD.status
      USING ERRCODE = '42501';
  END IF;

  IF NEW.refund_date > private.bdt_today() THEN
    RAISE EXCEPTION
      'Future refund date (%) is not allowed. Current Bangladesh date is %.',
      NEW.refund_date,
      private.bdt_today()
      USING ERRCODE = '23514';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.job_id IS DISTINCT FROM OLD.job_id
     OR NEW.bill_id IS DISTINCT FROM OLD.bill_id
     OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
     OR NEW.refund_trigger IS DISTINCT FROM OLD.refund_trigger
     OR NEW.amount IS DISTINCT FROM OLD.amount
     OR NEW.refund_method IS DISTINCT FROM OLD.refund_method
     OR NEW.refund_date IS DISTINCT FROM OLD.refund_date
     OR NEW.reason IS DISTINCT FROM OLD.reason
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.requested_by_member_id IS DISTINCT FROM OLD.requested_by_member_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION
      'Refund request core fields are immutable during Owner review.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_refunds_before_insert ON public.refunds;
CREATE TRIGGER trg_refunds_before_insert
  BEFORE INSERT ON public.refunds
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_refunds_before_insert();

DROP TRIGGER IF EXISTS trg_refunds_before_update ON public.refunds;
CREATE TRIGGER trg_refunds_before_update
  BEFORE UPDATE ON public.refunds
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_refunds_before_update();

DROP TRIGGER IF EXISTS trg_refunds_set_updated_at ON public.refunds;
CREATE TRIGGER trg_refunds_set_updated_at
  BEFORE UPDATE ON public.refunds
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_refunds_prevent_hard_delete ON public.refunds;
CREATE TRIGGER trg_refunds_prevent_hard_delete
  BEFORE DELETE ON public.refunds
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 7. Derived Financial Summary View (Cartesian-Safe + security_invoker = true)
-- ----------------------------------------------------------------------------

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

COMMENT ON VIEW public.v_job_financial_summary IS
  'Cartesian-safe derived financial summary per job enforcing security_invoker = true (Total Paid, Total Refunded, Net Paid, Due, Refundable Amount, Payment Status).';

-- ----------------------------------------------------------------------------
-- 8. Parent-Row Lock Helper for Concurrent Financial Writes (Used by Phase 10 RPCs)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.lock_job_financial_state(
  p_organization_id uuid,
  p_job_id          uuid
)
RETURNS TABLE (
  job_status            text,
  bill_id               uuid,
  bill_type             text,
  effective_final_bill  numeric(12, 2),
  total_paid            numeric(12, 2),
  total_refunded        numeric(12, 2),
  net_paid              numeric(12, 2),
  pending_refund_amount numeric(12, 2),
  due_amount            numeric(12, 2),
  refundable_amount     numeric(12, 2)
)
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_job_status            text;
  v_bill_id               uuid;
  v_bill_type             text;
  v_raw_final_bill        numeric(12, 2);
  v_effective_final_bill  numeric(12, 2);
  v_total_paid            numeric(12, 2);
  v_total_refunded        numeric(12, 2);
  v_pending_refund_amount numeric(12, 2);
  v_net_paid              numeric(12, 2);
  v_due_amount            numeric(12, 2);
  v_refundable_amount     numeric(12, 2);
BEGIN
  -- Serialize all concurrent financial mutations on this job row
  SELECT sj.status
  INTO v_job_status
  FROM public.service_jobs sj
  WHERE sj.organization_id = p_organization_id
    AND sj.id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Service job % not found in organization %.',
      p_job_id,
      p_organization_id
      USING ERRCODE = 'P0002';
  END IF;

  SELECT jb.id, jb.bill_type, jb.final_bill
  INTO v_bill_id, v_bill_type, v_raw_final_bill
  FROM public.job_bills jb
  WHERE jb.organization_id = p_organization_id
    AND jb.job_id = p_job_id;

  SELECT COALESCE(SUM(p.amount), 0)::numeric(12, 2)
  INTO v_total_paid
  FROM public.payments p
  WHERE p.organization_id = p_organization_id
    AND p.job_id = p_job_id
    AND p.status = 'valid';

  SELECT
    COALESCE(SUM(r.amount) FILTER (WHERE r.status = 'approved'), 0)::numeric(12, 2),
    COALESCE(SUM(r.amount) FILTER (WHERE r.status = 'pending_approval'), 0)::numeric(12, 2)
  INTO v_total_refunded, v_pending_refund_amount
  FROM public.refunds r
  WHERE r.organization_id = p_organization_id
    AND r.job_id = p_job_id;

  v_net_paid := (v_total_paid - v_total_refunded)::numeric(12, 2);

  IF v_job_status = 'Cancelled' THEN
    v_effective_final_bill := 0::numeric(12, 2);
    v_due_amount := 0::numeric(12, 2);
    v_refundable_amount := GREATEST(v_net_paid, 0)::numeric(12, 2);
  ELSIF v_bill_id IS NOT NULL THEN
    v_effective_final_bill := v_raw_final_bill;
    v_due_amount := GREATEST(v_effective_final_bill - v_net_paid, 0)::numeric(12, 2);
    v_refundable_amount := GREATEST(v_net_paid - v_effective_final_bill, 0)::numeric(12, 2);
  ELSE
    v_effective_final_bill := NULL;
    v_due_amount := 0::numeric(12, 2);
    v_refundable_amount := 0::numeric(12, 2);
  END IF;

  RETURN QUERY SELECT
    v_job_status,
    v_bill_id,
    v_bill_type,
    v_effective_final_bill,
    v_total_paid,
    v_total_refunded,
    v_net_paid,
    v_pending_refund_amount,
    v_due_amount,
    v_refundable_amount;
END;
$$;

COMMENT ON FUNCTION private.lock_job_financial_state(uuid, uuid) IS
  'Acquires FOR UPDATE lock on public.service_jobs and returns authoritative financial totals to prevent concurrent overpayment and over-refunding.';

-- ----------------------------------------------------------------------------
-- 9. Privilege Hardening & Default-Deny RLS
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION private.guard_payments_before_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.guard_payments_before_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.guard_refunds_before_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.guard_refunds_before_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.lock_job_financial_state(uuid, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION private.guard_payments_before_insert() TO postgres;
GRANT EXECUTE ON FUNCTION private.guard_payments_before_update() TO postgres;
GRANT EXECUTE ON FUNCTION private.guard_refunds_before_insert() TO postgres;
GRANT EXECUTE ON FUNCTION private.guard_refunds_before_update() TO postgres;
GRANT EXECUTE ON FUNCTION private.lock_job_financial_state(uuid, uuid) TO postgres;

ALTER TABLE public.job_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_correction_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_correction_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_correction_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.job_bills FROM PUBLIC;
REVOKE ALL ON TABLE public.bill_correction_requests FROM PUBLIC;
REVOKE ALL ON TABLE public.bill_correction_history FROM PUBLIC;
REVOKE ALL ON TABLE public.payments FROM PUBLIC;
REVOKE ALL ON TABLE public.payment_correction_requests FROM PUBLIC;
REVOKE ALL ON TABLE public.refunds FROM PUBLIC;
REVOKE ALL ON TABLE public.v_job_financial_summary FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION private.guard_payments_before_insert() FROM anon;
    REVOKE ALL ON FUNCTION private.guard_payments_before_update() FROM anon;
    REVOKE ALL ON FUNCTION private.guard_refunds_before_insert() FROM anon;
    REVOKE ALL ON FUNCTION private.guard_refunds_before_update() FROM anon;
    REVOKE ALL ON FUNCTION private.lock_job_financial_state(uuid, uuid) FROM anon;

    REVOKE ALL ON TABLE public.job_bills FROM anon;
    REVOKE ALL ON TABLE public.bill_correction_requests FROM anon;
    REVOKE ALL ON TABLE public.bill_correction_history FROM anon;
    REVOKE ALL ON TABLE public.payments FROM anon;
    REVOKE ALL ON TABLE public.payment_correction_requests FROM anon;
    REVOKE ALL ON TABLE public.refunds FROM anon;
    REVOKE ALL ON TABLE public.v_job_financial_summary FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION private.guard_payments_before_insert() FROM authenticated;
    REVOKE ALL ON FUNCTION private.guard_payments_before_update() FROM authenticated;
    REVOKE ALL ON FUNCTION private.guard_refunds_before_insert() FROM authenticated;
    REVOKE ALL ON FUNCTION private.guard_refunds_before_update() FROM authenticated;
    REVOKE ALL ON FUNCTION private.lock_job_financial_state(uuid, uuid) FROM authenticated;

    -- Direct PostgREST financial writes are permanently blocked; Phase 10 Trusted RPCs handle writes.
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.job_bills FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.bill_correction_requests FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.bill_correction_history FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.payments FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.payment_correction_requests FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.refunds FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.v_job_financial_summary FROM authenticated;

    GRANT SELECT ON TABLE public.job_bills TO authenticated;
    GRANT SELECT ON TABLE public.bill_correction_requests TO authenticated;
    GRANT SELECT ON TABLE public.bill_correction_history TO authenticated;
    GRANT SELECT ON TABLE public.payments TO authenticated;
    GRANT SELECT ON TABLE public.payment_correction_requests TO authenticated;
    GRANT SELECT ON TABLE public.refunds TO authenticated;
    GRANT SELECT ON TABLE public.v_job_financial_summary TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION private.guard_payments_before_insert() TO service_role;
    GRANT EXECUTE ON FUNCTION private.guard_payments_before_update() TO service_role;
    GRANT EXECUTE ON FUNCTION private.guard_refunds_before_insert() TO service_role;
    GRANT EXECUTE ON FUNCTION private.guard_refunds_before_update() TO service_role;
    GRANT EXECUTE ON FUNCTION private.lock_job_financial_state(uuid, uuid) TO service_role;

    GRANT ALL ON TABLE public.job_bills TO service_role;
    GRANT ALL ON TABLE public.bill_correction_requests TO service_role;
    GRANT ALL ON TABLE public.bill_correction_history TO service_role;
    GRANT ALL ON TABLE public.payments TO service_role;
    GRANT ALL ON TABLE public.payment_correction_requests TO service_role;
    GRANT ALL ON TABLE public.refunds TO service_role;
    GRANT ALL ON TABLE public.v_job_financial_summary TO service_role;
  END IF;
END
$$;

COMMIT;
