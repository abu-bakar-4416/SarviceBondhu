-- ============================================================================
-- ServiceBondhu — Fix ambiguous job_id reference in rpc_assign_or_replace_technicians
-- File: 0011_fix_assign_technicians_ambiguous_job_id.sql
-- Purpose:
--   Qualify public.job_technicians alias (jt) in Step B (demote old primary)
--   and Step C (promote supporting technician to primary) so PostgreSQL does
--   not clash with the RETURNS TABLE (job_id uuid, ...) output parameter.
-- ============================================================================

BEGIN;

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

    DELETE FROM public.job_technicians jt WHERE jt.id = v_old_row.id;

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
    UPDATE public.job_technicians jt
    SET assignment_role       = 'supporting',
        assigned_by_member_id = v_actor_member_id,
        assigned_at           = pg_catalog.now()
    WHERE jt.organization_id = p_organization_id
      AND jt.job_id = p_job_id
      AND jt.member_id = v_old_primary_id;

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
        UPDATE public.job_technicians jt
        SET assignment_role       = 'primary',
            assigned_by_member_id = v_actor_member_id,
            assigned_at           = pg_catalog.now()
        WHERE jt.organization_id = p_organization_id
          AND jt.job_id = p_job_id
          AND jt.member_id = p_primary_technician_member_id;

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
    UPDATE public.service_jobs sj
    SET status                      = v_new_status,
        previous_status             = v_new_prev_status,
        status_changed_by_member_id = v_actor_member_id
    WHERE sj.id = p_job_id
      AND sj.organization_id = p_organization_id;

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

COMMIT;
