-- ============================================================================
-- ServiceBondhu — Phase 5.0: Live Dashboard Summary RPC
-- File: 0012_dashboard_summary_rpc.sql
-- Purpose:
--   Provide a role-aware, tenant-isolated server aggregation RPC
--   (`public.rpc_get_dashboard_summary`) so Live Dashboard displays
--   authoritative backend counts, recent jobs, outstanding payments, and
--   technician workload without calculating shop-wide financials on the client
--   or exposing shop financial totals to Technicians.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_get_dashboard_summary(
  p_organization_id uuid
)
RETURNS TABLE (
  organization_id          uuid,
  member_role              text,
  can_view_financials      boolean,
  bdt_today                date,
  total_customers          integer,
  total_appliances         integer,
  total_service_jobs       integer,
  todays_jobs_count        integer,
  todays_completed_count   integer,
  monthly_collected_amount numeric(12, 2),
  today_collected_amount   numeric(12, 2),
  total_outstanding_due    numeric(12, 2),
  outstanding_jobs_count   integer,
  status_breakdown         jsonb,
  recent_jobs              jsonb,
  outstanding_payments     jsonb,
  technicians              jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid                   uuid;
  v_member_id             uuid;
  v_member_role           text;
  v_can_view_financials   boolean;
  v_today                 date;
  v_month_start           date;
  v_total_customers       integer := 0;
  v_total_appliances      integer := 0;
  v_total_service_jobs    integer := 0;
  v_todays_jobs_count     integer := 0;
  v_todays_completed      integer := 0;
  v_monthly_collected     numeric(12, 2) := NULL;
  v_today_collected       numeric(12, 2) := NULL;
  v_total_outstanding_due numeric(12, 2) := NULL;
  v_outstanding_jobs      integer := NULL;
  v_status_breakdown      jsonb := '[]'::jsonb;
  v_recent_jobs           jsonb := '[]'::jsonb;
  v_outstanding_payments  jsonb := '[]'::jsonb;
  v_technicians           jsonb := '[]'::jsonb;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR p_organization_id IS NULL THEN
    RAISE EXCEPTION 'Authentication and organization ID are required.'
      USING ERRCODE = '42501';
  END IF;

  v_member_id := private.get_org_member_id(p_organization_id);
  v_member_role := private.get_org_role(p_organization_id);

  IF v_member_id IS NULL OR v_member_role IS NULL THEN
    RAISE EXCEPTION 'Access denied: active organization membership required.'
      USING ERRCODE = '42501';
  END IF;

  v_can_view_financials := v_member_role IN ('owner', 'manager');
  v_today := private.bdt_today();
  v_month_start := pg_catalog.date_trunc('month', v_today::timestamp)::date;

  IF v_can_view_financials THEN
    SELECT COUNT(*)::integer
    INTO v_total_customers
    FROM public.customers c
    WHERE c.organization_id = p_organization_id
      AND c.status = 'active';

    SELECT COUNT(*)::integer
    INTO v_total_appliances
    FROM public.appliances a
    WHERE a.organization_id = p_organization_id;

    SELECT
      COUNT(*)::integer,
      COUNT(*) FILTER (
        WHERE (COALESCE(sj.scheduled_at, sj.created_at) AT TIME ZONE 'Asia/Dhaka')::date = v_today
      )::integer,
      COUNT(*) FILTER (
        WHERE sj.status = 'Completed'
          AND (COALESCE(sj.completed_at, sj.updated_at) AT TIME ZONE 'Asia/Dhaka')::date = v_today
      )::integer
    INTO v_total_service_jobs, v_todays_jobs_count, v_todays_completed
    FROM public.service_jobs sj
    WHERE sj.organization_id = p_organization_id;

    -- Monthly and Today collections = valid payments minus approved refunds in BDT window
    SELECT
      GREATEST(
        0::numeric(12, 2),
        COALESCE(
          (
            SELECT SUM(p.amount)
            FROM public.payments p
            WHERE p.organization_id = p_organization_id
              AND p.status = 'valid'
              AND p.payment_date >= v_month_start
              AND p.payment_date <= v_today
          ),
          0::numeric(12, 2)
        )
        - COALESCE(
          (
            SELECT SUM(r.amount)
            FROM public.refunds r
            WHERE r.organization_id = p_organization_id
              AND r.status = 'approved'
              AND r.refund_date >= v_month_start
              AND r.refund_date <= v_today
          ),
          0::numeric(12, 2)
        )
      )::numeric(12, 2),
      GREATEST(
        0::numeric(12, 2),
        COALESCE(
          (
            SELECT SUM(p.amount)
            FROM public.payments p
            WHERE p.organization_id = p_organization_id
              AND p.status = 'valid'
              AND p.payment_date = v_today
          ),
          0::numeric(12, 2)
        )
        - COALESCE(
          (
            SELECT SUM(r.amount)
            FROM public.refunds r
            WHERE r.organization_id = p_organization_id
              AND r.status = 'approved'
              AND r.refund_date = v_today
          ),
          0::numeric(12, 2)
        )
      )::numeric(12, 2)
    INTO v_monthly_collected, v_today_collected;

    SELECT
      COALESCE(SUM(v.due_amount), 0)::numeric(12, 2),
      COUNT(*)::integer
    INTO v_total_outstanding_due, v_outstanding_jobs
    FROM public.v_job_financial_summary v
    WHERE v.organization_id = p_organization_id
      AND v.due_amount > 0;
  ELSE
    -- Technician scope: strictly assigned jobs only, zero financial totals
    SELECT
      COUNT(DISTINCT sj.customer_id)::integer,
      COUNT(DISTINCT sj.appliance_id)::integer,
      COUNT(*)::integer,
      COUNT(*) FILTER (
        WHERE (COALESCE(sj.scheduled_at, sj.created_at) AT TIME ZONE 'Asia/Dhaka')::date = v_today
      )::integer,
      COUNT(*) FILTER (
        WHERE sj.status = 'Completed'
          AND (COALESCE(sj.completed_at, sj.updated_at) AT TIME ZONE 'Asia/Dhaka')::date = v_today
      )::integer
    INTO
      v_total_customers,
      v_total_appliances,
      v_total_service_jobs,
      v_todays_jobs_count,
      v_todays_completed
    FROM public.service_jobs sj
    WHERE sj.organization_id = p_organization_id
      AND EXISTS (
        SELECT 1
        FROM public.job_technicians jt
        WHERE jt.organization_id = sj.organization_id
          AND jt.job_id = sj.id
          AND jt.member_id = v_member_id
      );
  END IF;

  -- Status breakdown across all 6 workflow statuses
  WITH statuses AS (
    SELECT
      s.status,
      s.sort_order
    FROM (
      VALUES
        ('Pending', 1),
        ('Assigned', 2),
        ('In Progress', 3),
        ('On Hold', 4),
        ('Completed', 5),
        ('Cancelled', 6)
    ) AS s(status, sort_order)
  ),
  scoped_counts AS (
    SELECT
      sj.status,
      COUNT(*)::integer AS cnt
    FROM public.service_jobs sj
    WHERE sj.organization_id = p_organization_id
      AND (
        v_can_view_financials
        OR EXISTS (
          SELECT 1
          FROM public.job_technicians jt
          WHERE jt.organization_id = sj.organization_id
            AND jt.job_id = sj.id
            AND jt.member_id = v_member_id
        )
      )
    GROUP BY sj.status
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'status', st.status,
        'count', COALESCE(sc.cnt, 0)
      )
      ORDER BY st.sort_order
    ),
    '[]'::jsonb
  )
  INTO v_status_breakdown
  FROM statuses st
  LEFT JOIN scoped_counts sc ON sc.status = st.status;

  -- Recent Service Jobs (top 5, ordered by created_at DESC)
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'jobNumber', r.job_number,
        'customerName', r.customer_name,
        'customerPhone', r.customer_phone,
        'area', r.customer_area,
        'applianceCategory', r.appliance_category,
        'applianceModel', r.appliance_label,
        'issueSummary', r.issue_description,
        'technicianName', r.technician_name,
        'scheduledAt', r.scheduled_at,
        'createdAt', r.created_at,
        'priority', r.priority,
        'status', r.status,
        'totalAmount', CASE WHEN v_can_view_financials THEN r.total_amount ELSE NULL END,
        'paymentStatus', CASE WHEN v_can_view_financials THEN r.payment_status ELSE NULL END
      )
      ORDER BY r.created_at DESC, r.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_recent_jobs
  FROM (
    SELECT
      sj.id,
      sj.job_number,
      sj.issue_description,
      sj.scheduled_at,
      sj.created_at,
      CASE WHEN sj.priority = 'urgent' THEN 'Urgent' ELSE 'Normal' END AS priority,
      sj.status,
      c.name AS customer_name,
      c.mobile_number AS customer_phone,
      COALESCE(NULLIF(trim(c.area), ''), 'Dhaka') AS customer_area,
      CASE
        WHEN a.appliance_type IN ('RO Purifier', 'Water Filter') THEN 'Water Purifier'
        WHEN a.appliance_type IN ('AC', 'Refrigerator', 'Washing Machine', 'IPS') THEN a.appliance_type
        ELSE 'AC'
      END AS appliance_category,
      COALESCE(NULLIF(trim(concat_ws(' ', a.brand, a.model)), ''), a.appliance_type) AS appliance_label,
      NULLIF(trim(COALESCE(ptm.display_name, ptu.full_name, '')), '') AS technician_name,
      CASE
        WHEN v_can_view_financials THEN COALESCE(vfs.effective_final_bill, 0)::numeric(12, 2)
        ELSE NULL::numeric(12, 2)
      END AS total_amount,
      CASE
        WHEN v_can_view_financials THEN COALESCE(vfs.job_payment_status, 'Unbilled')
        ELSE NULL
      END AS payment_status
    FROM public.service_jobs sj
    JOIN public.customers c
      ON c.organization_id = sj.organization_id
     AND c.id = sj.customer_id
    JOIN public.appliances a
      ON a.organization_id = sj.organization_id
     AND a.id = sj.appliance_id
    LEFT JOIN public.job_technicians pt
      ON pt.organization_id = sj.organization_id
     AND pt.job_id = sj.id
     AND pt.assignment_role = 'primary'
    LEFT JOIN public.organization_members ptm
      ON ptm.organization_id = pt.organization_id
     AND ptm.id = pt.member_id
    LEFT JOIN public.users ptu
      ON ptu.id = ptm.user_id
    LEFT JOIN public.v_job_financial_summary vfs
      ON v_can_view_financials
     AND vfs.organization_id = sj.organization_id
     AND vfs.job_id = sj.id
    WHERE sj.organization_id = p_organization_id
      AND (
        v_can_view_financials
        OR EXISTS (
          SELECT 1
          FROM public.job_technicians jt
          WHERE jt.organization_id = sj.organization_id
            AND jt.job_id = sj.id
            AND jt.member_id = v_member_id
        )
      )
    ORDER BY sj.created_at DESC, sj.id DESC
    LIMIT 5
  ) r;

  -- Top 5 outstanding payments (Owner & Manager ONLY)
  IF v_can_view_financials THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', op.job_id,
          'jobNumber', op.job_number,
          'customerName', op.customer_name,
          'customerPhone', op.customer_phone,
          'serviceLabel', op.service_label,
          'totalAmount', op.effective_final_bill,
          'paidAmount', op.net_paid,
          'dueAmount', op.due_amount,
          'paymentStatus', CASE WHEN op.net_paid > 0 THEN 'Partial' ELSE 'Unpaid' END,
          'dueSinceIso', op.due_since_iso
        )
        ORDER BY op.due_amount DESC, op.created_at DESC
      ),
      '[]'::jsonb
    )
    INTO v_outstanding_payments
    FROM (
      SELECT
        v.job_id,
        v.job_number,
        v.effective_final_bill,
        v.net_paid,
        v.due_amount,
        sj.created_at,
        COALESCE(sj.completed_at, sj.scheduled_at, sj.created_at) AS due_since_iso,
        c.name AS customer_name,
        c.mobile_number AS customer_phone,
        concat_ws(
          ' · ',
          COALESCE(NULLIF(trim(concat_ws(' ', a.brand, a.model)), ''), a.appliance_type),
          sj.service_type
        ) AS service_label
      FROM public.v_job_financial_summary v
      JOIN public.service_jobs sj
        ON sj.organization_id = v.organization_id
       AND sj.id = v.job_id
      JOIN public.customers c
        ON c.organization_id = sj.organization_id
       AND c.id = sj.customer_id
      JOIN public.appliances a
        ON a.organization_id = sj.organization_id
       AND a.id = sj.appliance_id
      WHERE v.organization_id = p_organization_id
        AND v.due_amount > 0
      ORDER BY v.due_amount DESC, sj.created_at DESC
      LIMIT 5
    ) op;
  END IF;

  -- Active Technician overview (Owner/Manager see active team; Technician sees self)
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'name', t.tech_name,
        'phone', t.tech_phone,
        'specializations', t.specializations,
        'activeJobsCount', t.active_jobs_count,
        'completedThisMonth', t.completed_this_month,
        'availability', t.availability,
        'currentArea', ''
      )
      ORDER BY t.active_jobs_count DESC, t.tech_name ASC
    ),
    '[]'::jsonb
  )
  INTO v_technicians
  FROM (
    SELECT
      om.id,
      COALESCE(NULLIF(trim(om.display_name), ''), NULLIF(trim(u.full_name), ''), 'Technician') AS tech_name,
      u.mobile_number AS tech_phone,
      COALESCE(to_jsonb(om.specialization), '[]'::jsonb) AS specializations,
      (
        SELECT COUNT(DISTINCT sj.id)::integer
        FROM public.job_technicians jt
        JOIN public.service_jobs sj
          ON sj.organization_id = jt.organization_id
         AND sj.id = jt.job_id
        WHERE jt.organization_id = p_organization_id
          AND jt.member_id = om.id
          AND sj.status IN ('Pending', 'Assigned', 'In Progress', 'On Hold')
      ) AS active_jobs_count,
      (
        SELECT COUNT(DISTINCT sj.id)::integer
        FROM public.job_technicians jt
        JOIN public.service_jobs sj
          ON sj.organization_id = jt.organization_id
         AND sj.id = jt.job_id
        WHERE jt.organization_id = p_organization_id
          AND jt.member_id = om.id
          AND sj.status = 'Completed'
          AND (COALESCE(sj.completed_at, sj.updated_at) AT TIME ZONE 'Asia/Dhaka')::date >= v_month_start
      ) AS completed_this_month,
      CASE
        WHEN EXISTS (
          SELECT 1
          FROM public.job_technicians jt
          JOIN public.service_jobs sj
            ON sj.organization_id = jt.organization_id
           AND sj.id = jt.job_id
          WHERE jt.organization_id = p_organization_id
            AND jt.member_id = om.id
            AND sj.status = 'In Progress'
        ) THEN 'In Field'
        ELSE 'Available'
      END AS availability
    FROM public.organization_members om
    JOIN public.users u ON u.id = om.user_id
    WHERE om.organization_id = p_organization_id
      AND om.role = 'technician'
      AND om.status = 'active'
      AND (v_can_view_financials OR om.id = v_member_id)
    ORDER BY active_jobs_count DESC, tech_name ASC
    LIMIT 5
  ) t;

  RETURN QUERY
  SELECT
    p_organization_id,
    v_member_role,
    v_can_view_financials,
    v_today,
    v_total_customers,
    v_total_appliances,
    v_total_service_jobs,
    v_todays_jobs_count,
    v_todays_completed,
    v_monthly_collected,
    v_today_collected,
    v_total_outstanding_due,
    v_outstanding_jobs,
    v_status_breakdown,
    v_recent_jobs,
    v_outstanding_payments,
    v_technicians;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_dashboard_summary(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.rpc_get_dashboard_summary(uuid) FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.rpc_get_dashboard_summary(uuid) TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.rpc_get_dashboard_summary(uuid) TO service_role;
  END IF;
END
$$;

COMMIT;
