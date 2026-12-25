-- ============================================================================
-- ServiceBondhu — Phase 4: Service Jobs, Multi-Technician Assignments & History
-- File: 0004_service_jobs_technicians_and_history.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
--   - 0003_customers_and_appliances.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 4 ONLY):
--   1. public.service_jobs (6 statuses, predefined reasons, follow-up link, unique job_number)
--   2. public.job_technicians (1 primary + 0..N supporting, atomic replacement invariant)
--   3. public.job_technician_history (append-only assignment audit)
--   4. public.job_status_history (append-only status & workflow exception audit)
--   5. public.job_work_notes (append-only work updates from team)
--   + Composite FKs, Integrity Trigger Guards, Indexes, Default-Deny RLS
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. public.service_jobs (Core Service Job Lifecycle)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.service_jobs (
  id                          uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id             uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_number                  text NOT NULL,
  customer_id                 uuid NOT NULL,
  appliance_id                uuid NOT NULL,
  follow_up_of_job_id         uuid,
  service_type                text NOT NULL,
  issue_description           text NOT NULL,
  priority                    text NOT NULL DEFAULT 'normal',
  status                      text NOT NULL DEFAULT 'Pending',
  previous_status             text,
  status_reason_code          text,
  status_reason_note          text,
  scheduled_at                timestamptz,
  started_at                  timestamptz,
  completed_at                timestamptz,
  cancelled_at                timestamptz,
  created_by_member_id        uuid NOT NULL,
  status_changed_by_member_id uuid,
  created_at                  timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at                  timestamptz NOT NULL DEFAULT pg_catalog.now(),

  -- Per-shop unique sequential job number (generated via organization_counters in Phase 9)
  CONSTRAINT service_jobs_org_job_number_key UNIQUE (organization_id, job_number),
  -- Required by child tables (job_technicians, history, bills, payments, refunds)
  CONSTRAINT service_jobs_org_id_key UNIQUE (organization_id, id),

  -- Composite FKs enforce strict same-organization boundaries
  CONSTRAINT service_jobs_org_customer_fk
    FOREIGN KEY (organization_id, customer_id)
    REFERENCES public.customers(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT service_jobs_org_appliance_fk
    FOREIGN KEY (organization_id, appliance_id)
    REFERENCES public.appliances(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT service_jobs_org_follow_up_fk
    FOREIGN KEY (organization_id, follow_up_of_job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT service_jobs_created_by_member_fk
    FOREIGN KEY (organization_id, created_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT service_jobs_status_changed_by_member_fk
    FOREIGN KEY (organization_id, status_changed_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  -- Validation checks
  CONSTRAINT service_jobs_job_number_chk CHECK (length(trim(job_number)) > 0),
  CONSTRAINT service_jobs_service_type_chk CHECK (length(trim(service_type)) > 0),
  CONSTRAINT service_jobs_issue_desc_chk CHECK (length(trim(issue_description)) > 0),
  CONSTRAINT service_jobs_priority_chk CHECK (priority IN ('normal', 'urgent')),
  CONSTRAINT service_jobs_status_chk CHECK (
    status IN ('Pending', 'Assigned', 'In Progress', 'On Hold', 'Completed', 'Cancelled')
  ),
  CONSTRAINT service_jobs_prev_status_chk CHECK (
    previous_status IS NULL OR previous_status IN ('Pending', 'Assigned', 'In Progress')
  ),
  CONSTRAINT service_jobs_on_hold_prev_chk CHECK (
    status <> 'On Hold' OR previous_status IS NOT NULL
  ),
  CONSTRAINT service_jobs_follow_up_self_chk CHECK (
    follow_up_of_job_id IS NULL OR follow_up_of_job_id <> id
  ),
  CONSTRAINT service_jobs_cancel_reason_chk CHECK (
    status <> 'Cancelled'
    OR status_reason_code IN (
      'Customer Cancelled',
      'Customer Unreachable',
      'Job Created by Mistake',
      'Parts Unavailable',
      'Other'
    )
  ),
  CONSTRAINT service_jobs_hold_reason_chk CHECK (
    status <> 'On Hold'
    OR status_reason_code IN (
      'Waiting for Parts',
      'Waiting for Customer Decision',
      'Technician Issue',
      'Waiting for Additional Work Approval',
      'Other'
    )
  ),
  CONSTRAINT service_jobs_other_reason_note_chk CHECK (
    status_reason_code <> 'Other' OR length(trim(coalesce(status_reason_note, ''))) > 0
  )
);

COMMENT ON TABLE public.service_jobs IS
  'Core service jobs per shop with 6 lifecycle statuses, mandatory On Hold/Cancelled reasons, follow-up job link, and strict tenant isolation.';

CREATE INDEX IF NOT EXISTS idx_service_jobs_org_status_sched
  ON public.service_jobs (organization_id, status, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_jobs_org_created
  ON public.service_jobs (organization_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_service_jobs_org_customer
  ON public.service_jobs (organization_id, customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_jobs_org_appliance
  ON public.service_jobs (organization_id, appliance_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_jobs_follow_up
  ON public.service_jobs (organization_id, follow_up_of_job_id)
  WHERE follow_up_of_job_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_service_jobs_created_by
  ON public.service_jobs (organization_id, created_by_member_id);

CREATE INDEX IF NOT EXISTS idx_service_jobs_status_changed_by
  ON public.service_jobs (organization_id, status_changed_by_member_id)
  WHERE status_changed_by_member_id IS NOT NULL;

-- Database-level guards for archived customer blocking, appliance ownership, and no-reopen rule
CREATE OR REPLACE FUNCTION private.guard_service_jobs_before_insert()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_customer_status       text;
  v_appliance_customer_id uuid;
BEGIN
  SELECT c.status
  INTO v_customer_status
  FROM public.customers c
  WHERE c.organization_id = NEW.organization_id
    AND c.id = NEW.customer_id;

  IF v_customer_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION
      'Cannot create a service job for an archived or missing customer (%). Reactivate the customer first.',
      NEW.customer_id
      USING ERRCODE = '23514';
  END IF;

  SELECT a.customer_id
  INTO v_appliance_customer_id
  FROM public.appliances a
  WHERE a.organization_id = NEW.organization_id
    AND a.id = NEW.appliance_id;

  IF v_appliance_customer_id IS DISTINCT FROM NEW.customer_id THEN
    RAISE EXCEPTION
      'Appliance % does not belong to customer % in organization %.',
      NEW.appliance_id,
      NEW.customer_id,
      NEW.organization_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.guard_service_jobs_before_update()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_appliance_customer_id uuid;
BEGIN
  -- Completed and Cancelled jobs are terminal states and cannot be reopened
  IF OLD.status IN ('Completed', 'Cancelled') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION
      'Cannot change status of a % job (%). Create a follow-up job instead.',
      OLD.status,
      OLD.id
      USING ERRCODE = '42501';
  END IF;

  -- Prevent silently re-pointing an appliance to a mismatched customer
  IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.appliance_id IS DISTINCT FROM OLD.appliance_id THEN
    SELECT a.customer_id
    INTO v_appliance_customer_id
    FROM public.appliances a
    WHERE a.organization_id = NEW.organization_id
      AND a.id = NEW.appliance_id;

    IF v_appliance_customer_id IS DISTINCT FROM NEW.customer_id THEN
      RAISE EXCEPTION
        'Appliance % does not belong to customer % in organization %.',
        NEW.appliance_id,
        NEW.customer_id,
        NEW.organization_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_jobs_before_insert ON public.service_jobs;
CREATE TRIGGER trg_service_jobs_before_insert
  BEFORE INSERT ON public.service_jobs
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_service_jobs_before_insert();

DROP TRIGGER IF EXISTS trg_service_jobs_before_update ON public.service_jobs;
CREATE TRIGGER trg_service_jobs_before_update
  BEFORE UPDATE ON public.service_jobs
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_service_jobs_before_update();

DROP TRIGGER IF EXISTS trg_service_jobs_set_updated_at ON public.service_jobs;
CREATE TRIGGER trg_service_jobs_set_updated_at
  BEFORE UPDATE ON public.service_jobs
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_service_jobs_prevent_hard_delete ON public.service_jobs;
CREATE TRIGGER trg_service_jobs_prevent_hard_delete
  BEFORE DELETE ON public.service_jobs
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 2. public.job_technicians (Active Primary & Supporting Assignments)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_technicians (
  id                    uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id                uuid NOT NULL,
  member_id             uuid NOT NULL,
  assignment_role       text NOT NULL,
  assigned_by_member_id uuid NOT NULL,
  assigned_at           timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT job_technicians_job_member_key UNIQUE (job_id, member_id),

  -- Composite FKs ensure job and technicians belong to the same organization
  CONSTRAINT job_technicians_org_job_fk
    FOREIGN KEY (organization_id, job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_technicians_org_member_fk
    FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_technicians_assigned_by_member_fk
    FOREIGN KEY (organization_id, assigned_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT job_technicians_role_chk CHECK (assignment_role IN ('primary', 'supporting'))
);

COMMENT ON TABLE public.job_technicians IS
  'Active technician assignments per job (max 1 primary + 0..N supporting). Unassignments are removed here and logged in immutable job_technician_history.';

-- Enforce at most ONE primary technician per job
CREATE UNIQUE INDEX IF NOT EXISTS uidx_job_technicians_primary_per_job
  ON public.job_technicians (job_id)
  WHERE assignment_role = 'primary';

CREATE INDEX IF NOT EXISTS idx_job_technicians_member_job
  ON public.job_technicians (member_id, job_id);

CREATE INDEX IF NOT EXISTS idx_job_technicians_org_job_role
  ON public.job_technicians (organization_id, job_id, assignment_role);

CREATE INDEX IF NOT EXISTS idx_job_technicians_assigned_by
  ON public.job_technicians (organization_id, assigned_by_member_id);

-- Deferred constraint trigger: if supporting technicians exist, a primary technician MUST exist
CREATE OR REPLACE FUNCTION private.guard_job_technicians_primary()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_job_id         uuid;
  v_has_supporting boolean;
  v_has_primary    boolean;
BEGIN
  v_job_id := COALESCE(NEW.job_id, OLD.job_id);

  SELECT EXISTS (
    SELECT 1
    FROM public.job_technicians jt
    WHERE jt.job_id = v_job_id
      AND jt.assignment_role = 'supporting'
  ) INTO v_has_supporting;

  IF v_has_supporting THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.job_technicians jt
      WHERE jt.job_id = v_job_id
        AND jt.assignment_role = 'primary'
    ) INTO v_has_primary;

    IF NOT v_has_primary THEN
      RAISE EXCEPTION
        'Job % has supporting technicians and must retain a primary technician. Promote a supporting technician to primary before removing the current primary.',
        v_job_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_job_technicians_require_primary ON public.job_technicians;
CREATE CONSTRAINT TRIGGER trg_job_technicians_require_primary
  AFTER INSERT OR UPDATE OR DELETE ON public.job_technicians
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_job_technicians_primary();

-- ----------------------------------------------------------------------------
-- 3. public.job_technician_history (Immutable Assignment History)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_technician_history (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id          uuid NOT NULL,
  member_id       uuid NOT NULL,
  action          text NOT NULL,
  previous_role   text,
  new_role        text,
  reason          text,
  actor_member_id uuid NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT job_tech_history_org_job_fk
    FOREIGN KEY (organization_id, job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_tech_history_org_member_fk
    FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_tech_history_actor_member_fk
    FOREIGN KEY (organization_id, actor_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT job_tech_history_action_chk CHECK (
    action IN (
      'assigned',
      'promoted_to_primary',
      'demoted_to_supporting',
      'unassigned',
      'reassigned_on_deactivation'
    )
  ),
  CONSTRAINT job_tech_history_prev_role_chk CHECK (
    previous_role IS NULL OR previous_role IN ('primary', 'supporting')
  ),
  CONSTRAINT job_tech_history_new_role_chk CHECK (
    new_role IS NULL OR new_role IN ('primary', 'supporting')
  )
);

COMMENT ON TABLE public.job_technician_history IS
  'Immutable append-only history of all technician assignments, primary promotions, and unassignments.';

CREATE INDEX IF NOT EXISTS idx_job_tech_history_job_created
  ON public.job_technician_history (job_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_job_tech_history_org_member
  ON public.job_technician_history (organization_id, member_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_tech_history_actor
  ON public.job_technician_history (organization_id, actor_member_id);

DROP TRIGGER IF EXISTS trg_job_technician_history_immutable ON public.job_technician_history;
CREATE TRIGGER trg_job_technician_history_immutable
  BEFORE UPDATE OR DELETE ON public.job_technician_history
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_append_only_mutation();

-- ----------------------------------------------------------------------------
-- 4. public.job_status_history (Immutable Status History)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_status_history (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id                uuid NOT NULL,
  from_status           text,
  to_status             text NOT NULL,
  reason_code           text,
  reason_note           text,
  is_workflow_exception boolean NOT NULL DEFAULT false,
  changed_by_member_id  uuid NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT job_status_history_org_job_fk
    FOREIGN KEY (organization_id, job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_status_history_actor_member_fk
    FOREIGN KEY (organization_id, changed_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT job_status_history_from_chk CHECK (
    from_status IS NULL
    OR from_status IN ('Pending', 'Assigned', 'In Progress', 'On Hold', 'Completed', 'Cancelled')
  ),
  CONSTRAINT job_status_history_to_chk CHECK (
    to_status IN ('Pending', 'Assigned', 'In Progress', 'On Hold', 'Completed', 'Cancelled')
  ),
  CONSTRAINT job_status_history_exception_note_chk CHECK (
    NOT is_workflow_exception OR length(trim(coalesce(reason_note, ''))) > 0
  )
);

COMMENT ON TABLE public.job_status_history IS
  'Immutable append-only audit log of job status changes, predefined Hold/Cancel reasons, and workflow exceptions.';

CREATE INDEX IF NOT EXISTS idx_job_status_history_job_created
  ON public.job_status_history (job_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_job_status_history_org_created
  ON public.job_status_history (organization_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_job_status_history_changed_by
  ON public.job_status_history (organization_id, changed_by_member_id);

DROP TRIGGER IF EXISTS trg_job_status_history_immutable ON public.job_status_history;
CREATE TRIGGER trg_job_status_history_immutable
  BEFORE UPDATE OR DELETE ON public.job_status_history
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_append_only_mutation();

-- ----------------------------------------------------------------------------
-- 5. public.job_work_notes (Immutable Work Updates & Notes)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_work_notes (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id  uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  job_id           uuid NOT NULL,
  author_member_id uuid NOT NULL,
  note             text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT job_work_notes_org_job_fk
    FOREIGN KEY (organization_id, job_id)
    REFERENCES public.service_jobs(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT job_work_notes_author_member_fk
    FOREIGN KEY (organization_id, author_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT job_work_notes_note_chk CHECK (length(trim(note)) > 0)
);

COMMENT ON TABLE public.job_work_notes IS
  'Append-only work updates and field notes added by primary/supporting technicians, managers, and owners.';

CREATE INDEX IF NOT EXISTS idx_job_work_notes_job_created
  ON public.job_work_notes (job_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_job_work_notes_org_author
  ON public.job_work_notes (organization_id, author_member_id);

DROP TRIGGER IF EXISTS trg_job_work_notes_immutable ON public.job_work_notes;
CREATE TRIGGER trg_job_work_notes_immutable
  BEFORE UPDATE OR DELETE ON public.job_work_notes
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_append_only_mutation();

-- ----------------------------------------------------------------------------
-- 6. Privilege Hardening for Phase 4 Guard Functions & Default-Deny RLS
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION private.guard_service_jobs_before_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.guard_service_jobs_before_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.guard_job_technicians_primary() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION private.guard_service_jobs_before_insert() TO postgres;
GRANT EXECUTE ON FUNCTION private.guard_service_jobs_before_update() TO postgres;
GRANT EXECUTE ON FUNCTION private.guard_job_technicians_primary() TO postgres;

ALTER TABLE public.service_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_technicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_technician_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_work_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.service_jobs FROM PUBLIC;
REVOKE ALL ON TABLE public.job_technicians FROM PUBLIC;
REVOKE ALL ON TABLE public.job_technician_history FROM PUBLIC;
REVOKE ALL ON TABLE public.job_status_history FROM PUBLIC;
REVOKE ALL ON TABLE public.job_work_notes FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION private.guard_service_jobs_before_insert() FROM anon;
    REVOKE ALL ON FUNCTION private.guard_service_jobs_before_update() FROM anon;
    REVOKE ALL ON FUNCTION private.guard_job_technicians_primary() FROM anon;

    REVOKE ALL ON TABLE public.service_jobs FROM anon;
    REVOKE ALL ON TABLE public.job_technicians FROM anon;
    REVOKE ALL ON TABLE public.job_technician_history FROM anon;
    REVOKE ALL ON TABLE public.job_status_history FROM anon;
    REVOKE ALL ON TABLE public.job_work_notes FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION private.guard_service_jobs_before_insert() FROM authenticated;
    REVOKE ALL ON FUNCTION private.guard_service_jobs_before_update() FROM authenticated;
    REVOKE ALL ON FUNCTION private.guard_job_technicians_primary() FROM authenticated;

    -- Direct writes blocked; Phase 7 RLS + Phase 9 Trusted RPCs govern mutations.
    -- History & work_notes remain permanently non-updatable and non-deletable.
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.service_jobs FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.job_technicians FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.job_technician_history FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.job_status_history FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.job_work_notes FROM authenticated;

    GRANT SELECT ON TABLE public.service_jobs TO authenticated;
    GRANT SELECT ON TABLE public.job_technicians TO authenticated;
    GRANT SELECT ON TABLE public.job_technician_history TO authenticated;
    GRANT SELECT ON TABLE public.job_status_history TO authenticated;
    GRANT SELECT ON TABLE public.job_work_notes TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION private.guard_service_jobs_before_insert() TO service_role;
    GRANT EXECUTE ON FUNCTION private.guard_service_jobs_before_update() TO service_role;
    GRANT EXECUTE ON FUNCTION private.guard_job_technicians_primary() TO service_role;

    GRANT ALL ON TABLE public.service_jobs TO service_role;
    GRANT ALL ON TABLE public.job_technicians TO service_role;
    GRANT ALL ON TABLE public.job_technician_history TO service_role;
    GRANT ALL ON TABLE public.job_status_history TO service_role;
    GRANT ALL ON TABLE public.job_work_notes TO service_role;
  END IF;
END
$$;

COMMIT;
