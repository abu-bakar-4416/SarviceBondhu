# ServiceBondhu — PostgreSQL Database Schema

> **Source of Truth Migrations:** [supabase/migrations/](file:///home/abubakar/meramot/supabase/migrations) (`0001`–`0010`)  
> **Architecture Blueprint:** [DATABASE_DESIGN.md](file:///home/abubakar/meramot/docs/DATABASE_DESIGN.md)  
> **TypeScript Contract:** [database.types.ts](file:///home/abubakar/meramot/src/types/database.types.ts)

---

## 1. Schema Overview & PostgreSQL Standards

- **Target Engine:** Supabase Managed PostgreSQL (`15 / 16 / 17+`).
- **Schemas:**
  - `public` — Exposed application tables, `v_job_financial_summary` view, and client-callable RPCs.
  - `private` — Non-exposed schema for UUIDv7, `Asia/Dhaka` date helpers, trigger guards, audit writers, RLS helper predicates, and financial row-locking helpers.
  - `extensions` — Houses `pgcrypto` and `pg_trgm`.
- **Primary Key Strategy:**
  - `users.id`: `uuid` referencing `auth.users(id)` (`ON DELETE RESTRICT`).
  - Core business entities: Time-ordered RFC 9562 UUIDv7 via `private.generate_uuid_v7()`.
  - High-volume append-only logs (`otp_verifications`, `job_technician_history`, `job_status_history`, `job_work_notes`, `bill_correction_history`, `audit_logs`): `bigint GENERATED ALWAYS AS IDENTITY`.
- **Data Type Conventions:**
  - Monetary amounts (BDT `৳`): `numeric(12, 2)` (no floating-point types).
  - Event timestamps: `timestamptz` (stored in UTC).
  - Calendar dates (`payment_date`, `refund_date`, `installation_date`, `warranty_expiry_date`): `date` validated against `private.bdt_today()` (`Asia/Dhaka`).
  - Status & category columns: `text` + `CHECK` constraints rather than rigid Postgres `ENUM` types.

---

## 2. Table Catalog (21 Tables + 1 Derived View)

### Identity, Tenancy & Staff (`0002_users_otp_organizations_and_members.sql`)
| Table | PK | Key Columns & Constraints | Purpose |
|---|---|---|---|
| `public.users` | `id (uuid)` | `UNIQUE(mobile_number)`, `mobile_number ~ '^01[3-9][0-9]{8}$'`, `is_platform_super_admin`, `status IN ('active','locked','suspended')` | Central user profile mapped 1:1 to `auth.users`. |
| `public.otp_verifications` | `id (bigint)` | `purpose IN ('owner_registration','staff_invitation','password_reset')`, `otp_hash`, `attempts <= max_attempts`, `expires_at > created_at` | Short-lived hashed OTP tracking (never accessible to `anon`/`authenticated`). |
| `public.organizations` | `id (uuid)` | `name`, `phone`, `status IN ('active','suspended','deactivated')`, `subscription_plan`, `subscription_status`, `created_via` | Independent multi-tenant service shop records. |
| `public.organization_counters` | `organization_id (uuid)` | `last_job_sequence >= 0` | Atomic per-shop sequential `job_number` counter (`#JOB-1001`…) without locking `organizations`. |
| `public.organization_members` | `id (uuid)` | `UNIQUE(organization_id, user_id)`, `UNIQUE(organization_id, id)`, `role IN ('owner','manager','technician')`, `can_collect_payment`, `status IN ('active','suspended','deactivated')`, `specialization text[]` | Shop membership, shop-specific role, technician payment permission, and staff lifecycle. |
| `public.staff_invitations` | `id (uuid)` | Partial `UNIQUE(organization_id, mobile_number) WHERE status='pending'`, `target_role IN ('manager','technician')`, `status IN ('pending','accepted','expired','cancelled')` | Pending and historical staff OTP invitations. |

### Customers & Appliances (`0003_customers_and_appliances.sql`)
| Table | PK | Key Columns & Constraints | Purpose |
|---|---|---|---|
| `public.customers` | `id (uuid)` | `UNIQUE(organization_id, id)`, `normalized_mobile ~ '^01[3-9][0-9]{8}$'` (**non-unique**), `status IN ('active','archived')`, `pg_trgm` GIN indexes | Shop-scoped customers; duplicate mobiles allowed with warning; hard delete prohibited. |
| `public.appliances` | `id (uuid)` | `UNIQUE(organization_id, id)`, Composite FK `(organization_id, customer_id)`, `appliance_type` check, `warranty_expiry_date >= installation_date` | Registered appliances per customer within the same shop. |

### Service Jobs & Histories (`0004_service_jobs_technicians_and_history.sql`)
| Table | PK | Key Columns & Constraints | Purpose |
|---|---|---|---|
| `public.service_jobs` | `id (uuid)` | `UNIQUE(organization_id, job_number)`, `UNIQUE(organization_id, id)`, Composite FKs to `customers` & `appliances`, 6 statuses (`Pending`, `Assigned`, `In Progress`, `On Hold`, `Completed`, `Cancelled`), `On Hold`/`Cancelled` reason checks | Core service ticket lifecycle with terminal state and archived-customer guards. |
| `public.job_technicians` | `id (uuid)` | `UNIQUE(job_id, member_id)`, Partial `UNIQUE(job_id) WHERE assignment_role='primary'`, deferred primary-replacement trigger | Active Primary (max 1) and Supporting (0..N) technician assignments. |
| `public.job_technician_history` | `id (bigint)` | `action IN ('assigned','promoted_to_primary','demoted_to_supporting','unassigned','reassigned_on_deactivation')`, append-only trigger | Immutable technician assignment audit history. |
| `public.job_status_history` | `id (bigint)` | `from_status`, `to_status`, `reason_code`, `reason_note`, `is_workflow_exception`, append-only trigger | Immutable job status transition log. |
| `public.job_work_notes` | `id (bigint)` | `note` non-empty, append-only trigger | Field and coordinator work updates per job. |

### Billing, Payments, Corrections & Refunds (`0005_billing_payments_corrections_and_refunds.sql`)
| Table / View | PK | Key Columns & Constraints | Purpose |
|---|---|---|---|
| `public.job_bills` | `id (uuid)` | `UNIQUE(job_id)`, `UNIQUE(organization_id, job_id, id)`, `bill_type IN ('simple','detailed')`, `fixed_discount <= service_charge + parts_cost`, formula `CHECK`s | Single bill per job (`Simple` or `Detailed`). |
| `public.bill_correction_requests` | `id (uuid)` | Partial `UNIQUE(bill_id) WHERE status='pending'`, Composite FK to `job_bills`, `status IN ('pending','approved','rejected')` | Manager-submitted bill amendment requests awaiting Owner review. |
| `public.bill_correction_history` | `id (bigint)` | `old_bill_snapshot jsonb`, `new_bill_snapshot jsonb`, `reason`, append-only trigger | Immutable old/new bill snapshot history. |
| `public.payments` | `id (uuid)` | `UNIQUE(organization_id, job_id, id)`, Partial `UNIQUE(organization_id, idempotency_key)`, `amount > 0`, 5 methods, digital Txn/Ref check, `status IN ('valid','voided')`, BDT future-date & immutability triggers | Advance, partial, and full payment ledger. Voided payments remain in audit history and are excluded from totals. |
| `public.payment_correction_requests` | `id (uuid)` | Partial `UNIQUE(payment_id) WHERE status='pending'`, Composite FK to `payments` | Manager payment correction requests awaiting Owner review/void. |
| `public.refunds` | `id (uuid)` | Partial `UNIQUE(organization_id, idempotency_key)`, `refund_trigger IN ('job_cancelled','no_charge','bill_correction_excess')`, `status IN ('pending_approval','approved','rejected')`, post-decision immutability trigger | Owner-approved refund ledger. |
| `public.v_job_financial_summary` | *(View)* | `WITH (security_invoker = true)`, Cartesian-safe CTEs for valid payments & approved refunds | Authoritative `total_paid`, `total_refunded`, `net_paid`, `due_amount`, `refundable_amount`, and `job_payment_status`. |

### Governance & Audit (`0006_support_access_and_audit_logs.sql`)
| Table | PK | Key Columns & Constraints | Purpose |
|---|---|---|---|
| `public.support_access_sessions` | `id (uuid)` | `UNIQUE(organization_id, id)`, Partial `UNIQUE(organization_id) WHERE status='active'`, `expires_at <= starts_at + interval '60 minutes'`, Owner-only consent trigger | Time-bound (max 60 min), Read-only Super Admin Support Access sessions. |
| `public.audit_logs` | `id (bigint)` | `actor_role IN ('super_admin','owner','manager','technician','system')`, secret-key JSONB rejection check, append-only trigger | Immutable central audit log across shop and platform actions. |

---

## 3. Financial Integrity Rules Enforced at Database Level

1. **Bill Consistency (`job_bills`):** `CHECK` constraints enforce `final_bill = total_amount` for `simple` bills and `final_bill = (service_charge + parts_cost) - fixed_discount` with `fixed_discount <= subtotal` for `detailed` bills.
2. **Valid vs. Voided Payments (`payments` & `v_job_financial_summary`):** Only `status = 'valid'` payments contribute to `total_paid`. Voided payments require `voided_by_member_id`, `voided_at`, and non-empty `void_reason`, and cannot be modified afterwards.
3. **Due & Refundable Calculation:**
   - `Net Paid = Total Paid (valid) - Total Refunded (approved)`
   - `Due Amount = GREATEST(Effective Final Bill - Net Paid, 0)`
   - `Refundable Amount = GREATEST(Net Paid, 0)` when `Cancelled`, or `GREATEST(Net Paid - Effective Final Bill, 0)` when billed.
4. **No Charge & Cancelled Guards:** `guard_payments_before_insert()` rejects payments on `Cancelled` jobs, and `rpc_record_payment` / `private.lock_job_financial_state()` serialize concurrent writes with `FOR UPDATE` on `service_jobs` to block overpayments and payments on `No Charge` (`final_bill = 0`) jobs.
5. **No Hard Deletes:** Every core business, financial, and audit table enforces `private.prevent_hard_delete()` or `private.prevent_append_only_mutation()` triggers and revokes `DELETE` from `authenticated`.
