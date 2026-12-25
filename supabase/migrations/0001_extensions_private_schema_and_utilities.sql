-- ============================================================================
-- ServiceBondhu — Phase 1: Foundation SQL Migration
-- File: 0001_extensions_private_schema_and_utilities.sql
-- Source of Truth: docs/DATABASE_DESIGN.md, docs/MIGRATION_PLAN.md
-- Target: Supabase Managed PostgreSQL (15 / 16 / 17+)
--
-- Scope (Phase 1 ONLY):
--   1. extensions schema + pgcrypto & pg_trgm extensions
--   2. non-exposed private schema + least-privilege schema/default permissions
--   3. private.generate_uuid_v7() (RFC 9562 compliant, pure PL/pgSQL)
--   4. private.bdt_today() (Asia/Dhaka local calendar date)
--   5. Common trigger functions:
--        - private.set_updated_at()
--        - private.prevent_hard_delete()
--        - private.prevent_append_only_mutation()
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Extensions & Non-Exposed Schemas
-- ----------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS private;

-- Install required extensions into the dedicated extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Lock down private schema so it is never publicly usable
REVOKE ALL ON SCHEMA private FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON SCHEMA private FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- authenticated needs USAGE on private/extensions ONLY to invoke explicitly
    -- granted functions (e.g. UUIDv7 defaults and Phase 7 RLS helpers).
    -- private is NOT exposed via PostgREST db_schemas.
    GRANT USAGE ON SCHEMA private TO authenticated;
    GRANT USAGE ON SCHEMA extensions TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT USAGE ON SCHEMA private TO service_role;
    GRANT USAGE ON SCHEMA extensions TO service_role;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA private TO postgres;
GRANT USAGE ON SCHEMA extensions TO postgres;

-- Ensure future functions created in private do not inherit default PUBLIC EXECUTE
ALTER DEFAULT PRIVILEGES IN SCHEMA private
  REVOKE ALL ON FUNCTIONS FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    ALTER DEFAULT PRIVILEGES IN SCHEMA private
      REVOKE ALL ON FUNCTIONS FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    ALTER DEFAULT PRIVILEGES IN SCHEMA private
      REVOKE ALL ON FUNCTIONS FROM authenticated;
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 2. RFC 9562 UUIDv7 Generator (PostgreSQL 15-17 Compatible, Pure PL/pgSQL)
-- ----------------------------------------------------------------------------
-- Layout (16 bytes / 128 bits):
--   Bytes 0..5  (48 bits): Unix Epoch timestamp in milliseconds (big-endian)
--   Byte  6     ( 8 bits): version 0b0111 (high 4 bits) + rand_a[0..3] (low 4)
--   Byte  7     ( 8 bits): rand_a[4..11]
--   Byte  8     ( 8 bits): variant 0b10 (high 2 bits) + rand_b[0..5] (low 6)
--   Bytes 9..15 (56 bits): rand_b[6..61]
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.generate_uuid_v7()
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_unix_ms    bigint;
  v_uuid_bytes bytea;
BEGIN
  -- Extract exact integer milliseconds since Unix epoch using numeric arithmetic
  v_unix_ms := pg_catalog.floor(
    EXTRACT(epoch FROM pg_catalog.clock_timestamp()) * 1000
  )::bigint;

  -- Take lower 6 bytes (48-bit big-endian ms) from 8-byte int8send + 10 CSPRNG bytes
  v_uuid_bytes :=
    SUBSTRING(pg_catalog.int8send(v_unix_ms) FROM 3 FOR 6)
    || extensions.gen_random_bytes(10);

  -- Set RFC 9562 version = 7 (0111xxxx -> 0x70 = 112, keep low 4 bits via & 15)
  v_uuid_bytes := pg_catalog.set_byte(
    v_uuid_bytes,
    6,
    (pg_catalog.get_byte(v_uuid_bytes, 6) & 15) | 112
  );

  -- Set RFC 9562 variant = 10xx (10xxxxxx -> 0x80 = 128, keep low 6 bits via & 63)
  v_uuid_bytes := pg_catalog.set_byte(
    v_uuid_bytes,
    8,
    (pg_catalog.get_byte(v_uuid_bytes, 8) & 63) | 128
  );

  RETURN pg_catalog.encode(v_uuid_bytes, 'hex')::uuid;
END;
$$;

COMMENT ON FUNCTION private.generate_uuid_v7() IS
  'Generates RFC 9562 compliant time-ordered UUIDv7 using clock_timestamp() and pgcrypto gen_random_bytes() for PG 15-17 compatibility.';

-- ----------------------------------------------------------------------------
-- 3. Bangladesh Local Calendar Date Utility (Asia/Dhaka, UTC+6)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.bdt_today()
RETURNS date
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT (pg_catalog.now() AT TIME ZONE 'Asia/Dhaka')::date;
$$;

COMMENT ON FUNCTION private.bdt_today() IS
  'Returns the current calendar date in Asia/Dhaka (UTC+6) independent of the database session timezone.';

-- ----------------------------------------------------------------------------
-- 4. Common Trigger Functions
-- ----------------------------------------------------------------------------

-- 4a. Automatically update updated_at column on row modification
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := pg_catalog.now();
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION private.set_updated_at() IS
  'BEFORE UPDATE trigger function that refreshes NEW.updated_at to the current transaction UTC timestamp.';

-- 4b. Prevent hard deletion on protected business and financial tables
CREATE OR REPLACE FUNCTION private.prevent_hard_delete()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION
    'Hard delete is prohibited on %.%. Use archive, deactivate, or void/reverse workflows instead.',
    TG_TABLE_SCHEMA,
    TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

COMMENT ON FUNCTION private.prevent_hard_delete() IS
  'BEFORE DELETE trigger function enforcing the zero-hard-delete policy across core business and financial tables.';

-- 4c. Enforce strict append-only immutability on audit and history tables
CREATE OR REPLACE FUNCTION private.prevent_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    RAISE EXCEPTION
      'Table %.% is append-only; % operations are strictly prohibited.',
      TG_TABLE_SCHEMA,
      TG_TABLE_NAME,
      TG_OP
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION private.prevent_append_only_mutation() IS
  'BEFORE UPDATE OR DELETE trigger function enforcing immutability on audit_logs and history tables.';

-- ----------------------------------------------------------------------------
-- 5. Least-Privilege Function Execution Permissions
-- ----------------------------------------------------------------------------

-- Revoke default PUBLIC execute on every Phase 1 function
REVOKE ALL ON FUNCTION private.generate_uuid_v7() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.bdt_today() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.prevent_hard_delete() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.prevent_append_only_mutation() FROM PUBLIC;

-- Explicitly grant minimum required execution permissions
GRANT EXECUTE ON FUNCTION private.generate_uuid_v7() TO postgres;
GRANT EXECUTE ON FUNCTION private.bdt_today() TO postgres;
GRANT EXECUTE ON FUNCTION private.set_updated_at() TO postgres;
GRANT EXECUTE ON FUNCTION private.prevent_hard_delete() TO postgres;
GRANT EXECUTE ON FUNCTION private.prevent_append_only_mutation() TO postgres;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION private.generate_uuid_v7() FROM anon;
    REVOKE ALL ON FUNCTION private.bdt_today() FROM anon;
    REVOKE ALL ON FUNCTION private.set_updated_at() FROM anon;
    REVOKE ALL ON FUNCTION private.prevent_hard_delete() FROM anon;
    REVOKE ALL ON FUNCTION private.prevent_append_only_mutation() FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- authenticated may invoke UUIDv7 (table defaults) and bdt_today (date validation)
    GRANT EXECUTE ON FUNCTION private.generate_uuid_v7() TO authenticated;
    GRANT EXECUTE ON FUNCTION private.bdt_today() TO authenticated;
    -- Trigger functions do not require caller EXECUTE at trigger fire time
    REVOKE ALL ON FUNCTION private.set_updated_at() FROM authenticated;
    REVOKE ALL ON FUNCTION private.prevent_hard_delete() FROM authenticated;
    REVOKE ALL ON FUNCTION private.prevent_append_only_mutation() FROM authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION private.generate_uuid_v7() TO service_role;
    GRANT EXECUTE ON FUNCTION private.bdt_today() TO service_role;
    GRANT EXECUTE ON FUNCTION private.set_updated_at() TO service_role;
    GRANT EXECUTE ON FUNCTION private.prevent_hard_delete() TO service_role;
    GRANT EXECUTE ON FUNCTION private.prevent_append_only_mutation() TO service_role;
  END IF;
END
$$;

COMMIT;
