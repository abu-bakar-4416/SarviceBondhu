# ServiceBondhu — SQL Migration Implementation Plan

> **সংস্করণ:** v1.0 (Implementation Roadmap — Pre-SQL Blueprint)  
> **Database Architecture Source of Truth:** [DATABASE_DESIGN.md](file:///home/abubakar/meramot/docs/DATABASE_DESIGN.md)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)  
> **গুরুত্বপূর্ণ সীমাবদ্ধতা:** এটি একটি SQL Migration বাস্তবায়ন পরিকল্পনা। এই নথিতে কোনো `.sql` মাইগ্রেশন ফাইল বা DDL কোড তৈরি করা হয়নি।

---

## ১. পরিকল্পনা ও মাইগ্রেশন নীতিমালা (Migration Governance & Idempotency)

1. **Zero Business Rule Drift:** কোনো Phase-এ [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md) বা [DATABASE_DESIGN.md](file:///home/abubakar/meramot/docs/DATABASE_DESIGN.md)-এর কোনো নিয়ম পরিবর্তন করা হবে না।
2. **Idempotency ও পুনঃচালনাযোগ্যতা (Re-runnability):**
   - প্রতিটি Migration ফাইল একটি Transaction-এর ভেতরে চলবে যাতে আংশিক ব্যর্থতায় স্বয়ংক্রিয়ভাবে Rollback হয়।
   - Schema, Extension, Table এবং Index তৈরিতে `IF NOT EXISTS` নীতি অনুসরণ করা হবে।
   - Function এবং View-এর জন্য `CREATE OR REPLACE` এবং Trigger/RLS Policy-র জন্য পূর্ববর্তী অবজেক্ট থাকলে নিরাপদ Replace/Drop-before-Create প্যাটার্ন অনুসরণ করা হবে, যাতে একই Migration পুনরায় চালালে Duplicate Object Error বা Data Corruption না হয়।
3. **RLS ছাড়া কোনো Phase সম্পূর্ণ নয়:** টেবিল তৈরির পর সংশ্লিষ্ট Phase-এ (এবং Phase 7-এ পূর্ণাঙ্গভাবে) RLS চালু ও রোল-ভিত্তিক টেস্ট পাস করা বাধ্যতামূলক।
4. **Hard Delete নিষেধাজ্ঞা:** Financial (`job_bills`, `payments`, `refunds`), Customer ও Audit/History টেবিলে কোনো `DELETE` অনুমোদিত থাকবে না।
5. **Service Role Key নিরাপত্তা:** `service_role` Key কেবল Supabase Edge Functions / সার্ভার পরিবেশে থাকবে; Frontend ক্লায়েন্টে কেবল `anon`/publishable key ব্যবহৃত হবে।

---

## ২. Supabase Managed PostgreSQL Compatibility যাচাই

| বিষয় | Supabase (PG 15 / 16 / 17) বাস্তবতা | বাস্তবায়ন সিদ্ধান্ত |
|---|---|---|
| **UUIDv7 Support** | Core PostgreSQL-এ Native `uuidv7()` কেবল PG 18-এ যুক্ত হয়েছে; PG 15–17-এ এটি Native নয় এবং `pg_uuidv7` সব হোস্টেড প্রজেক্টে প্রি-ইনস্টল নাও থাকতে পারে। | এক্সটারনাল সি-এক্সটেনশনের ওপর নির্ভর না করে `private` স্কিমায় **Pure PL/pgSQL RFC 9562 UUIDv7** ফাংশন তৈরি করা হবে (`clock_timestamp()` + `extensions.gen_random_bytes(10)`)। `users.id` Supabase Auth `auth.users.id` (`uuid`) মেনে চলবে। |
| **Extensions Schema** | Supabase-এ এক্সটেনশনগুলো `public`-এর বদলে `extensions` স্কিমায় ইনস্টল করা হয়। | `pgcrypto` (UUIDv7 ও OTP হ্যাশিংয়ের জন্য) এবং `pg_trgm` (Customer নাম/মোবাইল সার্চের জন্য) `extensions` স্কিমায় ইনস্টল করা হবে। |
| **Non-Exposed `private` Schema** | PostgREST API ডিফল্টভাবে কেবল `public` স্কিমা প্রকাশ করে। | RLS হেল্পার ও ইউটিলিটি ফাংশনগুলো `private` স্কিমায় রাখা হবে যাতে API-তে সরাসরি উন্মুক্ত না হয়। |
| **Timezone (`CURRENT_DATE` Trap)** | Supabase সার্ভার `UTC`-তে চলে এবং `CURRENT_DATE` `IMMUTABLE` নয় (স্ট্যাটিক `CHECK`-এ ব্যবহার অবৈধ)। | স্ট্যাটিক `CHECK`-এ `CURRENT_DATE` ব্যবহার না করে `private.bdt_today()` (`(now() AT TIME ZONE 'Asia/Dhaka')::date`) ভিত্তিক `BEFORE` ট্রিগার ও RPC যাচাই ব্যবহার হবে। |
| **Connection Pooling (Supavisor)** | Transaction Mode পুলিংয়ে session-level `SET` বা temp tables দীর্ঘমেয়াদি সমস্যা তৈরি করে। | সব RPC ও RLS ফাংশন stateless হবে (`auth.uid()` ও explicit parameter নির্ভর, কোনো session-state নির্ভরতা ছাড়া)। |

---

## ৩. Core Technical Dependency Graph

```text
[Phase 1: Extensions, private schema, UUIDv7 (pgcrypto), Timezone & Immutability Triggers]
   │
   ▼
[Phase 2: users (auth.users), otp_verifications, organizations, organization_counters, organization_members, staff_invitations]
   │
   ├──────────────────────────────────────────┐
   ▼                                          ▼
[Phase 3: customers & appliances]     [Phase 6: support_access_sessions & audit_logs]
   │
   ▼
[Phase 4: service_jobs, job_technicians, job_technician_history, job_status_history, job_work_notes]
   │
   ▼
[Phase 5: job_bills, bill_correction_requests/history, payments, payment_correction_requests, refunds, v_job_financial_summary]
   │
   ▼
[Phase 7: private SECURITY DEFINER RLS Helpers + Enable RLS & Policies on all 21 Tables]
   │
   ├──────────────────────────────────────────┐
   ▼                                          ▼
[Phase 8: Auth, Shop, Staff & Support RPCs]  [Phase 9: Customer, Job & Technician Assignment RPCs]
   │                                          │
   └──────────────────┬───────────────────────┘
                      ▼
       [Phase 10: Financial RPCs (Billing, Payment, Correction, Refund) & Row Locking]
```

### বিশেষ প্রযুক্তিগত নির্ভরতা স্পষ্টীকরণ
1. **`pgcrypto` → `UUIDv7` → কোর টেবিলসমূহ:** `private.generate_uuid_v7()` তৈরি করতে `extensions.gen_random_bytes()` প্রয়োজন (অর্থাৎ `pgcrypto` অবশ্যই Phase 1-এ সবার আগে থাকতে হবে)। এরপর Phase 2–6-এর সব টেবিলের `DEFAULT` হিসেবে এটি ব্যবহৃত হবে।
2. **Composite Foreign Keys → Target `UNIQUE` Constraints:**
   - `appliances` ও `service_jobs`-এ `(organization_id, customer_id)` Composite FK দিতে হলে `customers`-এ `UNIQUE (organization_id, id)` থাকতে হবে।
   - `service_jobs`-এ `(organization_id, appliance_id)` Composite FK দিতে হলে `appliances`-এ `UNIQUE (organization_id, id)` থাকতে হবে।
   - `job_bills`, `payments`, `refunds` ও Correction Request টেবিলগুলোতে `(organization_id, job_id)` এবং `(organization_id, job_id, bill_id/payment_id)` Composite FK দিতে হলে যথাক্রমে `service_jobs`-এ `UNIQUE (organization_id, id)`, `job_bills`-এ `UNIQUE (organization_id, job_id, id)` এবং `payments`-এ `UNIQUE (organization_id, job_id, id)` অবশ্যই তার আগে তৈরি থাকতে হবে।
3. **All Tables → `SECURITY DEFINER` Helpers → RLS Policies:** Phase 7-এর RLS হেল্পার ফাংশনগুলো `organizations`, `organization_members`, `job_technicians` ও `support_access_sessions` টেবিল রেফারেন্স করে—তাই সব ২১টি টেবিল তৈরি হওয়ার পরই Phase 7 চলবে। `private` স্কিমার Read-only RLS হেল্পারগুলোতে `set search_path = ''` সেট করে `authenticated`-কে `EXECUTE` দেওয়া হবে (`PUBLIC`/`anon` থেকে প্রত্যাহার করে)।
4. **Phase 7 (Direct Write Lock) → Phase 8–10 (Trusted RPCs):** Phase 7-এ সংবেদনশীল টেবিলে সরাসরি PostgREST `INSERT`/`UPDATE` সীমাবদ্ধ করার পর Phase 8–10-এর `SECURITY DEFINER` RPC গুলোই হবে নিরাপদ মিউটেশন পথ।

---

## ৪. Phase-by-Phase Migration Implementation Plan (১০টি Phase)

### Phase 1: Extensions, Private Schema ও Core Utility Functions
- **Migration File Name:** `0001_extensions_private_schema_and_utilities.sql`
- **যা তৈরি হবে:**
  - Extensions: `pgcrypto`, `pg_trgm` (`extensions` স্কিমায়)।
  - Schema: `private` (PostgREST-এ অ-প্রকাশিত; `USAGE` কেবল প্রাসঙ্গিক অভ্যন্তরীণ ব্যবহারের জন্য)।
  - Functions: `private.generate_uuid_v7()`, `private.bdt_today()`, `private.set_updated_at()`, `private.prevent_hard_delete()`, `private.prevent_append_only_mutation()`।
- **পূর্ববর্তী নির্ভরতা:** নেই (Foundation Phase)।
- **Validation Tests:**
  - ১০টি পরপর `private.generate_uuid_v7()` কল করে দেখা যে প্রতিটি মান ভ্যালিড UUID সংস্করণ `7` এবং ক্রমবর্ধমান (monotonically sortable)।
  - `private.bdt_today()` এবং UTC সময়ের পার্থক্য (বিশেষত UTC ১৮:৩০-এ BDT পরের দিন দেখায় কি না) যাচাই।
  - `private` স্কিমা PostgREST API-তে দৃশ্যমান নয় তা নিশ্চিত করা।
- **Rollback কৌশল:** Transaction ব্যর্থ হলে স্বয়ংক্রিয় Rollback; প্রি-অবজেক্ট সরাতে হলে `DROP SCHEMA private CASCADE` (পরবর্তী কোনো Phase না থাকলে)।

---

### Phase 2: Central Identity, OTP, Organizations ও Staff Membership
- **Migration File Name:** `0002_users_otp_organizations_and_members.sql`
- **যা তৈরি হবে:**
  - Tables: `users` (`auth.users.id` FK), `otp_verifications`, `organizations`, `organization_counters`, `organization_members`, `staff_invitations`।
  - Constraints: `users.mobile_number` regex ও unique; `organization_members` `UNIQUE(organization_id, user_id)` ও `status IN ('active', 'suspended', 'deactivated')`; `staff_invitations` partial unique `WHERE status = 'pending'`।
  - Indexes: `organization_members(user_id, status)`, `organization_members(organization_id, role, status)`, `otp_verifications(mobile_number, purpose, expires_at)`।
  - Triggers: `updated_at` triggers ও `users`/`organizations`/`organization_members`-এ `prevent_hard_delete`।
- **পূর্ববর্তী নির্ভরতা:** Phase 1 এবং Supabase `auth.users`।
- **Validation Tests:**
  - `users.mobile_number`-এ `01711000000` গ্রহণ এবং অকার্যকর নম্বর/প্লেন-টেক্সট ছাড়া `CHECK` যাচাই।
  - `organization_members`-এ `suspended` বনাম `deactivated` দুটি পৃথক স্ট্যাটাস সেভ হওয়া।
  - `staff_invitations`-এ একই দোকানে দুটি `pending` ইনভাইট ব্লক হওয়া।
  - কোনো `users` বা `organization_members` রো `DELETE` করার চেষ্টা করলে Trigger দ্বারা আটকে যাওয়া।
- **Rollback কৌশল:** নির্ভরশীল টেবিল না থাকায় বিপরীত ক্রমে `DROP TABLE` (`staff_invitations`, `organization_members`, `organization_counters`, `organizations`, `otp_verifications`, `users`) অথবা ট্রানজ্যাকশন Rollback।

---

### Phase 3: Customer & Appliance Registry
- **Migration File Name:** `0003_customers_and_appliances.sql`
- **যা তৈরি হবে:**
  - Tables: `customers` (`UNIQUE(organization_id, id)`), `appliances` (`UNIQUE(organization_id, id)`, Composite FK `(organization_id, customer_id)`)।
  - Constraints: `customers.status IN ('active', 'archived')`; `customers.mobile_number`-এ কোনো `UNIQUE` নেই (Duplicate Mobile অনুমোদিত)।
  - Indexes: `customers(organization_id, normalized_mobile)` (non-unique), `pg_trgm` GIN Index on `customers(name)` ও `customers(normalized_mobile)`, `appliances(organization_id, customer_id)`, `appliances(organization_id, serial_number)`।
  - Triggers: `updated_at` ও `prevent_hard_delete`।
- **পূর্ববর্তী নির্ভরতা:** Phase 1, Phase 2।
- **Validation Tests:**
  - একই Shop-এ একই `normalized_mobile` দিয়ে ২টি আলাদা `customers` রো তৈরি হওয়া (কোনো Unique Error না দেওয়া)।
  - `Shop A`-এর Customer-এর সাথে `Shop B`-এর `organization_id` দিয়ে Appliance তৈরি করলে Composite FK Error দেওয়া।
  - `customers` ও `appliances` Hard Delete প্রচেষ্টা ব্লক হওয়া।
- **Rollback কৌশল:** বিপরীত ক্রমে `DROP TABLE IF EXISTS appliances, customers`।

---

### Phase 4: Service Jobs, Multi-Technician Assignments ও Job History
- **Migration File Name:** `0004_service_jobs_technicians_and_history.sql`
- **যা তৈরি হবে:**
  - Tables: `service_jobs`, `job_technicians`, `job_technician_history`, `job_status_history`, `job_work_notes`।
  - Constraints:
    - `service_jobs`: `UNIQUE(organization_id, job_number)`, `UNIQUE(organization_id, id)`, Composite FKs `(organization_id, customer_id)` ও `(organization_id, appliance_id)`, Cancel/On Hold Predefined Reason ও `Other` note `CHECK`।
    - `job_technicians`: `UNIQUE(job_id, member_id)` এবং Partial Unique `UNIQUE(job_id) WHERE assignment_role = 'primary'`।
  - Indexes: `service_jobs(organization_id, status, scheduled_at DESC)`, `job_technicians(member_id, job_id)`, `job_status_history(job_id, created_at DESC)`, `job_technician_history(job_id, created_at DESC)`।
  - Triggers: `service_jobs`-এ `updated_at` ও `prevent_hard_delete`; ৩টি history/notes টেবিলে `prevent_append_only_mutation` (`UPDATE`/`DELETE` নিষিদ্ধ, তবে `job_work_notes` append-only হিসেবে)।
- **পূর্ববর্তী নির্ভরতা:** Phase 1, Phase 2, Phase 3।
- **Validation Tests:**
  - এক জবে ২ জন `primary` টেকনিশিয়ান ইনসার্ট করলে Partial Unique Index-এ আটকে যাওয়া; অথচ ১ জন `primary` + একাধিক `supporting` সফল হওয়া।
  - `status = 'Cancelled'` বা `'On Hold'`-এ `Other` নির্বাচন করে ফাঁকা `status_reason_note` দিলে `CHECK` কনস্ট্রেইন্টে আটকে যাওয়া।
  - `job_status_history` ও `job_technician_history` Update/Delete ব্লক হওয়া।
- **Rollback কৌশল:** `job_work_notes`, `job_status_history`, `job_technician_history`, `job_technicians`, `service_jobs` ক্রমে ড্রপ।

---

### Phase 5: Billing, Payments, Corrections, Refunds ও Financial View
- **Migration File Name:** `0005_billing_payments_corrections_and_refunds.sql`
- **যা তৈরি হবে:**
  - Tables: `job_bills`, `bill_correction_requests`, `bill_correction_history`, `payments`, `payment_correction_requests`, `refunds`।
  - View: `v_job_financial_summary` (`Total Paid`, `Total Refunded`, `Net Paid`, `Effective Final Bill`, `Due`, `Refundable Amount`, `Job Payment Status`)।
  - Constraints & Composite FKs:
    - `job_bills`: `UNIQUE(job_id)`, `UNIQUE(organization_id, job_id, id)`, Simple/Detailed সূত্র ও Fixed Discount `<= Subtotal` `CHECK`।
    - `bill_correction_requests`: Partial Unique `WHERE status = 'pending'`, Composite FK `(organization_id, job_id, bill_id)`, প্রস্তাবিত মানের `CHECK`।
    - `payments`: `UNIQUE(organization_id, job_id, id)`, Partial Unique `idempotency_key`, Composite FK `(organization_id, job_id)` ও `(organization_id, job_id, bill_id)` (when not null), Digital Method-এ Txn/Note `CHECK`, Voided Reason `CHECK`।
    - `payment_correction_requests`: Partial Unique `WHERE status = 'pending'`, Composite FK `(organization_id, job_id, payment_id)`।
    - `refunds`: Partial Unique `idempotency_key`, Composite FKs (`job_id`, `bill_id`, `payment_id`), `status = 'approved'`-এ `approved_by` ও `approved_at` `CHECK`।
  - Triggers:
    - `payments` ও `refunds`-এ `BEFORE INSERT OR UPDATE` BDT Future-date Guard (`<= private.bdt_today()`)।
    - `payments` Immutability Guard (কেবল `bill_id` `NULL -> valid bill_id` এবং `status 'valid' -> 'voided'` অনুমোদিত; `amount`/`method`/`payment_date`/`collected_by`/`recorded_by` পরিবর্তন ব্লক)।
    - `refunds` Post-decision Immutability (`approved`/`rejected` হওয়ার পর পরিবর্তন ব্লক)।
    - সব টেবিলে `prevent_hard_delete` এবং `bill_correction_history`-তে `prevent_append_only_mutation`।
  - Indexes: `payments(job_id, payment_date) WHERE status = 'valid'`, `refunds(job_id) WHERE status = 'approved'`, `*_correction_requests(organization_id, created_at) WHERE status = 'pending'`।
- **পূর্ববর্তী নির্ভরতা:** Phase 1, Phase 2, Phase 4।
- **Validation Tests:**
  - একই `job_id`-তে ২য় `job_bills` রো তৈরি করলে `UNIQUE(job_id)` ব্লক হওয়া।
  - `payments`-এ `Job A`-এর সাথে `Job B`-এর `bill_id` দিলে Composite FK ব্লক হওয়া।
  - `payments`-এ `payment_date` আগামীকালের (`bdt_today() + 1`) দিলে Trigger ব্লক হওয়া।
  - `v_job_financial_summary`-তে Voided Payment এবং `pending_approval`/`rejected` Refund হিসাব থেকে বাদ পড়া নিশ্চিত করা।
- **Rollback কৌশল:** View ও ফাংশন সহ বিপরীত ক্রমে `refunds`, `payment_correction_requests`, `payments`, `bill_correction_history`, `bill_correction_requests`, `job_bills` ড্রপ।

---

### Phase 6: Super Admin Support Access ও Central Audit Logs
- **Migration File Name:** `0006_support_access_and_audit_logs.sql`
- **যা তৈরি হবে:**
  - Tables: `support_access_sessions`, `audit_logs`।
  - Constraints: `support_access_sessions`-এ Partial Unique `UNIQUE(organization_id, super_admin_user_id) WHERE status = 'active'` এবং `expires_at IS NULL OR expires_at <= starts_at + interval '60 minutes'`।
  - Triggers: `audit_logs`-এ `prevent_append_only_mutation` (`UPDATE` ও `DELETE` নিষিদ্ধ)।
  - Indexes: `support_access_sessions(organization_id, expires_at) WHERE status = 'active'`, `audit_logs(organization_id, created_at DESC, id DESC)`, `audit_logs(support_session_id) WHERE support_session_id IS NOT NULL`।
- **পূর্ববর্তী নির্ভরতা:** Phase 1, Phase 2।
- **Validation Tests:**
  - `expires_at` যদি `starts_at + 61 minutes` হয় তবে `CHECK` কনস্ট্রেইন্টে ব্লক হওয়া।
  - `audit_logs`-এ `UPDATE` বা `DELETE` করলে Trigger-এ ব্লক হওয়া।
- **Rollback কৌশল:** `audit_logs`, `support_access_sessions` ড্রপ।

---

### Phase 7: RLS Helper Functions ও Multi-Tenant Security Policies
- **Migration File Name:** `0007_rls_helpers_and_policies.sql`
- **যা তৈরি হবে:**
  - `private` স্কিমায় `SECURITY DEFINER` (`set search_path = ''`, `(select auth.uid())` ক্যাশকৃত) হেল্পার ফাংশন: `is_platform_super_admin()`, `is_active_org_member(org_id)`, `has_org_role(org_id, roles[])`, `is_assigned_to_job(job_id)`, `is_primary_on_job(job_id)`, `can_technician_collect_payment(org_id)`, `has_active_support_session(org_id)`।
  - Privilege Hardening: `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon`; কেবল `authenticated`-কে Read-only boolean RLS হেল্পারে `EXECUTE` অনুমোদন।
  - সব ২১টি টেবিলে `ENABLE ROW LEVEL SECURITY` এবং `SELECT` / অনুমোদিত `INSERT` / `UPDATE` পলিসি।
  - সংবেদনশীল টেবিলে (`users`, `organizations`, `organization_members`, `service_jobs`, `job_technicians`, `job_bills`, `payments`, `refunds`, `bill_correction_requests`, `payment_correction_requests`, `support_access_sessions`, `audit_logs`, `*_history`) সরাসরি PostgREST `INSERT`/`UPDATE`/`DELETE` প্রত্যাহার (যা কেবল Phase 8–10-এর Trusted RPC দিয়ে চলবে)।
- **পূর্ববর্তী নির্ভরতা:** Phase 2, 3, 4, 5, 6 (সকল টেবিল বিদ্যমান থাকতে হবে)।
- **Validation Tests (Mandatory Security Gate):**
  - **Cross-Tenant Test:** Shop A-র Owner/Manager/Technician Shop B-র কোনো সারিতে `SELECT` করতে পারছেন না (০টি সারি ফেরা)।
  - **Deactivated Shop Test:** `organizations.status = 'deactivated'` বা `'suspended'` হলে ওই Shop-এর Owner/Manager/Technician কেউ ডেটা দেখতে পারছেন না, কিন্তু তাঁর অন্য Active Shop দেখতে পাচ্ছেন।
  - **Technician Scope Test:** Technician অন্য টেকনিশিয়ানের জব, `job_bills`, `refunds`, বা `bill_correction_requests` দেখতে পারছেন না (`0` rows / `permission denied`)।
  - **Super Admin Boundary Test:** Active Support Session ছাড়া Super Admin Tenant টেবিলে `0` rows পাবেন; Active Session থাকলে `SELECT` পাবেন, কিন্তু যেকোনো `INSERT`/`UPDATE`/`DELETE` ব্লক হবে; `expires_at` পেরোলে (`now() >= expires_at`) তৎক্ষণাৎ `0` rows পাবেন।
- **Rollback কৌশল:** সব টেবিলে `DROP POLICY IF EXISTS` এবং হেল্পার ফাংশন ড্রপ। (প্রোডাকশনে RLS কখনোই বন্ধ রেখে অ্যাপ চালু রাখা যাবে না—সমস্যা হলে রোলব্যাক বা অবিলম্বে ফিক্স করে পুনরায় চালানো)।

---

### Phase 8: Auth, Shop, Staff ও Support Access RPCs
- **Migration File Name:** `0008_auth_shop_and_staff_rpcs.sql`
- **যা তৈরি হবে:**
  - `SECURITY DEFINER` RPCs (`set search_path = ''`, ভেতরে `(select auth.uid())` ও Role যাচাই বাধ্যতামূলক):
    - `rpc_register_shop_owner`, `rpc_create_shop_by_super_admin`
    - `rpc_invite_staff` (আগে `organization_members` চেক করে `deactivated` মেম্বার থাকলে নতুন Invite ব্লক), `rpc_accept_staff_invite`
    - `rpc_update_staff_status` (`suspend`, `deactivate`, `reactivate` — Owner only + `audit_logs`)
    - `rpc_set_technician_payment_permission` (Owner only + `audit_logs`)
    - `rpc_manage_shop_status` (Super Admin only + `audit_logs`)
    - `rpc_request_support_access`, `rpc_approve_support_access` (`<= 60m`), `rpc_end_or_revoke_support_access`, `rpc_audited_support_read` (Activity `audit_logs`-এ লিখে ডেটা রিটার্ন)।
- **পূর্ববর্তী নির্ভরতা:** Phase 2, Phase 6, Phase 7।
- **Validation Tests:**
  - Manager `rpc_set_technician_payment_permission` বা `rpc_update_staff_status` কল করলে `Unauthorized` এরর দেওয়া।
  - Deactivated Staff পুনরায় `Reactivate` হলে তাঁর পূর্বের সব Job ও Payment History অক্ষত থাকা।
  - Super Admin `rpc_audited_support_read` কল করলে `audit_logs`-এ `support_session_id`-সহ লগ জমা হওয়া এবং ৬০ মিনিট পর অ্যাক্সেস প্রত্যাখ্যাত হওয়া।
- **Rollback কৌশল:** `DROP FUNCTION IF EXISTS` (নতুন RPC গুলোর জন্য)।

---

### Phase 9: Customer, Job Lifecycle ও Multi-Technician Assignment RPCs
- **Migration File Name:** `0009_customer_job_and_technician_rpcs.sql`
- **যা তৈরি হবে:**
  - `rpc_create_customer` (Duplicate Mobile detect করে warning metadata-সহ সেভ) ও `rpc_archive_or_reactivate_customer` (Owner/Manager + `audit_logs`)।
  - `rpc_create_service_job` (Archived customer ব্লক; `organization_counters` লক করে atomic `job_number`; Primary বাধ্যতামূলক যদি টেকনিশিয়ান দেওয়া হয়; `job_status_history` + `job_technician_history`)।
  - `rpc_assign_or_replace_technicians` (`active` টেকনিশিয়ান যাচাই; Supporting থাকলে নতুন Primary নির্বাচন ছাড়া পুরোনো Primary সরানো ব্লক; `job_technician_history`)।
  - `rpc_transition_job_status` (Supporting Technician ব্লক; Primary Technician `Cancelled` ব্লক; `On Hold`/`Cancelled` Predefined Reason + `Other` note; `On Hold` Resume-এ `previous_status` পুনরুদ্ধার; `Completed`/`Cancelled` Reopen ব্লক; Owner/Manager Workflow Exception Reason-সহ; `job_status_history` + `audit_logs`)।
- **পূর্ববর্তী নির্ভরতা:** Phase 3, Phase 4, Phase 7, Phase 8।
- **Validation Tests:**
  - Archived Customer-এর নামে `rpc_create_service_job` ব্লক হওয়া।
  - Primary + Supporting থাকা অবস্থায় নতুন Primary না দিয়ে পুরোনো Primary সরালে RPC Error দেওয়া।
  - Supporting Technician দিয়ে `rpc_transition_job_status` কল করলে ব্লক; Primary দিয়ে `Cancelled` কল করলে ব্লক; `Completed` জব Reopen করতে চাইলে ব্লক।
  - সমান্তরাল ১০টি `rpc_create_service_job` কলে কোনো ডুপ্লিকেট `job_number` তৈরি না হওয়া।
- **Rollback কৌশল:** `DROP FUNCTION IF EXISTS`।

---

### Phase 10: Financial RPCs (Billing, Payment, Correction, Refund) ও Concurrency Locking
- **Migration File Name:** `0010_financial_rpcs_and_locking.sql`
- **যা তৈরি হবে:** (সব কয়টি ট্রানজ্যাকশন প্রথমে `service_jobs` সারিতে `FOR UPDATE` লক নেবে)
  - `rpc_upsert_job_bill`: Owner/Manager; `Total Paid > 0` হলে এডিট/Bill Type পরিবর্তন ব্লক; Simple/Detailed হিসাব ও `Fixed Discount <= Subtotal` যাচাই; বিল তৈরির পর পূর্বের Advance `payments.bill_id` backfill।
  - `rpc_record_payment`: `idempotency_key` চেক; Technician হলে `can_collect_payment = true`, জবে Assigned ও মাধ্যম কেবল `Cash`/`bKash`/`Nagad`; `payment_date <= private.bdt_today()`; বিল থাকলে `amount <= Due` যাচাই; `collected_by` ও `recorded_by` সেভ।
  - `rpc_request_payment_correction` (Manager) এবং `rpc_void_or_reverse_payment` (Owner only, Reason বাধ্যতামূলক, `audit_logs`)।
  - `rpc_request_bill_correction` (Manager) এবং `rpc_apply_or_review_bill_correction` (Owner only, Reason, `bill_correction_history` Old/New Snapshot)।
  - `rpc_request_refund` (Manager/Owner) এবং `rpc_review_refund` (Owner Approval only; `idempotency_key`; `refund_date <= private.bdt_today()`; লকের ভেতর `amount <= Current Refundable Amount` পুনঃযাচাই; `audit_logs`)।
- **পূর্ববর্তী নির্ভরতা:** Phase 5, Phase 7, Phase 9।
- **Validation Tests:** নিচের Section ৫ (Financial RPC ও Locking Testing Plan) অনুযায়ী সব টেস্ট পাস করতে হবে।
- **Rollback কৌশল:** `DROP FUNCTION IF EXISTS`।

---

## ৫. Financial RPC ও Locking Logic Testing Plan

Production-এ যাওয়ার আগে নিচের **৮টি বাধ্যতামূলক Financial Test Scenario** পাস করতে হবে:

1. **Concurrent Payment Overpayment Race Test:**
   - শর্ত: `Final Bill = 1000`, `Due = 1000`।
   - পরীক্ষা: দুটি সমান্তরাল সেশন থেকে একই মুহূর্তে `700` ও `500` টাকার `rpc_record_payment` চালানো।
   - প্রত্যাশিত ফলাফল: `FOR UPDATE` লকের কারণে কেবল একটি (`700`) সফল হবে, দ্বিতীয়টি আপডেটেড `Due = 300` দেখে Reject হবে (`Overpayment` প্রতিরোধ)।
2. **Idempotency Retry Test (Weak Network):**
   - শর্ত: একই `idempotency_key` দিয়ে `rpc_record_payment` (বা `rpc_review_refund`) পরপর দুবার কল করা।
   - প্রত্যাশিত ফলাফল: ডেটাবেজে কেবল ১টিই রেকর্ড তৈরি হবে, দ্বিতীয় কলে ডুপ্লিকেট এন্ট্রি না হয়ে পূর্বের ফলাফল ফিরে আসবে।
3. **Advance Before Bill → Bill Creation → Excess Refund Test:**
   - পরীক্ষা: Bill তৈরির আগেই `1000` টাকা Advance রেকর্ড (`bill_id IS NULL`) → এরপর `800` টাকার Bill তৈরি (`payments.bill_id` backfill হবে এবং `Refundable Amount = 200`) → অথবা Bill `0` (`No Charge`) করা (`Refundable Amount = 1000`) → Owner Approval-এ Refund।
   - প্রত্যাশিত ফলাফল: `Net Paid = 800` (অথবা `No Charge`-এ `0`), `Due = 0`, `Refundable = 0` এবং `payments` ও `refunds` উভয়ই অক্ষত।
4. **Concurrent Refund Over-Refunding Test:**
   - শর্ত: `Cancelled` জবে `Net Paid = 500` (`Refundable = 500`)।
   - পরীক্ষা: `400` ও `300` টাকার দুটি Pending Refund Request তৈরি করে দুটি সমান্তরাল Owner সেশনে Approve করা।
   - প্রত্যাশিত ফলাফল: প্রথমটি Approve হলে `Current Refundable` কমে `100` হবে এবং দ্বিতীয়টি (`300 > 100`) Transaction-এর ভেতর Reject হবে।
5. **Bangladesh Midnight Timezone Test (`Asia/Dhaka`):**
   - পরীক্ষা: সার্ভার সময় UTC `18:30` (যা বাংলাদেশে `00:30 AM`, পরের তারিখ) সেট করে আজকের বাংলাদেশ তারিখে Payment ও Refund রেকর্ড করা, এবং আগামীকালের বাংলাদেশ তারিখে চেষ্টা করা।
   - প্রত্যাশিত ফলাফল: আজকের বাংলাদেশ তারিখ সফল হবে; আগামীকালের তারিখ ব্লক হবে।
6. **Payment Void + Bill Lock Test:**
   - পরীক্ষা: Payment হওয়ার পর `rpc_upsert_job_bill` দিয়ে সরাসরি বিল/Bill Type বদলানোর চেষ্টা → ব্লক হতে হবে; Manager `rpc_request_payment_correction` → Owner Approve করে `rpc_void_or_reverse_payment` চালালে `Total Paid = 0` হবে এবং তখন বিল সংশোধন/নতুন পেমেন্ট কাজ করবে।
7. **Technician Payment Boundary Test:**
   - পরীক্ষা: (ক) `can_collect_payment = false` টেকনিশিয়ান, (খ) অনুমতিপ্রাপ্ত টেকনিশিয়ান `Rocket`/`Bank Transfer` দিয়ে, এবং (গ) অনুমতিপ্রাপ্ত টেকনিশিয়ান অন্যের জবে পেমেন্ট রেকর্ডের চেষ্টা।
   - প্রত্যাশিত ফলাফল: তিনটিই সার্ভার RPC স্তরে প্রত্যাখ্যাত হবে।
8. **Immutability & No Hard Delete Test:**
   - পরীক্ষা: সরাসরি SQL/PostgREST দিয়ে `payments`, `refunds`, `bill_correction_history`, `audit_logs` রো Update বা Delete করার চেষ্টা।
   - প্রত্যাশিত ফলাফল: Trigger ও Privilege দ্বারা সম্পূর্ণ ব্লক হবে।

---

## ৬. প্রতিটি Phase-এর শেষে Database State Verification নির্দেশনা

প্রতিটি Migration Phase চালানোর পর পরবর্তী Phase-এ যাওয়ার আগে নিচের চেকলিস্ট যাচাই করতে হবে:

1. **Migration Tracking ও Transaction Cleanliness:** কোনো আংশিক বা Failed Migration স্ট্যাটাস নেই এবং একই স্ক্রিপ্ট দ্বিতীয়বার চালালে Error ছাড়াই (Idempotent) সম্পন্ন হয়।
2. **Object Existence Check:** ওই Phase-এর নির্ধারিত সব Table, Column, Data Type (`numeric(12,2)`, `timestamptz`, `date`), View, Function ও Trigger বিদ্যমান রয়েছে।
3. **Constraint & Foreign Key Audit:** প্রত্যাশিত `PRIMARY KEY`, `UNIQUE` (Composite ও Partial সহ), `CHECK` কনস্ট্রেইন্ট এবং Composite Foreign Key (`ON DELETE RESTRICT`) সক্রিয় আছে।
4. **Index Verification:** প্রতিটি নতুন টেবিলের `organization_id` ও সকল FK কলামে Index তৈরি হয়েছে (Unindexed FK শূন্য)।
5. **Security & RLS Verification (Mandatory):**
   - `pg_class.relrowsecurity = true` (Phase 7-এর পর সব ২১টি টেবিলে RLS সক্রিয়)।
   - সব `SECURITY DEFINER` ফাংশনে `proconfig`-এ `search_path=""` সেট আছে এবং `PUBLIC`/`anon`-এর `EXECUTE` নেই।
   - `private` স্কিমা PostgREST-এ exposed নয়।
6. **Test Suite Pass:** ওই Phase-এর নির্দিষ্ট Validation ও RLS টেস্ট ১০০% পাস হওয়ার পরই কেবল Phase-টি Complete ঘোষণা করা হবে।
