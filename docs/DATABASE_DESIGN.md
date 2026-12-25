# ServiceBondhu — Production Database Architecture & ERD Design

> **সংস্করণ:** v1.0 (Production-Ready Architecture Blueprint)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)  
> **সংশ্লিষ্ট নথিসমূহ:** [TECHNICAL_ARCHITECTURE.md](file:///home/abubakar/meramot/docs/TECHNICAL_ARCHITECTURE.md), [PRODUCT_REQUIREMENTS.md](file:///home/abubakar/meramot/docs/PRODUCT_REQUIREMENTS.md), [USER_FLOWS.md](file:///home/abubakar/meramot/docs/USER_FLOWS.md), [PROJECT_OVERVIEW.md](file:///home/abubakar/meramot/docs/PROJECT_OVERVIEW.md)  
> **গুরুত্বপূর্ণ সীমাবদ্ধতা:** এটি একটি Database Architecture ও Conceptual Schema স্পেসিফিকেশন। এই নথিতে কোনো SQL Migration, DDL স্টেটমেন্ট বা কোড তৈরি করা হয়নি।

---

## ১. Database Overview

**ServiceBondhu** হলো বাংলাদেশের হোম অ্যাপ্লায়েন্স সার্ভিসিং ব্যবসার জন্য একটি **Multi-Tenant B2B SaaS** প্ল্যাটফর্ম। এর ডেটাবেজ আর্কিটেকচারের মূল লক্ষ্য হলো:
1. **Strict Tenant Isolation:** প্রতিটি Shop (`organization`) একটি স্বতন্ত্র Tenant; `organization_id` ও Row-Level Security (RLS) দিয়ে এক দোকানের ডেটা অন্য দোকান থেকে শতভাগ আলাদা রাখা।
2. **Multi-Shop Central Identity:** একজন User মোবাইল নম্বর ভিত্তিক একটি কেন্দ্রীয় পরিচয়ে একাধিক Shop-এর সাথে আলাদা Role ও Permission নিয়ে কাজ করতে পারবেন।
3. **Zero-Tolerance Financial Integrity:** Simple/Detailed Bill, Advance/Partial Payment, Void/Reverse, Bill Correction এবং Refund হিসাবের গাণিতিক শুদ্ধতা নিশ্চিত করা এবং Concurrent Payment Race Condition রোধ করা।
4. **Immutability & Auditability:** কোনো Payment, Refund, Status History, Assignment History, Correction History বা Audit Log কখনো Hard Delete না করা।

---

## ২. Technology Choice

| উপাদান | নির্বাচিত প্রযুক্তি / মানদণ্ড | আর্কিটেকচারাল কারণ (Supabase & PostgreSQL Best Practices) |
|---|---|---|
| **Primary Database** | **Supabase Managed PostgreSQL (15/16/17+)** | ACID ট্রানজ্যাকশন, শক্তিশালী Check/Unique কনস্ট্রেইন্ট, Row-Level Security (RLS), `SECURITY DEFINER` ফাংশন এবং JSONB অডিট সাপোর্ট। |
| **Authentication Layer** | **Supabase Auth + Custom Mobile/OTP Edge Flow** | কেন্দ্রীয় `auth.users` পরিচয়, >= ৮ অক্ষরের Secure Password Hash, এবং Mobile OTP Verification/Reset-এর নিরাপদ সমন্বয়। |
| **Primary Key Strategy** | **Time-ordered UUIDv7 (PL/pgSQL fallback) ও Identity `bigint`** | `users.id` Supabase Auth `auth.users.id` (`uuid`, সাধারণত UUIDv4)-এর সাথে 1:1 মিলবে। বাকি কোর বিজনেস টেবিলে B-Tree index fragmentation এড়াতে **UUIDv7** ব্যবহার হবে—PG 18-এর আগে Native `uuidv7()` না থাকায় ও `pg_uuidv7` এক্সটেনশনের ওপর নির্ভরতা এড়াতে Pure PL/pgSQL RFC 9562 UUIDv7 ফাংশন (`clock_timestamp()` + `pgcrypto`) ব্যবহৃত হবে। উচ্চ-ভলিউম Append-only লগ টেবিলে **`bigint` (`GENERATED ALWAYS AS IDENTITY`)** থাকবে। |
| **Money / Currency Type** | **`numeric(12, 2)`** (BDT `৳`) | `float`/`double` কখনোই ব্যবহার করা হবে না; নির্ভুল দশমিক গাণিতিক হিসাবের জন্য Fixed-precision `numeric(12, 2)`। |
| **Timestamp & Date Types** | **`timestamptz`** ও **`date`** | সিস্টেমের সব ইভেন্ট সময় সর্বদা Timezone-aware (`timestamptz` — UTC সংরক্ষণ, `Asia/Dhaka` প্রদর্শন); আর প্রকৃত `payment_date`/`refund_date`/`warranty_expiry_date`-এর জন্য `date`। |
| **String & Enum Strategy** | **`text` + `CHECK` Constraint** | `varchar(n)`-এর বদলে `text` (একই পারফরম্যান্স, নমনীয়); এবং নেটিভ Postgres `ENUM`-এর বদলে `text` + `CHECK` কনস্ট্রেইন্ট যাতে ভবিষ্যতে নতুন স্ট্যাটাস যোগ করা সহজ হয়। |
| **Connection Pooling** | **Supabase Supavisor (Transaction Mode)** | Web App ও ভবিষ্যৎ PWA/Android ক্লায়েন্ট থেকে হাজারো সমান্তরাল কানেকশন কম রিসোর্সে পরিচালনার জন্য। |

---

## ৩. Entity List

[TECHNICAL_ARCHITECTURE.md](file:///home/abubakar/meramot/docs/TECHNICAL_ARCHITECTURE.md)-এ চিহ্নিত ১৬টি কোর এনটিটিকে যাচাই করে **২১টি সুসংগঠিত টেবিলে** রূপ দেওয়া হয়েছে। যৌথভাবে থাকা কিছু এনটিটিকে দায়িত্বের স্বচ্ছতার জন্য আলাদা টেবিলে ভাগ করা হয়েছে এবং ৪টি নতুন সহায়ক এনটিটি যুক্ত করা হয়েছে:

| ক্রম | Table Name | শ্রেণি / উৎস | কেন এই টেবিল প্রয়োজন |
|---|---|---|---|
| ১ | `users` | কোর (TA #1) | কেন্দ্রীয় মোবাইল-ভিত্তিক ব্যবহারকারী প্রোফাইল ও Platform Super Admin ফ্ল্যাগ (`auth.users`-এর সাথে 1:1)। |
| ২ | `otp_verifications` | কোর (TA #2 বিভক্ত) | Registration, Staff Invite ও Password Reset-এর স্বল্পমেয়াদি Hashed OTP, Expiry ও Attempt ট্র্যাকিং। |
| ৩ | `staff_invitations` | **নতুন (TA #2 থেকে পৃথক)** | Ephemeral OTP কোড থেকে আলাদা করে Shop-ভিত্তিক Staff আমন্ত্রণ, Target Role, `can_collect_payment` ও Invitation Lifecycle (`pending`/`accepted`/`expired`/`cancelled`) ট্র্যাক করার জন্য। |
| ৪ | `organizations` | কোর (TA #3) | প্রতিটি সার্ভিস Shop-এর প্রোফাইল, Active/Suspended/Deactivated অবস্থা ও বর্তমান Subscription তথ্য। |
| ৫ | `organization_counters` | **নতুন (Scalability-এর জন্য)** | প্রতি Shop-এ ক্রমানুসারে `#JOB-1001` নম্বর তৈরি করতে গিয়ে যেন মূল `organizations` টেবিলে Row Lock Contention না হয়, সেজন্য আলাদা Atomic Counter টেবিল। |
| ৬ | `organization_members` | কোর (TA #4) | User ↔ Organization (Many-to-Many) সম্পর্ক; প্রতিটি Shop-এ আলাদা Role, `can_collect_payment` এবং `active`/`suspended`/`deactivated` অবস্থা। |
| ৭ | `customers` | কোর (TA #5) | Shop-ভিত্তিক কাস্টমার প্রোফাইল, Duplicate Mobile অনুমতি (`normalized_mobile` ইনডেক্সসহ) এবং `active`/`archived` অবস্থা। |
| ৮ | `appliances` | কোর (TA #6) | Customer-এর প্রতিটি যন্ত্রের ধরন, ব্র্যান্ড, মডেল, সিরিয়াল নম্বর ও ওয়ারেন্টি তথ্য। |
| ৯ | `service_jobs` | কোর (TA #7) | সার্ভিস জবের মূল রেকর্ড, ৬টি Job Status, `previous_status` (On Hold Resume-এর জন্য), Predefined Reason ও Follow-up লিংক। |
| ১০ | `job_technicians` | কোর (TA #8 বিভক্ত) | Job ↔ Active Assigned Technician (Many-to-Many) এবং `primary`/`supporting` ভূমিকা। |
| ১১ | `job_technician_history` | কোর (TA #8 বিভক্ত) | কে কখন কোন টেকনিশিয়ানকে Assign, Promote, Demote বা Unassign করেছেন তার অপরিবর্তনীয় ইতিহাস। |
| ১২ | `job_status_history` | কোর (TA #9 বিভক্ত) | জবের প্রতিটি Status পরিবর্তন, Reason ও Workflow Exception নোটের অপরিবর্তনীয় ইতিহাস। |
| ১৩ | `job_work_notes` | কোর (TA #9 বিভক্ত) | Primary ও Supporting টেকনিশিয়ান, Manager ও Owner-এর কাজের আপডেট ও নোট আলাদা ও পরিষ্কারভাবে সংরক্ষণ। |
| ১৪ | `job_bills` | কোর (TA #10) | প্রতি জবে সর্বোচ্চ ১টি বিল (`Simple` বা `Detailed`), Fixed Discount ও `final_bill`। |
| ১৫ | `bill_correction_requests` | কোর (TA #11 বিভক্ত) | Payment হওয়ার পর Manager-এর পাঠানো বিল সংশোধন প্রস্তাব ও Owner Approve/Reject অবস্থা। |
| ১৬ | `bill_correction_history` | **নতুন (TA #11 থেকে পৃথক)** | Owner-এর সরাসরি সংশোধন এবং Approved Request—উভয় ক্ষেত্রেই Old Bill ও New Bill Snapshot-এর অপরিবর্তনীয় ইতিহাস সংরক্ষণের জন্য। |
| ১৭ | `payments` | কোর (TA #12) | Advance/Partial/Full পেমেন্ট রেকর্ড, `Collected By` ও `Recorded By` পৃথকীকরণ, `Payment Date` ও `Entry Timestamp`, এবং `valid`/`voided` অবস্থা। |
| ১৮ | `payment_correction_requests` | কোর (TA #13) | Manager-এর পেমেন্ট সংশোধনের অনুরোধ, Owner Approval/Rejection এবং Void-কৃত পেমেন্টের রেফারেন্স। |
| ১৯ | `refunds` | কোর (TA #14) | Cancelled, No Charge ও Bill Correction Excess-এর জন্য Owner-approved Refund রেকর্ড ও অপরিবর্তনীয় ইতিহাস। |
| ২০ | `support_access_sessions` | কোর (TA #15) | Super Admin-এর জন্য Owner-অনুমোদিত সর্বোচ্চ ১ ঘণ্টার Read-only Support Access সেশন ও মেয়াদ নিয়ন্ত্রণ। |
| ২১ | `audit_logs` | কোর (TA #16) | সিস্টেমের সব সংবেদনশীল, আর্থিক, রোল ও সাপোর্ট অ্যাক্সেস কার্যক্রমের কেন্দ্রীয় অপরিবর্তনীয় অডিট লগ। |

*(অতিরিক্ত প্রস্তাবনা: ভবিষ্যতে সাবস্ক্রিপশন বিলিং ইতিহাস রাখতে চাইলে `subscription_history` যোগ করা যেতে পারে; MVP-তে `organizations`-এর ভেতরে Subscription ফিল্ড + `audit_logs`-এ Subscription পরিবর্তনের ইতিহাস রাখাই যথেষ্ট।)*

---

## ৪. Table Definitions ও ৫. Column Specifications

### ১. `users` (Central Identity)
- **Purpose:** প্ল্যাটফর্মের প্রতিটি ব্যক্তির একক কেন্দ্রীয় পরিচয় সংরক্ষণ (Multi-Shop লগইন ও Super Admin শনাক্তকরণ)।
- **Primary Key:** `id` (`uuid`, `auth.users.id`-এর সাথে 1:1 ম্যাপিং)।
- **Foreign Keys:** `auth.users(id)` (`ON DELETE RESTRICT`)।
- **Required Columns:** `id` (`uuid`), `mobile_number` (`text`, normalized `01XXXXXXXXX`), `full_name` (`text`), `is_platform_super_admin` (`boolean`, default `false`), `status` (`text`, default `'active'`), `password_set_at` (`timestamptz`), `created_at` (`timestamptz`, default `now()`), `updated_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `email` (`text`), `last_login_at` (`timestamptz`), `failed_login_attempts` (`integer`, default `0`), `locked_until` (`timestamptz`)।
- **Unique Constraints:** `UNIQUE (mobile_number)`।
- **Check Constraints:** `mobile_number ~ '^01[3-9][0-9]{8}$'`, `status IN ('active', 'locked', 'suspended')`।
- **Note on Password:** Password কখনো Plain Text-এ সংরক্ষণ হবে না; এটি `auth.users`-এর ভেতরে Secure Hash (bcrypt/Argon2) হিসেবে থাকবে এবং >= ৮ অক্ষরের নীতি Auth/Edge ফাংশনে enforced হবে।

### ২. `otp_verifications`
- **Purpose:** Owner Self-Registration, Staff Invitation এবং Password Reset-এর জন্য সময়-সীমাবদ্ধ OTP যাচাই।
- **Primary Key:** `id` (`bigint`, Identity)।
- **Foreign Keys:** `user_id` (`uuid`, nullable, references `users(id)` — কেবল Password Reset-এর ক্ষেত্রে)।
- **Required Columns:** `id` (`bigint`), `mobile_number` (`text`), `purpose` (`text`), `otp_hash` (`text`), `expires_at` (`timestamptz`), `attempts` (`smallint`, default `0`), `max_attempts` (`smallint`, default `5`), `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `user_id` (`uuid`), `verified_at` (`timestamptz`), `ip_address` (`inet`)।
- **Check Constraints:** `purpose IN ('owner_registration', 'staff_invitation', 'password_reset')`, `attempts >= 0 AND attempts <= max_attempts`, `expires_at > created_at`।

### ৩. `staff_invitations`
- **Purpose:** Shop Owner কর্তৃক Manager/Technician আমন্ত্রণ এবং আমন্ত্রণ গ্রহণের লাইফসাইকেল পরিচালনা।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `invited_by_user_id` → `users(id)`, `accepted_user_id` → `users(id)` (nullable)।
- **Required Columns:** `id`, `organization_id`, `invitee_name` (`text`), `mobile_number` (`text`), `target_role` (`text`), `can_collect_payment` (`boolean`, default `false`), `status` (`text`, default `'pending'`), `expires_at` (`timestamptz`), `invited_by_user_id`, `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `specialization` (`text[]`), `accepted_user_id`, `accepted_at` (`timestamptz`), `cancelled_at` (`timestamptz`)।
- **Unique Constraints:** Partial Unique Index: `UNIQUE (organization_id, mobile_number) WHERE status = 'pending'`।
- **Check Constraints:** `target_role IN ('manager', 'technician')`, `status IN ('pending', 'accepted', 'expired', 'cancelled')`, `target_role = 'manager' => can_collect_payment = false` (ম্যানেজারের ক্ষেত্রে এই টগল প্রযোজ্য নয়; ম্যানেজার রোল থেকেই পেমেন্ট পারমিশন পায়)।
- **Lifecycle Guard:** Invite পাঠানোর আগে যাচাই করতে হবে ওই Shop-এ ওই `mobile_number`-এর বিপরীতে আগে থেকেই কোনো `organization_members` রো (`active`, `suspended`, বা `deactivated`) আছে কি না; `deactivated` থাকলে নতুন Invite-এর বদলে Owner **Reactivate** করবেন।

### ৪. `organizations` (Shops)
- **Purpose:** প্রতিটি সার্ভিসিং প্রতিষ্ঠানের মূল Tenant রেকর্ড, অবস্থা এবং সাবস্ক্রিপশন তথ্য।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `created_by_user_id` → `users(id)`, `status_changed_by` → `users(id)` (nullable)।
- **Required Columns:** `id`, `name` (`text`), `phone` (`text`), `status` (`text`, default `'active'`), `subscription_plan` (`text`, default `'trial'`), `subscription_status` (`text`, default `'active'`), `created_via` (`text` — `'self_registration'` / `'super_admin'`), `created_by_user_id`, `created_at` (`timestamptz`, default `now()`), `updated_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `address` (`text`), `area` (`text`), `logo_url` (`text`), `invoice_footer_note` (`text`), `subscription_starts_at` (`timestamptz`), `subscription_expires_at` (`timestamptz`), `status_reason` (`text`), `status_changed_at` (`timestamptz`)।
- **Check Constraints:** `status IN ('active', 'suspended', 'deactivated')`, `subscription_status IN ('trial', 'active', 'past_due', 'expired', 'cancelled')`, `created_via IN ('self_registration', 'super_admin')`।

### ৫. `organization_counters`
- **Purpose:** প্রতিটি Shop-এর জন্য Race-free ক্রমিক `job_number` তৈরি করা (`organizations` রো লক না করে)।
- **Primary Key:** `organization_id` (`uuid`)।
- **Foreign Keys:** `organization_id` → `organizations(id)` (`ON DELETE RESTRICT`)।
- **Required Columns:** `organization_id` (`uuid`), `last_job_sequence` (`bigint`, default `0`), `updated_at` (`timestamptz`, default `now()`)।
- **Check Constraints:** `last_job_sequence >= 0`।

### ৬. `organization_members` (Shop Membership, Role & Staff Lifecycle)
- **Purpose:** User এবং Organization-এর Many-to-Many সম্পর্ক; প্রতি Shop-এ আলাদা Role, `can_collect_payment` এবং Staff স্ট্যাটাস।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `user_id` → `users(id)`, `status_changed_by` → `users(id)` (nullable)।
- **Required Columns:** `id`, `organization_id`, `user_id`, `role` (`text`), `can_collect_payment` (`boolean`, default `false`), `status` (`text`, default `'active'`), `joined_at` (`timestamptz`, default `now()`), `updated_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `display_name` (`text`), `specialization` (`text[]`), `status_reason` (`text`), `suspended_at` (`timestamptz`), `deactivated_at` (`timestamptz`), `reactivated_at` (`timestamptz`), `status_changed_by` (`uuid`)।
- **Unique Constraints:** `UNIQUE (organization_id, user_id)` (এক Shop-এ একজন User একবারই মেম্বার হবেন)।
- **Check Constraints:** `role IN ('owner', 'manager', 'technician')`, `status IN ('active', 'suspended', 'deactivated')`।

### ৭. `customers`
- **Purpose:** Shop-ভিত্তিক কাস্টমার প্রোফাইল সংরক্ষণ (Duplicate Mobile অনুমতি ও Archive নীতিসহ)।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `created_by_member_id` → `organization_members(id)`, `archived_by_member_id` → `organization_members(id)` (nullable)।
- **Required Columns:** `id`, `organization_id`, `name` (`text`), `mobile_number` (`text` — প্রদর্শিত নম্বর), `normalized_mobile` (`text` — ১১ ডিজিট `01XXXXXXXXX`), `status` (`text`, default `'active'`), `created_by_member_id`, `created_at` (`timestamptz`, default `now()`), `updated_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `alt_phone` (`text`), `address` (`text`), `area` (`text`), `notes` (`text`), `archived_at` (`timestamptz`), `archived_by_member_id` (`uuid`)।
- **Unique Constraints:** `mobile_number`-এ **কোনো Unique Constraint থাকবে না** (একই Shop-এ একাধিক Customer একই মোবাইল ব্যবহার করতে পারবেন)।
- **Check Constraints:** `status IN ('active', 'archived')`।

### ৮. `appliances`
- **Purpose:** Customer-এর অধীনে থাকা অ্যাপ্লায়েন্সের ধরন, ব্র্যান্ড, মডেল, সিরিয়াল ও ওয়ারেন্টি তথ্য।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `customer_id` → `customers(id)`, `created_by_member_id` → `organization_members(id)`।
- **Required Columns:** `id`, `organization_id`, `customer_id`, `appliance_type` (`text`), `created_by_member_id`, `created_at` (`timestamptz`, default `now()`), `updated_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `brand` (`text`), `model` (`text`), `serial_number` (`text`), `installation_date` (`date`), `warranty_expiry_date` (`date`), `notes` (`text`)।
- **Check Constraints:** `appliance_type IN ('AC', 'Refrigerator', 'RO Purifier', 'IPS', 'Other')` (অথবা কনফিগারযোগ্য ক্যাটাগরি)।
- **Composite FK Protection:** `(organization_id, customer_id)` মিলিয়ে Tenant Consistency রক্ষা করা হবে (যাতে অন্য Shop-এর Customer-এ Appliance যুক্ত না হয়)।

### ৯. `service_jobs`
- **Purpose:** প্রতিটি সার্ভিস কাজের জীবনচক্র, স্ট্যাটাস, `On Hold`/`Cancel` Reason ও ফলো-আপ ট্র্যাকিং।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `customer_id` → `customers(id)`, `appliance_id` → `appliances(id)`, `follow_up_of_job_id` → `service_jobs(id)` (nullable), `created_by_member_id` → `organization_members(id)`, `status_changed_by_member_id` → `organization_members(id)` (nullable)।
- **Required Columns:** `id`, `organization_id`, `job_number` (`text` — যেমন `JOB-1042`), `customer_id`, `appliance_id`, `service_type` (`text`), `issue_description` (`text`), `priority` (`text`, default `'normal'`), `status` (`text`, default `'Pending'`), `created_by_member_id`, `created_at` (`timestamptz`, default `now()`), `updated_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `follow_up_of_job_id` (`uuid`), `scheduled_at` (`timestamptz`), `previous_status` (`text` — `On Hold` থেকে Resume-এর জন্য), `status_reason_code` (`text`), `status_reason_note` (`text`), `started_at` (`timestamptz`), `completed_at` (`timestamptz`), `cancelled_at` (`timestamptz`), `status_changed_by_member_id` (`uuid`)।
- **Unique Constraints:** `UNIQUE (organization_id, job_number)` এবং `UNIQUE (organization_id, id)` (Child টেবিলগুলোতে `(organization_id, job_id)` Composite FK-এর জন্য)।
- **Check Constraints:**
  - `priority IN ('normal', 'urgent')`
  - `status IN ('Pending', 'Assigned', 'In Progress', 'On Hold', 'Completed', 'Cancelled')`
  - `status = 'Cancelled' => status_reason_code IN ('Customer Cancelled', 'Customer Unreachable', 'Job Created by Mistake', 'Parts Unavailable', 'Other')`
  - `status = 'On Hold' => status_reason_code IN ('Waiting for Parts', 'Waiting for Customer Decision', 'Technician Issue', 'Waiting for Additional Work Approval', 'Other')`
  - `status_reason_code = 'Other' => length(trim(status_reason_note)) > 0`

### ১০. `job_technicians` (Active Job Assignments)
- **Purpose:** একটি Job-এ বর্তমানে অ্যাসাইন থাকা `Primary` ও `Supporting` টেকনিশিয়ানদের তালিকা।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `member_id` → `organization_members(id)`, `assigned_by_member_id` → `organization_members(id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `member_id`, `assignment_role` (`text`), `assigned_by_member_id`, `assigned_at` (`timestamptz`, default `now()`)।
- **Unique Constraints:**
  - `UNIQUE (job_id, member_id)` (একই টেকনিশিয়ান এক জবে দুবার Active থাকবেন না)।
  - Partial Unique Index: `UNIQUE (job_id) WHERE assignment_role = 'primary'` (এক জবে কখনোই ১ জনের বেশি `primary` থাকতে পারবে না)।
- **Check Constraints:** `assignment_role IN ('primary', 'supporting')`।
- **Business Invariant (Transaction Trigger/RPC):** কোনো জবে Supporting টেকনিশিয়ান থাকলে অন্তত ১ জন Primary থাকা বাধ্যতামূলক; Primary Replace না করে পুরোনো Primary রিমুভ ব্লক থাকবে। **নতুন অ্যাসাইনমেন্টে** কেবল `organization_members.status = 'active'` টেকনিশিয়ানদেরই Assign করা যাবে; তবে কোনো টেকনিশিয়ান পরবর্তীতে `suspended`/`deactivated` হলে তাঁর অসমাপ্ত জব Reassign না হওয়া পর্যন্ত বিদ্যমান `job_technicians` রো ইতিহাস ও অ্যাসাইনমেন্ট দৃশ্যমানতার জন্য সংরক্ষিত থাকবে।

### ১১. `job_technician_history` (Immutable Assignment Audit)
- **Purpose:** টেকনিশিয়ান Assign, Promote, Demote ও Unassign-এর সম্পূর্ণ অপরিবর্তনীয় ইতিহাস।
- **Primary Key:** `id` (`bigint`, Identity)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `member_id` → `organization_members(id)`, `actor_member_id` → `organization_members(id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `member_id`, `action` (`text`), `actor_member_id`, `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `previous_role` (`text`), `new_role` (`text`), `reason` (`text`)।
- **Check Constraints:** `action IN ('assigned', 'promoted_to_primary', 'demoted_to_supporting', 'unassigned', 'reassigned_on_deactivation')`।

### ১২. `job_status_history` (Immutable Status Audit)
- **Purpose:** প্রতিটি Job Status পরিবর্তন, `On Hold`/`Cancel` Reason এবং Owner/Manager Workflow Exception নোট সংরক্ষণ।
- **Primary Key:** `id` (`bigint`, Identity)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `changed_by_member_id` → `organization_members(id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `to_status` (`text`), `is_workflow_exception` (`boolean`, default `false`), `changed_by_member_id`, `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `from_status` (`text`), `reason_code` (`text`), `reason_note` (`text`)।
- **Check Constraints:** `is_workflow_exception = true => length(trim(reason_note)) > 0`।

### ১৩. `job_work_notes`
- **Purpose:** Primary ও Supporting টেকনিশিয়ান, Manager এবং Owner-এর জব-সংক্রান্ত Work Updates সংরক্ষণ।
- **Primary Key:** `id` (`bigint`, Identity)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `author_member_id` → `organization_members(id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `author_member_id`, `note` (`text`), `created_at` (`timestamptz`, default `now()`)।
- **Check Constraints:** `length(trim(note)) > 0`।

### ১৪. `job_bills` (1:0..1 with `service_jobs`)
- **Purpose:** প্রতিটি সার্ভিস জবের একক বিল (`Simple` অথবা `Detailed` Bill) ও তার চূড়ান্ত অঙ্ক সংরক্ষণ।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `created_by_member_id` → `organization_members(id)`, `updated_by_member_id` → `organization_members(id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `bill_type` (`text`), `total_amount` (`numeric(12,2)`, default `0`), `service_charge` (`numeric(12,2)`, default `0`), `parts_cost` (`numeric(12,2)`, default `0`), `fixed_discount` (`numeric(12,2)`, default `0`), `final_bill` (`numeric(12,2)` — সিস্টেম কর্তৃক গণনাকৃত), `created_by_member_id`, `updated_by_member_id`, `created_at` (`timestamptz`, default `now()`), `updated_at` (`timestamptz`, default `now()`)।
- **Unique Constraints:** `UNIQUE (job_id)` (এক Job-এ সর্বোচ্চ ১টি Bill) এবং `UNIQUE (organization_id, job_id, id)` (Composite FK রেফারেন্সের জন্য)।
- **Check Constraints:**
  - `bill_type IN ('simple', 'detailed')`
  - `total_amount >= 0 AND service_charge >= 0 AND parts_cost >= 0 AND fixed_discount >= 0 AND final_bill >= 0`
  - `bill_type = 'detailed' => fixed_discount <= (service_charge + parts_cost)`
  - `bill_type = 'simple' => final_bill = total_amount`
  - `bill_type = 'detailed' => final_bill = (service_charge + parts_cost) - fixed_discount`

### ১৫. `bill_correction_requests`
- **Purpose:** Payment হয়ে যাওয়ার পর Manager-এর পাঠানো Bill সংশোধনের অনুরোধ এবং Owner-এর Approve/Reject প্রক্রিয়া।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `bill_id` → `job_bills(id)`, `requested_by_member_id` → `organization_members(id)`, `reviewed_by_member_id` → `organization_members(id)` (nullable)। Composite FK: `(organization_id, job_id, bill_id)` → `job_bills(organization_id, job_id, id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `bill_id`, `requested_by_member_id`, `proposed_bill_type` (`text`), `proposed_total_amount` (`numeric(12,2)`), `proposed_service_charge` (`numeric(12,2)`), `proposed_parts_cost` (`numeric(12,2)`), `proposed_fixed_discount` (`numeric(12,2)`), `proposed_final_bill` (`numeric(12,2)`), `reason` (`text`), `status` (`text`, default `'pending'`), `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `reviewed_by_member_id`, `review_note` (`text`), `reviewed_at` (`timestamptz`)।
- **Unique Constraints:** Partial Unique Index: `UNIQUE (bill_id) WHERE status = 'pending'` (একটি বিলে একসাথে কেবল ১টি Pending অনুরোধ থাকবে)।
- **Check Constraints:** `status IN ('pending', 'approved', 'rejected')`, `length(trim(reason)) > 0`, `proposed_bill_type IN ('simple', 'detailed')`, `proposed_total_amount >= 0 AND proposed_service_charge >= 0 AND proposed_parts_cost >= 0 AND proposed_fixed_discount >= 0 AND proposed_final_bill >= 0`, `proposed_bill_type = 'detailed' => (proposed_fixed_discount <= proposed_service_charge + proposed_parts_cost AND proposed_final_bill = proposed_service_charge + proposed_parts_cost - proposed_fixed_discount)`, `proposed_bill_type = 'simple' => proposed_final_bill = proposed_total_amount`।

### ১৬. `bill_correction_history` (Immutable Bill Amendment Log)
- **Purpose:** Owner-এর সরাসরি সংশোধন এবং Approved Request—সকল Bill Correction-এর Old/New Snapshot অপরিবর্তনীয়ভাবে সংরক্ষণ।
- **Primary Key:** `id` (`bigint`, Identity)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `bill_id` → `job_bills(id)`, `correction_request_id` → `bill_correction_requests(id)` (nullable), `corrected_by_member_id` → `organization_members(id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `bill_id`, `old_bill_snapshot` (`jsonb`), `new_bill_snapshot` (`jsonb`), `reason` (`text`), `corrected_by_member_id`, `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `correction_request_id` (`uuid`)।
- **Check Constraints:** `length(trim(reason)) > 0`।

### ১৭. `payments`
- **Purpose:** জবের Advance, Partial ও Full পেমেন্ট রেকর্ড সংরক্ষণ (কখনো Delete হয় না; কেবল Void/Reverse হতে পারে)।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `bill_id` → `job_bills(id)` (nullable — Bill-এর আগে Advance নেওয়া হলে NULL থাকবে), `collected_by_member_id` → `organization_members(id)`, `recorded_by_member_id` → `organization_members(id)`, `voided_by_member_id` → `organization_members(id)` (nullable)। Composite FK: `(organization_id, job_id)` → `service_jobs(organization_id, id)` এবং `bill_id IS NOT NULL` হলে `(organization_id, job_id, bill_id)` → `job_bills(organization_id, job_id, id)` (যাতে এক জবের পেমেন্ট অন্য জবের বিলের সাথে যুক্ত হতে না পারে)।
- **Required Columns:** `id`, `organization_id`, `job_id`, `amount` (`numeric(12,2)`), `payment_method` (`text`), `payment_date` (`date`), `entry_at` (`timestamptz`, default `now()`), `collected_by_member_id`, `recorded_by_member_id`, `status` (`text`, default `'valid'`)।
- **Optional Columns:** `bill_id` (`uuid`), `transaction_id` (`text`), `reference_note` (`text`), `idempotency_key` (`text` — ডাবল-সাবমিশন রোধে), `voided_by_member_id` (`uuid`), `voided_at` (`timestamptz`), `void_reason` (`text`)।
- **Unique Constraints:** `UNIQUE (organization_id, job_id, id)` (Refunds Composite FK-এর জন্য) এবং Partial Unique Index `UNIQUE (organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL`।
- **Check Constraints:**
  - `amount > 0`
  - `payment_method IN ('Cash', 'bKash', 'Nagad', 'Rocket', 'Bank Transfer')`
  - *(দ্রষ্টব্য: PostgreSQL-এ `CURRENT_DATE` `IMMUTABLE` নয় এবং তা UTC-তে চলে—তাই স্ট্যাটিক `CHECK` কনস্ট্রেইন্টে `CURRENT_DATE` ব্যবহার করা যাবে না। পরিবর্তে Trusted Write RPC এবং `BEFORE INSERT OR UPDATE` ট্রিগারে `payment_date <= (now() AT TIME ZONE 'Asia/Dhaka')::date` যাচাই করা হবে।)*
  - `payment_method = 'Cash' OR length(trim(coalesce(transaction_id, ''))) > 0 OR length(trim(coalesce(reference_note, ''))) > 0`
  - `status IN ('valid', 'voided')`
  - `status = 'voided' => (voided_by_member_id IS NOT NULL AND voided_at IS NOT NULL AND length(trim(void_reason)) > 0)`

### ১৮. `payment_correction_requests`
- **Purpose:** ভুল Payment নিয়ে Manager-এর সংশোধনের অনুরোধ এবং Owner-এর Approve/Reject ট্র্যাকিং।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `payment_id` → `payments(id)`, `requested_by_member_id` → `organization_members(id)`, `reviewed_by_member_id` → `organization_members(id)` (nullable), `replacement_payment_id` → `payments(id)` (nullable)। Composite FK: `(organization_id, job_id, payment_id)` → `payments(organization_id, job_id, id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `payment_id`, `requested_by_member_id`, `reason` (`text`), `status` (`text`, default `'pending'`), `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `proposed_details` (`jsonb`), `reviewed_by_member_id`, `review_note` (`text`), `reviewed_at` (`timestamptz`), `replacement_payment_id` (`uuid`)।
- **Unique Constraints:** Partial Unique Index: `UNIQUE (payment_id) WHERE status = 'pending'`।
- **Check Constraints:** `status IN ('pending', 'approved', 'rejected')`, `length(trim(reason)) > 0`।

### ১৯. `refunds` (Immutable Refund Ledger)
- **Purpose:** Job Cancelled, No Charge (`Final Bill = 0`) অথবা Bill Correction Excess (`Net Paid > Final Bill`)-এর ক্ষেত্রে Customer-কে টাকা ফেরত দেওয়ার Owner-approved রেকর্ড।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `job_id` → `service_jobs(id)`, `bill_id` → `job_bills(id)` (nullable), `payment_id` → `payments(id)` (nullable — সুনির্দিষ্ট এক পেমেন্টের বিপরীতে হলে), `requested_by_member_id` → `organization_members(id)`, `approved_by_member_id` → `organization_members(id)` (nullable)। Composite FK: `bill_id IS NOT NULL` হলে `(organization_id, job_id, bill_id)` → `job_bills(organization_id, job_id, id)` এবং `payment_id IS NOT NULL` হলে `(organization_id, job_id, payment_id)` → `payments(organization_id, job_id, id)`।
- **Required Columns:** `id`, `organization_id`, `job_id`, `refund_trigger` (`text`), `amount` (`numeric(12,2)`), `refund_method` (`text`), `refund_date` (`date`), `reason` (`text`), `status` (`text`, default `'pending_approval'`), `requested_by_member_id`, `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `bill_id`, `payment_id`, `transaction_reference` (`text`), `idempotency_key` (`text`), `approved_by_member_id`, `approval_note` (`text`), `approved_at` (`timestamptz`), `rejected_at` (`timestamptz`)।
- **Unique Constraints:** Partial Unique Index `UNIQUE (organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL`।
- **Check Constraints:**
  - `amount > 0`
  - `refund_trigger IN ('job_cancelled', 'no_charge', 'bill_correction_excess')`
  - `refund_method IN ('Cash', 'bKash', 'Nagad', 'Rocket', 'Bank Transfer')`
  - `status IN ('pending_approval', 'approved', 'rejected')`
  - `length(trim(reason)) > 0`
  - `status = 'approved' => (approved_by_member_id IS NOT NULL AND approved_at IS NOT NULL)`
  - *(দ্রষ্টব্য: `refund_date <= (now() AT TIME ZONE 'Asia/Dhaka')::date` শর্তটি Trusted Write RPC / `BEFORE INSERT OR UPDATE` ট্রিগারে যাচাই হবে।)*

### ২০. `support_access_sessions`
- **Purpose:** Platform Super Admin-কে Shop Owner-এর স্পষ্ট অনুমোদনে সর্বোচ্চ ১ ঘণ্টার Read-only Support Access প্রদান ও নিয়ন্ত্রণ।
- **Primary Key:** `id` (`uuid`, UUIDv7)।
- **Foreign Keys:** `organization_id` → `organizations(id)`, `super_admin_user_id` → `users(id)`, `approved_by_member_id` → `organization_members(id)` (nullable)।
- **Required Columns:** `id`, `organization_id`, `super_admin_user_id`, `reason` (`text`), `status` (`text`, default `'requested'`), `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `approved_by_member_id`, `starts_at` (`timestamptz`), `expires_at` (`timestamptz`), `ended_at` (`timestamptz`), `rejection_reason` (`text`)।
- **Unique Constraints:** Partial Unique Index: `UNIQUE (organization_id, super_admin_user_id) WHERE status = 'active'`।
- **Check Constraints:**
  - `status IN ('requested', 'active', 'expired', 'closed_by_admin', 'revoked_by_owner', 'rejected')`
  - `length(trim(reason)) > 0`
  - `expires_at IS NULL OR expires_at <= starts_at + interval '60 minutes'` (সর্বোচ্চ ১ ঘণ্টা গ্যারান্টি)।

### ২১. `audit_logs` (Immutable Central Audit Trail)
- **Purpose:** আর্থিক, রোল, স্ট্যাটাস, শপ, সাবস্ক্রিপশন এবং Super Admin Support Access কার্যক্রমের কেন্দ্রীয় অপরিবর্তনীয় অডিট লগ।
- **Primary Key:** `id` (`bigint`, Identity)।
- **Foreign Keys:** `organization_id` → `organizations(id)` (nullable — প্ল্যাটফর্ম-স্তরের অ্যাকশনের জন্য), `actor_user_id` → `users(id)`, `support_session_id` → `support_access_sessions(id)` (nullable)।
- **Required Columns:** `id`, `actor_user_id`, `actor_role` (`text`), `entity_type` (`text`), `entity_id` (`text`), `action` (`text`), `created_at` (`timestamptz`, default `now()`)।
- **Optional Columns:** `organization_id` (`uuid`), `actor_member_id` (`uuid`), `support_session_id` (`uuid`), `old_data` (`jsonb`), `new_data` (`jsonb`), `reason` (`text`), `metadata` (`jsonb`)।

---

## ৬. Primary & Foreign Keys কৌশল

1. **Primary Keys:**
   - API-তে প্রকাশিত সব কোর এনটিটি (`staff_invitations`, `organizations`, `organization_members`, `customers`, `appliances`, `service_jobs`, `job_technicians`, `job_bills`, `bill_correction_requests`, `payments`, `payment_correction_requests`, `refunds`, `support_access_sessions`) **UUIDv7** ব্যবহার করবে—যাতে ID অনুমানযোগ্য না হয়, আবার B-Tree ইনডেক্সে Sequential Locality বজায় থাকে।
   - উচ্চ-ভলিউম Append-only লগ/হিস্ট্রি টেবিলগুলো (`otp_verifications`, `job_technician_history`, `job_status_history`, `job_work_notes`, `bill_correction_history`, `audit_logs`) `bigint GENERATED ALWAYS AS IDENTITY` ব্যবহার করবে (৮-বাইট কমপ্যাক্ট স্টোরেজ ও দ্রুততম ইনসার্ট)।
2. **Foreign Keys ও Delete Protection:**
   - **সকল Foreign Key-তে `ON DELETE RESTRICT` (বা `NO ACTION`) নীতি ব্যবহৃত হবে** (`ON DELETE CASCADE` ব্যবহার করা হবে না), যাতে ভুলবশত কোনো Organization, User, Customer, Job বা Bill মুছে গিয়ে আর্থিক ও অডিট ইতিহাস নষ্ট না হয়।
   - Cross-Tenant Foreign Key সুরক্ষার জন্য প্রাসঙ্গিক child টেবিলগুলোতে (`appliances`, `service_jobs`, `job_bills`, `payments`, `refunds`) Composite Foreign Key (`(organization_id, parent_id)`) ব্যবহার করা হবে—যাতে এক দোকানের Job-এ কখনোই অন্য দোকানের Customer বা Payment যুক্ত হতে না পারে।

---

## ৭. ER Diagram (Mermaid)

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERS : "1:N memberships"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "1:N staff"
    ORGANIZATIONS ||--|| ORGANIZATION_COUNTERS : "1:1 job sequence"
    ORGANIZATIONS ||--o{ STAFF_INVITATIONS : "1:N invites"
    ORGANIZATIONS ||--o{ SUPPORT_ACCESS_SESSIONS : "1:N support sessions"
    USERS ||--o{ SUPPORT_ACCESS_SESSIONS : "1:N super admin"
    ORGANIZATIONS ||--o{ CUSTOMERS : "1:N customers"
    CUSTOMERS ||--o{ APPLIANCES : "1:N appliances"
    CUSTOMERS ||--o{ SERVICE_JOBS : "1:N jobs"
    APPLIANCES ||--o{ SERVICE_JOBS : "1:N jobs"
    SERVICE_JOBS ||--o{ SERVICE_JOBS : "1:N follow-up jobs"
    SERVICE_JOBS ||--o{ JOB_TECHNICIANS : "1:N assignments (M:N with members)"
    ORGANIZATION_MEMBERS ||--o{ JOB_TECHNICIANS : "1:N assigned jobs"
    SERVICE_JOBS ||--o{ JOB_TECHNICIAN_HISTORY : "1:N assignment history"
    SERVICE_JOBS ||--o{ JOB_STATUS_HISTORY : "1:N status history"
    SERVICE_JOBS ||--o{ JOB_WORK_NOTES : "1:N work notes"
    SERVICE_JOBS ||--o| JOB_BILLS : "1:0..1 single bill"
    JOB_BILLS ||--o{ BILL_CORRECTION_REQUESTS : "1:N correction requests"
    JOB_BILLS ||--o{ BILL_CORRECTION_HISTORY : "1:N amendment snapshots"
    SERVICE_JOBS ||--o{ PAYMENTS : "1:N payments (Advance/Partial)"
    JOB_BILLS o|--o{ PAYMENTS : "0..1:N linked after bill"
    PAYMENTS ||--o{ PAYMENT_CORRECTION_REQUESTS : "1:N correction requests"
    SERVICE_JOBS ||--o{ REFUNDS : "1:N refunds"
    PAYMENTS o|--o{ REFUNDS : "0..1:N optional payment ref"
    ORGANIZATIONS ||--o{ AUDIT_LOGS : "1:N immutable logs"
```

---

## ৮. Relationship Explanation

1. **Users ↔ Organizations (`organization_members` — Many-to-Many):**
   - একজন User একাধিক Shop-এর সদস্য হতে পারেন এবং একটি Shop-এ একাধিক Staff/Owner থাকতে পারেন। প্রতিটি Membership-এ আলাদা `role`, `can_collect_payment` এবং `status` থাকে।
2. **Customers ↔ Appliances (One-to-Many) এবং Customers ↔ Service Jobs (One-to-Many):**
   - একজন Customer-এর একাধিক Appliance থাকতে পারে এবং একই Customer/Appliance-এর বিপরীতে সময়ানুক্রমে একাধিক Service Job তৈরি হতে পারে।
3. **Service Jobs ↔ Organization Members (`job_technicians` — Many-to-Many):**
   - একটি Job-এ একাধিক Technician (ঠিক ১ জন `primary` + ০ বা ততোধিক `supporting`) থাকতে পারেন এবং একজন Technician একাধিক জবে কাজ করতে পারেন। পরিবর্তনগুলো `job_technician_history`-তে লিপিবদ্ধ থাকে।
4. **Service Jobs ↔ Job Bills (`job_bills` — One-to-Zero-or-One):**
   - একটি Job-এ বিল তৈরির আগে `0`টি এবং বিল তৈরির পর সর্বোচ্চ **`1`টি** Bill থাকবে (`UNIQUE (job_id)`)।
5. **Service Jobs / Bills ↔ Payments (One-to-Many, Optional Bill Link):**
   - একটি Job-এ একাধিক Advance ও Partial Payment হতে পারে। Bill তৈরির আগে Advance নেওয়া হলে `payments.job_id` সেট থাকবে এবং `payments.bill_id` থাকবে `NULL`; Bill তৈরি হওয়ার পর নতুন পেমেন্ট (এবং পূর্ববর্তী Advance) `bill_id`-এর সাথে যুক্ত হবে।
6. **Payments & Jobs ↔ Refunds (One-to-Many):**
   - Job `Cancelled`, `No Charge`, বা Bill Correction Excess হলে এক বা একাধিক Refund হতে পারে। একটি জবে একাধিক আংশিক পেমেন্ট মিলে Refundable Balance তৈরি হতে পারে বলে `refunds` মূলত `job_id`-র সাথে যুক্ত এবং ঐচ্ছিকভাবে নির্দিষ্ট `payment_id` বা `bill_id` রেফারেন্স রাখে।
7. **Correction Requests & History:**
   - `bill_correction_requests` (`job_bills` → `1:N`) ও `bill_correction_history` (`job_bills` → `1:N`) এবং `payment_correction_requests` (`payments` → `1:N`) সরাসরি মূল রেকর্ড না মুছে পূর্ণ অডিট নিশ্চিত করে।
8. **Support Access & Audit Logs:**
   - `support_access_sessions` (`organizations` ও `users` → `1:N`) ও `audit_logs` (`organizations` ও `support_access_sessions` → `1:N`) প্রতিটি সংবেদনশীল অ্যাকশনকে ট্রেসযোগ্য রাখে।

---

## ৯. Financial Calculation Design

### ক. Derived Financial Equations (সত্যের একক উৎস)
কোনো স্টোর করা রিডানড্যান্ট `total_paid` বা `due` কলামের বদলে নির্ভরযোগ্য Aggregate Function / View (`v_job_financial_summary`) ও ট্রানজ্যাকশনাল সার্ভার ফাংশনের মাধ্যমে হিসাব হবে যাতে Sync গরমিল না হয়:

- **Valid Total Paid:**  
  `Total Paid = SUM(payments.amount)` যেখানে `payments.job_id = J` এবং `payments.status = 'valid'`। *(Voided পেমেন্ট সম্পূর্ণভাবে বাদ পড়বে।)*
- **Valid Total Refunded:**  
  `Total Refunded = SUM(refunds.amount)` যেখানে `refunds.job_id = J` এবং `refunds.status = 'approved'`। *(Pending ও Rejected রিফান্ড বাদ পড়বে।)*
- **Net Paid:**  
  `Net Paid = Total Paid - Total Refunded`
- **Effective Final Bill:**
  - যদি `service_jobs.status = 'Cancelled'` হয় → `Effective Final Bill = 0`
  - যদি `job_bills` না থাকে → বিল এখনো নির্ধারিত নয় (`Bill Exists = false`)
  - অন্যথায় → `Effective Final Bill = job_bills.final_bill`
- **Due Amount:**  
  `Due = MAX(Effective Final Bill - Net Paid, 0)` *(বিল না থাকলে বা জব Cancelled হলে `Due = 0`)*
- **Refundable Amount:**  
  - যখন `service_jobs.status = 'Cancelled'` অথবা (`Bill Exists = true` এবং `Effective Final Bill = 0` অর্থাৎ `No Charge`): `Refundable Amount = MAX(Net Paid, 0)`
  - যখন `Bill Exists = true` এবং `Effective Final Bill > 0`: `Refundable Amount = MAX(Net Paid - Effective Final Bill, 0)`
  - যখন বিল এখনো তৈরি হয়নি (`Bill Exists = false`) এবং জব Cancelled নয়: `Refundable Amount = 0` (Advance হোল্ড অবস্থায় থাকে)।

### খ. Job Payment Status নির্ণয় লজিক
1. `job_bills` তৈরি না হয়ে থাকলে: `Net Paid > 0` হলে `Advance Collected` (অথবা প্রদর্শনের ক্ষেত্রে Pending Bill), আর `0` হলে বিল অপেক্ষমাণ (`Unbilled`)।
2. `Effective Final Bill = 0` (এবং `service_jobs.status != 'Cancelled'`): **`No Charge`** (সাথে `Net Paid > 0` হলে `Refund Pending` সতর্কতা)।
3. `Effective Final Bill > 0` এবং `Net Paid = 0`: **`Unpaid`**।
4. `Effective Final Bill > 0` এবং `0 < Net Paid < Effective Final Bill`: **`Partial`**।
5. `Effective Final Bill > 0` এবং `Net Paid >= Effective Final Bill`: **`Paid`** (এবং `Net Paid > Effective Final Bill` হলে অতিরিক্ত অংশ `Refundable Amount`)।

### গ. Bangladesh Timezone (`Asia/Dhaka`) ও দৈনিক রিপোর্টিং নিয়ম
- Database-এ সব `timestamptz` কলাম (`created_at`, `entry_at`, `completed_at`, `approved_at`) মানদণ্ড অনুযায়ী UTC-তে সংরক্ষিত হবে।
- বাংলাদেশ সময় (`Asia/Dhaka`, UTC+6) ও UTC-র মধ্যে ৬ ঘণ্টার পার্থক্য থাকায় বাংলাদেশে রাত ১২:০০টা থেকে ভোর ৫:৫৯টা পর্যন্ত UTC-র তারিখ আগের দিন থাকে।
- তাই:
  1. `payment_date` ও `refund_date` Future-date চেক সর্বদা `(now() AT TIME ZONE 'Asia/Dhaka')::date` দিয়ে করা হবে।
  2. ড্যাশবোর্ডের "Today's Jobs" বা "Daily Collection" কোয়েরিতে `created_at`/`entry_at` কলামের ওপর সরাসরি `AT TIME ZONE` না বসিয়ে (যা Index ব্যবহারে বাধা দেয়), অ্যাপ্লিকেশন/RPC থেকে বাংলাদেশ দিনের শুরু ও শেষের UTC সময়সীমা (`[bdt_day_start_utc, bdt_day_end_utc)`) দিয়ে Range Filter ব্যবহার করা হবে।

---

## ১০. RLS & Permission Matrix

### RLS আর্কিটেকচার নীতিমালা (Supabase Best Practices)
- **InitPlan Caching:** প্রতিটি RLS পলিসিতে `auth.uid()` সরাসরি না লিখে `(select auth.uid())` প্যাটার্ন ব্যবহার হবে যাতে প্রতি সারির বদলে কোয়েরি প্রতি একবারই মূল্যায়িত হয়।
- **`SECURITY DEFINER` Helper Functions:** জটিল চেক (যেমন Active Shop ও Active Member যাচাই, Primary Technician যাচাই, Active Support Session যাচাই) একটি অ-প্রকাশিত (`private`) স্কিমায় (যা PostgREST API-তে exposed নয়) `SECURITY DEFINER` ফাংশন হিসেবে থাকবে এবং `set search_path = ''` সেট থাকবে। কেবল **Read-only Boolean RLS Helper** ফাংশনগুলোতে `authenticated`-কে `EXECUTE` অনুমোদন দেওয়া হবে (`PUBLIC` ও `anon` থেকে প্রত্যাহার করা থাকবে), যাতে RLS পলিসি কার্যকর হতে পারে; আর কোনো Mutation `SECURITY DEFINER` ফাংশন অনুমোদিত RBAC ছাড়া সরাসরি উন্মুক্ত থাকবে না।
- **Strict Tenant + Shop Status Check:** প্রতিটি টেবিলের RLS পলিসি নিশ্চিত করবে `organizations.status = 'active'` এবং `organization_members.status = 'active'`। Deactivated/Suspended Shop-এ সকল সদস্যের Read/Write তাৎক্ষণিক ব্লক হবে (এবং Support Access কেবল `active` Shop-এই অনুমোদিত হবে)।
- **Column-Level & RPC Write Guard (PostgREST Bypass সুরক্ষা):** সংবেদনশীল টেবিলগুলোতে (`users.is_platform_super_admin`, `organization_members`, `service_jobs`, `job_technicians`, `job_bills`, `payments`, `refunds`, `bill_correction_requests`, `payment_correction_requests`, `support_access_sessions`) সরাসরি PostgREST `INSERT`/`UPDATE` উন্মুক্ত না রেখে Trusted Server RPC / Edge Function ও `BEFORE` ট্রিগারের মাধ্যমে মিউটেশন করা হবে—যাতে কোনো Primary Technician সরাসরি `PATCH` করে `status = 'Cancelled'` বা `issue_description` বদলাতে না পারেন, বা কোনো ব্যবহারকারী নিজের রোল বাড়াতে না পারেন।
- **Support Access Read-Only & Audited Guard:** কেবল `SELECT` পলিসিতে `(select private.has_active_support_session(organization_id))` অনুমোদিত থাকবে (`status = 'active' AND now() < expires_at`); সব `INSERT`/`UPDATE`/`DELETE` পলিসিতে Super Admin সম্পূর্ণভাবে ব্লক থাকবেন। পাশাপাশি Super Admin-এর Support Read-গুলো **Audited Diagnostic API/Edge Endpoint** দিয়ে পরিচালিত হবে, যাতে প্রতিটি দেখা/অ্যাক্সেস `audit_logs`-এ (`support_session_id`-সহ) লিপিবদ্ধ হয়।

### Table-by-Role Access Matrix

| Table | Platform Super Admin | Shop Owner | Manager | Primary Technician | Supporting Technician |
|---|---|---|---|---|---|
| `organizations` | Create, View, Activate/Deactivate/Suspend | View নিজের Active Shop, Update Profile | View নিজের Active Shop | View নিজের Active Shop (নাম/বেসিক) | View নিজের Active Shop (নাম/বেসিক) |
| `organization_members` | Support Session ছাড়া নয় (Owner create/view প্রযোজ্য) | Full Manage (Create/Suspend/Deactivate/Reactivate/`can_collect_payment`) | View Shop Staff তালিকা | View নিজের ও সহ-কর্মীর বেসিক নাম | View নিজের ও সহ-কর্মীর বেসিক নাম |
| `customers` | Read-only (১ ঘণ্টার Support Session-এ) | View, Create, Update, Archive, Reactivate | View, Create, Update, Archive, Reactivate | View কেবল নিজের Assigned Job-এর Customer | View কেবল নিজের Assigned Job-এর Customer |
| `appliances` | Read-only (Support Session-এ) | View, Create, Update | View, Create, Update | View কেবল নিজের Assigned Job-এর Appliance | View কেবল নিজের Assigned Job-এর Appliance |
| `service_jobs` | Read-only (Support Session-এ) | View All, Create, Update, Status (সব + Exception) | View All, Create, Update, Status (সব + Exception) | View নিজের Job; Update কেবল Status (`On Hold`/ধাপ, Cancel নয়) | View নিজের Job (Status Update নয়) |
| `job_technicians` | Read-only (Support Session-এ) | View, Assign, Replace Primary, Unassign | View, Assign, Replace Primary, Unassign | View নিজের জবের টিম | View নিজের জবের টিম |
| `job_work_notes` | Read-only (Support Session-এ) | View, Create | View, Create | View, Create (নিজের জবে) | View, Create (নিজের জবে) |
| `job_bills` | Read-only (Support Session-এ) | View, Create, Edit (pre-payment), Correct | View, Create, Edit (pre-payment) | No Access (নিষিদ্ধ) | No Access (নিষিদ্ধ) |
| `bill_correction_requests` | Read-only (Support Session-এ) | View, Approve, Reject | View, Create Request | No Access | No Access |
| `payments` | Read-only (Support Session-এ) | View, Record (৫ মাধ্যম), Void/Reverse | View, Record (৫ মাধ্যম) | View নিজের রেকর্ড/জব; Record কেবল `can_collect_payment=true` হলে (`Cash`/`bKash`/`Nagad`) | View নিজের রেকর্ড/জব; Record কেবল `can_collect_payment=true` হলে (`Cash`/`bKash`/`Nagad`) |
| `payment_correction_requests` | Read-only (Support Session-এ) | View, Approve, Reject | View, Create Request | No Access | No Access |
| `refunds` | Read-only (Support Session-এ) | View, Create, Approve, Reject | View, Create Request (`pending_approval`) | No Access | No Access |
| `support_access_sessions` | Create Request, View নিজের, Close Early | View নিজের Shop-এর, Approve, Revoke/Extend | No Access | No Access | No Access |
| `audit_logs` / `* _history` | Read-only (প্ল্যাটফর্ম লগ + Support Session-এ Shop লগ) | View (Read-only, Insert সিস্টেম দ্বারা) | View প্রাসঙ্গিক Job/Bill History (Read-only) | View নিজের জবের Status History | View নিজের জবের Status History |

---

## ১১. Indexing Strategy

PostgreSQL স্বয়ংক্রিয়ভাবে Foreign Key কলামে Index তৈরি করে না এবং RLS-এ ব্যবহৃত ফিল্টার কলামগুলো Index ছাড়া ফুল-টেবিল স্ক্যান ঘটায়। তাই নিচের Indexing কৌশল নির্ধারণ করা হলো:

1. **Tenant & RLS Indexes:** সব tenant-scoped টেবিলে Composite Index-এর প্রথম কলাম হবে `organization_id` (যেমন `(organization_id, created_at DESC)` বা `(organization_id, status)`), যাতে প্রতিটি RLS-ফিল্টারকৃত কোয়েরি তাৎক্ষণিক Index Scan করে।
2. **Foreign Key Indexes:** প্রতিটি FK কলামে (`user_id`, `customer_id`, `appliance_id`, `job_id`, `bill_id`, `payment_id`, `member_id`, `collected_by_member_id`, `recorded_by_member_id`) অবশ্যই Index থাকবে।
3. **Search Optimization (Customers, Appliances, Jobs):**
   - `customers`: Duplicate Mobile Detection-এর জন্য `(organization_id, normalized_mobile)` B-Tree Index (non-unique), এবং নাম ও এলাকা দিয়ে দ্রুত Fuzzy/ILIKE সার্চের জন্য `pg_trgm` GIN Index (`name`, `normalized_mobile`)।
   - `appliances`: `(organization_id, serial_number)` এবং `(organization_id, model)` Search Index।
   - `service_jobs`: `(organization_id, status, scheduled_at DESC)` ও `(organization_id, job_number)` Index।
4. **Partial Indexes (উচ্চ দক্ষতা ও কম স্টোরেজ):**
   - `job_technicians`: `(member_id, job_id)` এবং `UNIQUE (job_id) WHERE assignment_role = 'primary'`।
   - `payments`: `(job_id, payment_date) WHERE status = 'valid'` (ফলে `Total Paid` গণনা Voided রো স্ক্যান না করেই অত্যন্ত দ্রুত হবে)।
   - `refunds`: `(job_id) WHERE status = 'approved'`।
   - `bill_correction_requests` ও `payment_correction_requests`: `(organization_id, created_at) WHERE status = 'pending'` (Owner Approval ড্যাশবোর্ডের জন্য)।
   - `support_access_sessions`: `(organization_id, expires_at) WHERE status = 'active'`।
5. **Pagination Strategy:**
   - Jobs, Payments ও Audit Logs-এর মতো দ্রুত বর্ধনশীল তালিকায় গভীর পেজে `OFFSET` ধীরগতির হয়—তাই **Keyset / Cursor Pagination** (`(created_at DESC, id DESC)`) ব্যবহার করা হবে।

---

## ১২. Status & Enum Design

> **গুরুত্বপূর্ণ পার্থক্য (`Suspended` বনাম `Deactivated`):**  
> - **`suspended`**: সাময়িক স্থগিতাদেশ (যেমন: শৃঙ্খলাজনিত বা অস্থায়ী বিরতি, অথবা Subscription বকেয়ার কারণে সাময়িক হোল্ড)—Role/Permission অপরিবর্তিত রেখে অ্যাক্সেস সাময়িকভাবে স্থগিত।  
> - **`deactivated`**: আনুষ্ঠানিক নিষ্ক্রিয়করণ (যেমন: কর্মী চাকরি ছেড়েছেন বা Shop বন্ধ করা হয়েছে)—অ্যাক্সেস বন্ধ, অসমাপ্ত জব অন্যকে Reassign করা হয়, কিন্তু সব ইতিহাস অক্ষত থাকে এবং প্রয়োজনে Reactivate করে `active` করা যায়।

| Status Domain | Table & Column | নির্ধারিত মানসমূহ (Values) | Lifecycle ও নিয়ম |
|---|---|---|---|
| **User Status** | `users.status` | `active`, `locked`, `suspended` | ভুল পাসওয়ার্ড/OTP সীমা পেরোলে সাময়িক `locked`; প্ল্যাটফর্ম নীতিভঙ্গে `suspended`। |
| **Invitation Status** | `staff_invitations.status` | `pending`, `accepted`, `expired`, `cancelled` | Owner পাঠালে `pending`; Staff OTP Verify + Password সেট করলে `accepted` (এবং `organization_members`-এ `active` রো তৈরি হয়)। |
| **Membership Status** | `organization_members.status` | `active`, `suspended`, `deactivated` | Invite accept-এ `active`; Owner দ্বারা সাময়িক `suspended` বা `deactivated`; Reactivate করলে পুনরায় `active`। |
| **Shop Status** | `organizations.status` | `active`, `suspended`, `deactivated` | `suspended`/`deactivated` হলে কোনো Member প্রবেশ করতে পারবেন না; অন্যান্য Active Shop চালু থাকবে; Reactivate করলে পুনরায় `active`। |
| **Customer Status** | `customers.status` | `active`, `archived` | Delete নিষিদ্ধ; Owner/Manager Archive ও Reactivate করবেন। |
| **Job Status** | `service_jobs.status` | `Pending`, `Assigned`, `In Progress`, `On Hold`, `Completed`, `Cancelled` | `On Hold` ও `Cancelled`-এ Predefined Reason (`Other`-এ Note) বাধ্যতামূলক; `On Hold` → Resume-এ `previous_status`; `Completed`/`Cancelled` Reopen নিষিদ্ধ। |
| **Payment Record Status** | `payments.status` | `valid`, `voided` | শুধু Owner `valid` → `voided` করতে পারবেন (Reason-সহ)। |
| **Job Payment Status** | Derived (`v_job_financial_summary`) | `Unbilled`, `No Charge`, `Unpaid`, `Partial`, `Paid` | Bill ও Valid `Net Paid` অনুযায়ী স্বয়ংক্রিয়ভাবে নির্ণীত। |
| **Refund Status** | `refunds.status` | `pending_approval`, `approved`, `rejected` | চূড়ান্ত হিসাব কেবল `approved`-এ প্রযোজ্য; Owner Approval বাধ্যতামূলক। |
| **Bill Correction Status** | `bill_correction_requests.status` | `pending`, `approved`, `rejected` | প্রতি `bill_id`-তে সর্বোচ্চ ১টি `pending` থাকতে পারবে। |
| **Payment Correction Status** | `payment_correction_requests.status` | `pending`, `approved`, `rejected` | Owner Approve করলে পুরোনো পেমেন্ট `voided` করে নতুন পেমেন্ট রেকর্ড করবেন। |
| **Support Session Status** | `support_access_sessions.status` | `requested`, `active`, `expired`, `closed_by_admin`, `revoked_by_owner`, `rejected` | `active` হলে `expires_at <= starts_at + 60m`; সময় শেষে `expired`। |

---

## ১৩. Audit & Data Retention

1. **Zero Hard Delete নীতি:** `customers`, `organization_members`, `service_jobs`, `job_bills`, `payments`, `refunds`, `*_history` এবং `audit_logs` টেবিলে কোনো ব্যবহারকারী বা অ্যাপ্লিকেশন `DELETE` করতে পারবে না (RLS, Role Privilege এবং `BEFORE DELETE` ট্রিগার দ্বারা `DELETE` নিষিদ্ধ)।
2. **Append-Only ও Strict Update Guard:** `audit_logs`, `job_status_history`, `job_technician_history`, `bill_correction_history` টেবিলগুলোতে কেবল `INSERT` এবং `SELECT` অনুমোদিত; `UPDATE` ও `DELETE` সম্পূর্ণভাবে নিষিদ্ধ। এছাড়া `payments` টেবিলে `BEFORE UPDATE` গার্ড নিশ্চিত করবে যে কেবল `(bill_id NULL -> valid bill_id)` লিংক এবং Owner কর্তৃক `(status 'valid' -> 'voided')` ছাড়া `amount`, `payment_method`, `payment_date`, `collected_by_member_id`, `recorded_by_member_id` বা `entry_at` কখনো পরিবর্তন করা যাবে না; এবং `refunds` টেবিলে `approved`/`rejected` হওয়ার পর আর কোনো পরিবর্তন অনুমোদিত থাকবে না।
3. **বাধ্যতামূলক অডিট তথ্য:** প্রতিটি গুরুত্বপূর্ণ ইভেন্টে (Payment Void/Reverse, Bill Correction, Refund Approval, Job Status Change, Primary Replacement, Staff Suspend/Deactivate/Reactivate, Shop Deactivate, Super Admin Support Access) সংরক্ষিত হবে: **Actor (`user_id`, `member_id`, `role`), `created_at` (Server Timestamp), `action`, `reason` ও Old/New JSONB Snapshot**।

---

## ১৪. Transaction Safety (Concurrency & Race Condition Prevention)

একই জবে দুজন ব্যক্তি (যেমন: Manager ও Permitted Technician) একই সাথে পেমেন্ট এন্ট্রি দিলে অথবা একজন Payment দেওয়ার মুহূর্তে আরেকজন Bill Correction করলে Overpayment বা হিসাব গরমিল হওয়ার ঝুঁকি থাকে। এটি প্রতিরোধে নিচের ব্যবস্থা নেওয়া হবে:

1. **Parent-Row Serialization (`SELECT ... FOR UPDATE`):**
   - Payment Record, Payment Void, Bill Create/Edit, Bill Correction Approval এবং Refund Approval—এই প্রতিটি ফাংশন একটি **একক ACID Database Transaction**-এর ভেতরে প্রথমে `service_jobs` টেবিলের সংশ্লিষ্ট `job_id` সারিটিকে **`FOR UPDATE`** লক করবে।
   - ফলে একই জবের ওপর সমান্তরাল দুটি আর্থিক লেনদেন কখনোই একসাথে চলবে না—একটি সম্পন্ন হয়ে Commit হওয়ার পর দ্বিতীয়টি আপডেটেড `Net Paid` ও `Due` দেখে ভ্যালিডেশন চালাবে; দ্বিতীয়টি `Due`-এর বেশি হলে তৎক্ষণাৎ Reject হবে!
   - **Refund Over-Refunding প্রতিরোধ:** Refund Request তৈরি এবং Owner Approval—উভয় ধাপেই `service_jobs` রো লক করে `Current Refundable Amount` পুনরায় যাচাই হবে। বিশেষত Approval-এর সময় `new_refund_amount <= MAX(Net Paid - Effective Final Bill, 0)` (বা `Cancelled`/`No Charge`-এ `<= Net Paid`) নিশ্চিত করা হবে, যাতে একাধিক Request একসাথে অনুমোদিত হয়ে মোট পেমেন্টের চেয়ে বেশি Refund হয়ে না যায়।
2. **Atomic Primary Replacement:**
   - Supporting Technician-কে `primary`-তে Promote করা এবং পূর্ববর্তী Primary-কে সরানো বা `supporting` করা একটি একক ACID ট্রানজ্যাকশনে সম্পন্ন হবে, যাতে মাঝপথে কখনো জব Primary-বিহীন না হয়ে যায়।
3. **Atomic Job Number Generation:**
   - জব তৈরির সময় `organization_counters` সারি লক করে (`last_job_sequence + 1`) `job_number` তৈরি করা হবে—ফলে পাশাপাশি দুটি জবে কখনো ডুপ্লিকেট জব নম্বর পড়বে না।
4. **Idempotency Protection (Mandatory for Mobile / Weak Network):**
   - ধীরগতির মোবাইল নেটওয়ার্কে ডাবল-ট্যাপ বা রিট্রাইয়ের কারণে ডুপ্লিকেট Payment বা Refund এড়াতে `payments` ও `refunds` টেবিলে `idempotency_key` (`UNIQUE (organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL`) অন্তর্ভুক্ত করা হয়েছে।

---

## ১৫. Security Considerations

1. **Password & OTP Hardening:**
   - OTP কোড Plain Text-এ নয়, Cryptographic Hash (`otp_hash`) হিসেবে সংরক্ষিত থাকবে; সর্বোচ্চ ৫ বার ভুল প্রচেষ্টায় OTP বাতিল হবে এবং SMS পাঠানোর ক্ষেত্রে Rate Limiting থাকবে।
   - Password >= ৮ অক্ষর এবং কেবল Secure Hash হিসেবে `auth.users`-এ থাকবে।
2. **Privilege Escalation প্রতিরোধ:**
   - `organization_members`-এ নিজের `role`, `can_collect_payment` বা `status` ব্যবহারকারী নিজে আপডেট করতে পারবেন না; সব সংবেদনশীল মিউটেশন `service_role` Edge Function / Trusted RPC-তে কঠোর রোল যাচাইয়ের পর সম্পন্ন হবে।
   - `is_platform_super_admin` কেবল প্ল্যাটফর্ম অ্যাডমিন ম্যানেজমেন্টের বাইরে থেকে পরিবর্তন করা যাবে না।
3. **Cross-Tenant Data Leak প্রতিরোধ:**
   - Composite Foreign Key + `organization_id` RLS ফিল্টার + Support Session-এ `now() < expires_at` বাধ্যতামূলক করা হবে।
   - ফ্রন্টএন্ডে কেবল Public/Publishable Key থাকবে; `service_role` Key কখনো ক্লায়েন্টে যাবে না।

---

## ১৬. Future Scalability

1. **Multi-Shop ও High-Volume Growth:** সব বড় টেবিলে `(organization_id, created_at DESC)` ইনডেক্স এবং Cursor Pagination থাকায় হাজারো Shop ও লক্ষ লক্ষ Job-এও কোয়েরি দ্রুত থাকবে।
2. **Audit Log Partitioning (Future):** `audit_logs` ও `job_status_history` সময়ের সাথে বিশাল হলে PostgreSQL Declarative Range Partitioning (প্রতি বছর/মাসে `created_at` অনুযায়ী) সহজে প্রয়োগ করা যাবে—কারণ এগুলোর PK `bigint` ও `created_at` ভিত্তিক।
3. **PWA & Android App Readiness:** সব বিজনেস লজিক, ফর্মুলা ও নিরাপত্তা PostgreSQL/Edge লেয়ারে থাকায় ভবিষ্যতের PWA এবং Native Android অ্যাপ একই ডেটাবেজ ও API নির্ভয়ে ব্যবহার করতে পারবে।
4. **Connection Scaling:** Supabase Supavisor Transaction Pooling ব্যবহার করে Serverless/Edge Function ও মোবাইল ক্লায়েন্টের উচ্চ সমান্তরাল চাপ সামলানো যাবে।

---

## ১৭. Assumptions & Risks

### ক. ডিজাইনে গৃহীত Assumptions
1. **Invitation বনাম Membership রো:** `staff_invitations` আলাদা টেবিল হিসেবে রাখা হয়েছে, যাতে আমন্ত্রিত ব্যক্তি OTP যাচাই ও পাসওয়ার্ড সেট না করা পর্যন্ত `organization_members`-এ কোনো অসমাপ্ত/অব্যবহৃত স্টাফ রো না জমে (এবং কেবল `accepted` হলেই `organization_members`-এ `active` রো তৈরি হয়)।
2. **Job-Level Bill & Payment Linking:** Advance Payment Bill-এর আগেও নেওয়া যায় বলে `payments.job_id` বাধ্যতামূলক এবং `payments.bill_id` ঐচ্ছিক রাখা হয়েছে; Bill তৈরি হওয়ার পর ওই জবের পূর্ববর্তী Valid পেমেন্টগুলোতে `bill_id` লিংক করে দেওয়া হবে।
3. **Timezone Standard:** `payment_date <= Today` যাচাইয়ের ক্ষেত্রে বাংলাদেশের স্ট্যান্ডার্ড টাইমজোন **`Asia/Dhaka` (UTC+6)** কে রেফারেন্স তারিখ হিসেবে ধরা হবে, যাতে রাত ১২টার পর আন্তর্জাতিক UTC তারিখের সাথে বাংলাদেশের ব্যবসার তারিখের অমিল না হয়।
4. **Single Primary Key Standard:** `users.id` Supabase Auth `auth.users.id` (`uuid`, সাধারণত UUIDv4)-এর সাথে 1:1 সামঞ্জস্যপূর্ণ থাকবে; বাকি কোর টেবিলগুলোতে Pure PL/pgSQL RFC 9562 UUIDv7 ফাংশন (অথবা PG 18 Native `uuidv7()`) ব্যবহৃত হবে যাতে কোনো এক্সটারনাল সি-এক্সটেনশনের ওপর নির্ভর করতে না হয়।

### খ. Remaining Database Risks
1. **Timezone Mismatch (`UTC` vs `Asia/Dhaka`):** `payment_date` ও ড্যাশবোর্ডের "Today's Jobs / Collection" হিসাব যদি `UTC` অনুযায়ী হয় তবে বাংলাদেশের সকাল ৬টা পর্যন্ত আগের দিন দেখাবে। *(প্রতিকার: সব তারিখ/রিপোর্ট কোয়েরিতে স্পষ্টভাবে `AT TIME ZONE 'Asia/Dhaka'` ব্যবহার করতে হবে।)*
2. **Clock Skew ও Concurrent Support Session Expiry:** ১ ঘণ্টার Support Access শেষ হওয়ার মুহূর্তে চলমান কোয়েরি যেন মেয়াদোত্তীর্ণ সেশনে না চলে, সেজন্য কেবল অ্যাপ্লিকেশন টাইমার নয়—প্রতিটি RLS `SELECT` পলিসিতে `now() < expires_at` সরাসরি চেক করতে হবে।
3. **Long-running Transactions:** কোনো রিপোর্ট কোয়েরি বা ব্যাচ কাজ যেন `service_jobs` রো লক করে না রাখে—সেজন্য কেবল আর্থিক Write অপারেশনেই সংক্ষিপ্ত (`< 100ms`) `FOR UPDATE` ট্রানজ্যাকশন ব্যবহার করতে হবে।
4. **Duplicate Mobile Lookup Performance:** বড় দোকানে হাজার হাজার কাস্টমার থাকলে `normalized_mobile` সার্চ যেন ধীর না হয়, সেজন্য ইনসার্ট/আপডেটের সময়ই অ্যাপ্লিকেশন/ট্রিগার দিয়ে `normalized_mobile` তৈরি করে B-Tree ইনডেক্সে রাখতে হবে।
