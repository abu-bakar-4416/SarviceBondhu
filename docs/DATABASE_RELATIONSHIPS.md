# ServiceBondhu — Database Relationships & Multi-Tenant Integrity

> **Schema Reference:** [DATABASE_SCHEMA.md](file:///home/abubakar/meramot/docs/DATABASE_SCHEMA.md)  
> **Migrations:** [0002](file:///home/abubakar/meramot/supabase/migrations/0002_users_otp_organizations_and_members.sql) · [0003](file:///home/abubakar/meramot/supabase/migrations/0003_customers_and_appliances.sql) · [0004](file:///home/abubakar/meramot/supabase/migrations/0004_service_jobs_technicians_and_history.sql) · [0005](file:///home/abubakar/meramot/supabase/migrations/0005_billing_payments_corrections_and_refunds.sql) · [0006](file:///home/abubakar/meramot/supabase/migrations/0006_support_access_and_audit_logs.sql)

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERS : "1:N multi-shop memberships"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "1:N staff & owners"
    ORGANIZATIONS ||--|| ORGANIZATION_COUNTERS : "1:1 job_number sequence"
    ORGANIZATIONS ||--o{ STAFF_INVITATIONS : "1:N staff invites"
    ORGANIZATIONS ||--o{ SUPPORT_ACCESS_SESSIONS : "1:N support requests"
    USERS ||--o{ SUPPORT_ACCESS_SESSIONS : "1:N super admin"

    ORGANIZATIONS ||--o{ CUSTOMERS : "1:N tenant customers"
    CUSTOMERS ||--o{ APPLIANCES : "1:N registered units"
    CUSTOMERS ||--o{ SERVICE_JOBS : "1:N service tickets"
    APPLIANCES ||--o{ SERVICE_JOBS : "1:N appliance jobs"
    SERVICE_JOBS ||--o{ SERVICE_JOBS : "1:N follow_up_of_job_id"

    SERVICE_JOBS ||--o{ JOB_TECHNICIANS : "1:N active assignments"
    ORGANIZATION_MEMBERS ||--o{ JOB_TECHNICIANS : "1:N assigned member"
    SERVICE_JOBS ||--o{ JOB_TECHNICIAN_HISTORY : "1:N assignment audit"
    SERVICE_JOBS ||--o{ JOB_STATUS_HISTORY : "1:N status audit"
    SERVICE_JOBS ||--o{ JOB_WORK_NOTES : "1:N work updates"

    SERVICE_JOBS ||--o| JOB_BILLS : "1:0..1 single bill"
    JOB_BILLS ||--o{ BILL_CORRECTION_REQUESTS : "1:N amendment requests"
    JOB_BILLS ||--o{ BILL_CORRECTION_HISTORY : "1:N old/new snapshots"

    SERVICE_JOBS ||--o{ PAYMENTS : "1:N valid/voided payments"
    JOB_BILLS o|--o{ PAYMENTS : "0..1:N linked bill_id"
    PAYMENTS ||--o{ PAYMENT_CORRECTION_REQUESTS : "1:N correction requests"

    SERVICE_JOBS ||--o{ REFUNDS : "1:N refund ledger"
    PAYMENTS o|--o{ REFUNDS : "0..1:N optional payment ref"
    ORGANIZATIONS ||--o{ AUDIT_LOGS : "1:N immutable audit trail"
```

---

## 2. Core Relationship Rules

1. **Users ↔ Organizations (`organization_members` — Many-to-Many):**
   - A single `users` record (central mobile identity mapped to `auth.users`) can belong to multiple `organizations`.
   - `UNIQUE (organization_id, user_id)` guarantees one membership per user per shop, with shop-isolated `role` (`owner`, `manager`, `technician`), `can_collect_payment`, and `status` (`active`, `suspended`, `deactivated`).
   - `users.is_platform_super_admin` is completely separate from `organization_members` shop roles.
2. **Customers ↔ Appliances (`1:N`):**
   - Each `appliances` row belongs to one `customers` row via composite FK `(organization_id, customer_id) → customers(organization_id, id)`.
   - `customers` allows duplicate mobile numbers within a shop (indexed via `idx_customers_org_normalized_mobile`, non-unique).
3. **Customers & Appliances ↔ Service Jobs (`1:N`):**
   - `service_jobs` links to both `customers` and `appliances` with composite FKs `(organization_id, customer_id)` and `(organization_id, appliance_id)`.
   - `guard_service_jobs_before_insert()` blocks creating jobs for `archived` customers and ensures `appliances.customer_id = service_jobs.customer_id`.
   - `follow_up_of_job_id` self-references `service_jobs(organization_id, id)` for repeat work after terminal `Completed` or `Cancelled` jobs.
4. **Service Jobs ↔ Technicians (`job_technicians` — Many-to-Many):**
   - Partial unique index `uidx_job_technicians_primary_per_job` enforces at most **1 `primary`** technician per job.
   - Deferred constraint trigger `trg_job_technicians_require_primary` blocks removing the Primary technician while any `supporting` technician remains assigned.
5. **Service Jobs ↔ Bills, Payments & Refunds:**
   - `job_bills` has `UNIQUE (job_id)` (`1:0..1` per job).
   - `payments` links to `service_jobs` via `(organization_id, job_id)` and optionally to `job_bills` (`bill_id` is nullable for advance payments taken before billing, and protected by `(organization_id, job_id, bill_id)` composite FK once linked).
   - `refunds` links to `service_jobs` (`(organization_id, job_id)`), and optionally to `job_bills` and `payments` within the same `(organization_id, job_id)` boundary.

---

## 3. Multi-Tenant Cross-Shop Isolation & Delete Policy

- **Composite Foreign Key Pattern:** Parent tables expose `UNIQUE (organization_id, id)` (and `UNIQUE (organization_id, job_id, id)` on `job_bills` and `payments`). Child tables reference both `organization_id` and the parent `id` together, making cross-tenant references impossible even inside privileged code.
- **Strict `ON DELETE RESTRICT` Policy:** Every foreign key across all 21 tables uses `ON DELETE RESTRICT`, paired with `private.prevent_hard_delete()` / `private.prevent_append_only_mutation()` triggers so financial, customer, job, and audit records are archived, deactivated, or voided rather than deleted.
