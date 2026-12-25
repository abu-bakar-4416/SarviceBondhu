# ServiceBondhu — Backend Architecture

> **Migrations:** [supabase/migrations/](file:///home/abubakar/meramot/supabase/migrations) (`0001`–`0010`)  
> **Frontend Client:** [supabaseClient.ts](file:///home/abubakar/meramot/src/services/supabaseClient.ts)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)

---

## 1. Architectural Overview

ServiceBondhu uses a **Database-First Multi-Tenant Architecture** powered by Supabase Managed PostgreSQL:

1. **Multi-Tenant Isolation:** Every shop-owned table carries `organization_id` and Composite Foreign Keys `(organization_id, parent_id)` so records from different shops can never be linked.
2. **Row-Level Security (RLS) + Trusted RPCs:**
   - Direct PostgREST `INSERT`, `UPDATE`, and `DELETE` privileges are revoked from `authenticated` on sensitive operational and financial tables (`0002`–`0006` and `0007`).
   - Reads (`SELECT`) flow through RLS policies in `0007_rls_helpers_and_policies.sql` using non-recursive `private` schema `SECURITY DEFINER` predicates (`SET search_path = ''`, `(SELECT auth.uid())`).
   - Mutations execute atomically inside `SECURITY DEFINER` PostgreSQL RPCs (`0008`–`0010`) that verify `auth.uid()`, active shop status, active membership, role authorization, business invariants, and write immutable `audit_logs` via `private.write_audit_log()`.
3. **Platform Super Admin Separation:**
   - Platform-level privileges live on `users.is_platform_super_admin` (never inside `organization_members`).
   - Super Admins have zero direct `SELECT` access to tenant customer, job, or financial tables; diagnostic access flows through `rpc_audited_support_read()` after explicit Owner approval on `support_access_sessions` (max 60 minutes, Read-only).

---

## 2. Migration Execution Layers (`0001`–`0010`)

| Migration | Layer | Responsibility |
|---|---|---|
| `0001` | Foundation | `extensions` (`pgcrypto`, `pg_trgm`), `private` schema, `generate_uuid_v7()`, `bdt_today()`, `set_updated_at()`, `prevent_hard_delete()`, `prevent_append_only_mutation()`. |
| `0002` | Tenancy & Identity | `users`, `otp_verifications`, `organizations`, `organization_counters`, `organization_members`, `staff_invitations`. |
| `0003` | CRM & Assets | `customers` (duplicate mobile allowed, archive/reactivate), `appliances` (tenant-safe composite FK). |
| `0004` | Field Operations | `service_jobs`, `job_technicians` (1 Primary + 0..N Supporting), `job_technician_history`, `job_status_history`, `job_work_notes`. |
| `0005` | Financial Ledger | `job_bills`, `bill_correction_requests`, `bill_correction_history`, `payments`, `payment_correction_requests`, `refunds`, `v_job_financial_summary`, `private.lock_job_financial_state()`. |
| `0006` | Governance & Audit | `support_access_sessions`, `audit_logs`, `private.write_audit_log()`, `private.assert_active_support_session()`. |
| `0007` | Security (RLS) | `private` RLS helper functions and Row-Level Security policies on all 21 tables + `v_job_financial_summary`. |
| `0008` | Auth & Staff RPCs | Server-only OTP RPCs (`service_role`), shop registration/status, staff invite/lifecycle, technician payment permission, support access RPCs. |
| `0009` | Operational RPCs | Customer/Appliance CRUD & archive, atomic sequential job creation, Primary Replacement assignment, job status transitions, work notes. |
| `0010` | Financial RPCs | Concurrency-locked billing, payment recording, correction requests/approvals, Owner void/reverse, and refund workflows. |

---

## 3. Concurrency & Financial Safety

- **Uniform Lock Ordering (Deadlock Prevention):** All financial RPCs (`0010`) acquire `FOR UPDATE` on `public.service_jobs` first via `private.lock_job_financial_state(p_organization_id, p_job_id)`, then read/lock `job_bills` → `payments` → `correction_requests` → `refunds`.
- **Idempotency Keys:** `payments` and `refunds` carry partial unique indexes on `(organization_id, idempotency_key)` to prevent duplicate writes during unstable mobile network retries.
- **Timezone-Safe Validation:** `payments.payment_date` and `refunds.refund_date` are checked against `private.bdt_today()` (`Asia/Dhaka`, UTC+6) in `BEFORE INSERT OR UPDATE` triggers and RPCs, preventing future-dated entries even around UTC midnight.

---

## 4. Frontend Client Boundary (Current Phase)

- **Client Configuration:** [supabaseClient.ts](file:///home/abubakar/meramot/src/services/supabaseClient.ts) reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY`).
- **Key Isolation:** Only the public anon/publishable key is used in browser code. `service_role` keys are restricted to future Edge Functions and server scripts.
- **Graceful Local Preview:** When `.env.local` is not configured, `isSupabaseConfigured` is `false` and `supabase` is `null`, keeping all 8 completed mock-data frontend modules functional without errors.

---

## 5. Local PostgreSQL Validation Results & SQL Fixes

Validated against local **PostgreSQL 17.12** via **Supabase CLI `3.8.0`** (`supabase db reset` + transactional/multi-session `psql` suites):

- **Applied SQL Fixes (PostgreSQL 17 compatibility):**
  - `0001`: Replaced invalid schema-qualified SQL keyword syntax `pg_catalog.extract(...)` and `pg_catalog.substring(... FROM ... FOR ...)` inside `private.generate_uuid_v7()` with standard `EXTRACT(...)` and `SUBSTRING(... FROM ... FOR ...)`.
  - `0005`: Removed a stray trailing comma before `USING ERRCODE = '42501'` in `private.guard_payments_before_update()`.
  - `0008`, `0009`, `0010`: Replaced `pg_catalog.trim(...)` with `pg_catalog.btrim(...)` (`trim()` is SQL parser syntax rather than a schema-qualified `pg_catalog` function under `SET search_path = ''`).
- **Schema & Security Verification:**
  - All `0001`–`0010` migrations applied cleanly and reset idempotently (`supabase db advisors` reported 0 issues).
  - Verified all `21` `public` tables (RLS enabled), `public.v_job_financial_summary` (`security_invoker=true`), `74` validated foreign keys, `12` unique constraints, `126` `public` indexes, all `55` `SECURITY DEFINER` functions with `search_path=""`, and `41` triggers (`prevent_hard_delete`, `prevent_append_only_mutation`, `set_updated_at`, and guard triggers).
  - Runtime tests verified cross-organization RLS & RPC isolation, `anon` and `authenticated` direct-write rejections (`42501`), `No Charge` payment prevention, overpayment blocking (`23514`), two-session `FOR UPDATE` payment locking via `private.lock_job_financial_state()`, and append-only `audit_logs` immutability.
- **Remaining Security & Integration Limitations:**
  - Frontend Login / Registration / Invite Acceptance UI (`Phase 3`) and frontend RPC/Supabase data wiring are not implemented yet.
  - External production SMS aggregator provider selection and production Edge Function secrets (`OTP_PROOF_SECRET`, `SMS_GATEWAY_*`) remain intentionally unconfigured (local dev uses provider-independent `console`/`webhook` adapter).
  - Only core database/Auth/PostgREST/Kong/Edge-Runtime services were used locally; Studio, Storage, Realtime, and Mailpit were excluded during local validation.
  - Multi-role workflows beyond Owner/Technician onboarding & auth flows (e.g., Manager approval flows and Super Admin `rpc_audited_support_read` end-to-end HTTP flows) remain verified structurally via schema/grant/advisor inspection rather than live browser sessions.

> For Phase 2 Authentication Edge Functions and SMS Adapter details, see [AUTH_BACKEND.md](file:///home/abubakar/meramot/docs/AUTH_BACKEND.md).
