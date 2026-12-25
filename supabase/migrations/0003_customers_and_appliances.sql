-- ============================================================================
-- ServiceBondhu — Phase 3: Customer & Appliance Registry
-- File: 0003_customers_and_appliances.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MVP_BUSINESS_RULES.md, docs/MIGRATION_PLAN.md
-- Depends On:
--   - 0001_extensions_private_schema_and_utilities.sql
--   - 0002_users_otp_organizations_and_members.sql
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17 / 18)
--
-- Scope (Phase 3 ONLY):
--   1. public.customers (Duplicate mobile allowed, Archive/Reactivate, No Hard Delete)
--   2. public.appliances (1:N per customer, Composite FK tenant isolation)
--   + Composite Foreign Keys, Search & Duplicate-Detection Indexes, Triggers, Default-Deny RLS
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. public.customers (Shop-Scoped Customer Registry)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.customers (
  id                       uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id          uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  name                     text NOT NULL,
  mobile_number            text NOT NULL,
  normalized_mobile        text NOT NULL,
  alt_phone                text,
  address                  text,
  area                     text,
  notes                    text,
  status                   text NOT NULL DEFAULT 'active',
  created_by_member_id     uuid NOT NULL,
  archived_at              timestamptz,
  archived_by_member_id    uuid,
  reactivated_at           timestamptz,
  reactivated_by_member_id uuid,
  created_at               timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at               timestamptz NOT NULL DEFAULT pg_catalog.now(),

  -- Required by child tables (appliances, service_jobs) for tenant-safe Composite FKs
  CONSTRAINT customers_org_id_key UNIQUE (organization_id, id),

  -- Composite FKs guarantee actor members belong to the exact same organization
  CONSTRAINT customers_created_by_member_fk
    FOREIGN KEY (organization_id, created_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT customers_archived_by_member_fk
    FOREIGN KEY (organization_id, archived_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT customers_reactivated_by_member_fk
    FOREIGN KEY (organization_id, reactivated_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  -- Validation checks (Note: NO UNIQUE constraint on mobile_number / normalized_mobile)
  CONSTRAINT customers_name_chk CHECK (length(trim(name)) > 0),
  CONSTRAINT customers_mobile_chk CHECK (length(trim(mobile_number)) > 0),
  CONSTRAINT customers_normalized_mobile_chk CHECK (normalized_mobile ~ '^01[3-9][0-9]{8}$'),
  CONSTRAINT customers_alt_phone_chk CHECK (alt_phone IS NULL OR length(trim(alt_phone)) > 0),
  CONSTRAINT customers_status_chk CHECK (status IN ('active', 'archived')),
  CONSTRAINT customers_archived_meta_chk CHECK (
    status <> 'archived' OR (archived_at IS NOT NULL AND archived_by_member_id IS NOT NULL)
  ),
  CONSTRAINT customers_reactivated_meta_chk CHECK (
    (reactivated_at IS NULL AND reactivated_by_member_id IS NULL)
    OR (reactivated_at IS NOT NULL AND reactivated_by_member_id IS NOT NULL)
  )
);

COMMENT ON TABLE public.customers IS
  'Shop-scoped customer profiles. Allows duplicate mobile numbers within a shop (warning handled at app/RPC layer) and prohibits hard deletion (archive/reactivate only).';

-- Tenant + status + cursor pagination index
CREATE INDEX IF NOT EXISTS idx_customers_org_status_created
  ON public.customers (organization_id, status, created_at DESC, id DESC);

-- Non-unique B-Tree index for fast duplicate mobile number warning lookup within a shop
CREATE INDEX IF NOT EXISTS idx_customers_org_normalized_mobile
  ON public.customers (organization_id, normalized_mobile);

-- Area filter index
CREATE INDEX IF NOT EXISTS idx_customers_org_area
  ON public.customers (organization_id, area)
  WHERE area IS NOT NULL;

-- Fuzzy/ILIKE search indexes via extensions.pg_trgm
CREATE INDEX IF NOT EXISTS idx_customers_name_trgm
  ON public.customers USING gin (name extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_customers_normalized_mobile_trgm
  ON public.customers USING gin (normalized_mobile extensions.gin_trgm_ops);

-- Foreign key lookup indexes
CREATE INDEX IF NOT EXISTS idx_customers_created_by_member
  ON public.customers (organization_id, created_by_member_id);

CREATE INDEX IF NOT EXISTS idx_customers_archived_by_member
  ON public.customers (organization_id, archived_by_member_id)
  WHERE archived_by_member_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customers_reactivated_by_member
  ON public.customers (organization_id, reactivated_by_member_id)
  WHERE reactivated_by_member_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_customers_set_updated_at ON public.customers;
CREATE TRIGGER trg_customers_set_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_customers_prevent_hard_delete ON public.customers;
CREATE TRIGGER trg_customers_prevent_hard_delete
  BEFORE DELETE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 2. public.appliances (Customer Appliance Registry)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.appliances (
  id                   uuid PRIMARY KEY DEFAULT private.generate_uuid_v7(),
  organization_id      uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  customer_id          uuid NOT NULL,
  appliance_type       text NOT NULL,
  brand                text,
  model                text,
  serial_number        text,
  installation_date    date,
  warranty_expiry_date date,
  notes                text,
  created_by_member_id uuid NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at           timestamptz NOT NULL DEFAULT pg_catalog.now(),

  -- Required by Phase 4 service_jobs for tenant-safe Composite FK (organization_id, appliance_id)
  CONSTRAINT appliances_org_id_key UNIQUE (organization_id, id),

  -- Composite FK guarantees customer belongs to the exact same organization
  CONSTRAINT appliances_org_customer_fk
    FOREIGN KEY (organization_id, customer_id)
    REFERENCES public.customers(organization_id, id)
    ON DELETE RESTRICT,

  -- Composite FK guarantees creator member belongs to the exact same organization
  CONSTRAINT appliances_created_by_member_fk
    FOREIGN KEY (organization_id, created_by_member_id)
    REFERENCES public.organization_members(organization_id, id)
    ON DELETE RESTRICT,

  CONSTRAINT appliances_type_chk CHECK (
    appliance_type IN (
      'AC',
      'Refrigerator',
      'Washing Machine',
      'RO Purifier',
      'Water Filter',
      'IPS',
      'Oven',
      'Other'
    )
  ),
  CONSTRAINT appliances_warranty_dates_chk CHECK (
    warranty_expiry_date IS NULL
    OR installation_date IS NULL
    OR warranty_expiry_date >= installation_date
  )
);

COMMENT ON TABLE public.appliances IS
  'Appliances registered under shop customers; protected by composite foreign keys for strict multi-tenant integrity and no-hard-delete triggers.';

CREATE INDEX IF NOT EXISTS idx_appliances_org_customer_created
  ON public.appliances (organization_id, customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_appliances_org_type
  ON public.appliances (organization_id, appliance_type);

CREATE INDEX IF NOT EXISTS idx_appliances_org_serial
  ON public.appliances (organization_id, serial_number)
  WHERE serial_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_appliances_org_model
  ON public.appliances (organization_id, model)
  WHERE model IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_appliances_org_warranty
  ON public.appliances (organization_id, warranty_expiry_date)
  WHERE warranty_expiry_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_appliances_created_by_member
  ON public.appliances (organization_id, created_by_member_id);

DROP TRIGGER IF EXISTS trg_appliances_set_updated_at ON public.appliances;
CREATE TRIGGER trg_appliances_set_updated_at
  BEFORE UPDATE ON public.appliances
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_appliances_prevent_hard_delete ON public.appliances;
CREATE TRIGGER trg_appliances_prevent_hard_delete
  BEFORE DELETE ON public.appliances
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 3. Default-Deny RLS & Privilege Hardening (Phase 7 Adds Full Policies)
-- ----------------------------------------------------------------------------

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appliances ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.customers FROM PUBLIC;
REVOKE ALL ON TABLE public.appliances FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.customers FROM anon;
    REVOKE ALL ON TABLE public.appliances FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- Keep authenticated read-only until Phase 7/9 RLS policies and RPCs are deployed;
    -- DELETE is permanently revoked in all phases.
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.customers FROM authenticated;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.appliances FROM authenticated;

    GRANT SELECT ON TABLE public.customers TO authenticated;
    GRANT SELECT ON TABLE public.appliances TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE public.customers TO service_role;
    GRANT ALL ON TABLE public.appliances TO service_role;
  END IF;
END
$$;

COMMIT;
