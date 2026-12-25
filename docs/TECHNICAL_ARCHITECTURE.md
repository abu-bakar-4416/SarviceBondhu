# ServiceBondhu — Technical Architecture

> **সংস্করণ:** v2.0 (Aligned with Final MVP Business Rules)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)  
> **বর্তমান অবস্থা:** Architecture Blueprint (React + Vite + TypeScript + Tailwind CSS ভিত্তিক প্রাথমিক UI ফাউন্ডেশন রয়েছে; Backend, Database Schema এবং API ইন্টিগ্রেশন এখনো তৈরি হয়নি। এই নথিতে কেবল Conceptual Entity ও Relationship সংজ্ঞায়িত করা হয়েছে—কোনো SQL বা Schema কোড নয়।)

---

## ১. টেক স্ট্যাক ও ভিত্তি (Technology Stack)

| স্তর (Layer) | প্রযুক্তি | ব্যবহার ও কারণ |
|---|---|---|
| **Frontend Framework** | **React 19 + TypeScript** | টাইপ-সেফ UI ডেভেলপমেন্ট, কম বাগ এবং বড় কোডবেস মেইনটেইনেবিলিটি। |
| **Build Tool** | **Vite** | দ্রুত হট-রিলোড এবং হালকা প্রোডাকশন বান্ডেল, যা বাংলাদেশের ধীর গতির মোবাইল ইন্টারনেটেও দ্রুত লোড হয়। |
| **Styling & Icons** | **Tailwind CSS + Lucide Icons** | [DESIGN_SYSTEM.md](file:///home/abubakar/meramot/docs/DESIGN_SYSTEM.md)-এর টোকেন ও রেসপন্সিভ ব্রেকপয়েন্ট সামঞ্জস্যপূর্ণভাবে প্রয়োগ। |
| **Backend & Database** | **Supabase (PostgreSQL + Auth + Edge Functions + Storage)** | এন্টারপ্রাইজ PostgreSQL, Row-Level Security (RLS), কেন্দ্রীয় Auth এবং Edge Functions-এর মাধ্যমে নিরাপদ সার্ভার-সাইড বিজনেস লজিক। |
| **OTP & SMS Integration** | **Supabase Edge Functions + Local SMS Gateway** | Owner Self-Registration, Staff OTP Invitation এবং Password Reset-এর জন্য রেট-লিমিটেড ও সময়-সীমাবদ্ধ OTP যাচাই। |
| **Future Mobile** | **PWA (Phase 2) ও Android App (Phase 3)** | একই Supabase Backend, RLS ও বিজনেস লজিক শেয়ার করে মোবাইল অ্যাপ তৈরি। |

---

## ২. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["React + Vite Web App (Shop Workspace & Super Admin Console)"]
        PWA["PWA Layer (Phase 2)"]
        Android["Android App (Phase 3)"]
    end

    subgraph Security["Server & Edge Authorization Layer"]
        Auth["Central Auth (Mobile + Secure Password Hash + OTP)"]
        Edge["Supabase Edge Functions (OTP, Registration, Corrections, Refunds, Support Access)"]
        API["PostgREST Data API"]
    end

    subgraph Data["PostgreSQL + Row-Level Security (RLS)"]
        Core[("Tenant Data (organization_id isolated)")]
        Audit[("Immutable Audit Logs & Histories")]
    end

    Web --> Auth
    Web --> Edge
    Web --> API
    PWA --> API
    Android --> API
    Auth --> Core
    Edge --> Core
    Edge --> Audit
    API --> Core
```

---

## ৩. Central Authentication, OTP & Multi-Shop Membership

### ক. Central Authentication & Password Security
- **একক কেন্দ্রীয় পরিচয় (`User`):** প্রতিটি মানুষের মোবাইল নম্বর ভিত্তিক একটি কেন্দ্রীয় Auth অ্যাকাউন্ট থাকবে।
- **Password Policy:** Owner এবং Staff প্রত্যেকে Mobile OTP যাচাইয়ের পর কমপক্ষে **৮ অক্ষরের** Password সেট করবেন। Password কখনো Plain Text-এ রাখা হবে না; Auth সিস্টেমে **Secure Hash** (যেমন bcrypt/Argon2) ব্যবহার হবে।
- **OTP Authentication Flows:**
  1. **Owner Self-Registration:** মোবাইল নম্বর → OTP প্রেরণ ও যাচাই → Password সেট → নতুন `Organization` এবং `Owner` Membership তৈরি।
  2. **Staff Invitation:** Owner স্টাফের নাম, মোবাইল নম্বর ও Role দিয়ে আমন্ত্রণ জানান → OTP Invitation প্রেরণ → Staff OTP যাচাই করে >= ৮ অক্ষরের Password সেট করেন → Membership `Active` হয়।
  3. **OTP Password Reset:** Forgot Password → Mobile OTP যাচাই → নতুন >= ৮ অক্ষরের Password সেট।
- **OTP Security:** প্রতিটি OTP সময়-সীমাবদ্ধ হবে এবং Brute-force রোধে Attempt Limit ও Resend Cooldown থাকবে।

### খ. Multi-Shop Membership & Context Switching
- একটি কেন্দ্রীয় `User` একাধিক `Organization` (Shop)-এর `Organization Member` হতে পারবেন।
- প্রতিটি Shop-এ তাঁর **Role** (`owner`, `manager`, `technician`) এবং Technician হলে **`can_collect_payment`** ফ্ল্যাগ আলাদা থাকবে।
- **Active Shop Context:** লগইনের পর ব্যবহারকারী তাঁর Active Shop-গুলোর মধ্যে একটি Shop নির্বাচন করবেন। সব API রিকোয়েস্টে সক্রিয় `organization_id` পাঠানো হবে এবং সার্ভার/RLS যাচাই করবে ওই Shop-টি `Active` কি না এবং ব্যবহারকারীর Membership ওই Shop-এ `Active` কি না।
- Shop Switch করলে ক্লায়েন্ট স্টেট/ক্যাশ সম্পূর্ণ রিফ্রেশ হবে যাতে এক Shop-এর ডেটা অন্য Shop-এর স্ক্রিনে না দেখায়।

---

## ৪. Organization Isolation, RBAC ও Database-Level Security (RLS)

1. **Strict Tenant Isolation (`organization_id`):**
   - প্রতিটি Shop-ভিত্তিক এনটিটিতে `organization_id` থাকা বাধ্যতামূলক।
   - PostgreSQL-এ Exposed `public` স্কিমার প্রতিটি টেবিলে **Row-Level Security (RLS)** চালু থাকবে।
2. **Role-Based Access Control (RBAC) — Server-First:**
   - ব্যবহারকারীর নিজের এডিটযোগ্য metadata-র ওপর কখনোই রোল নির্ভর করবে না; রোল ও পারমিশন যাচাই হবে সার্ভার-নিয়ন্ত্রিত `organization_members` / `platform_admins` থেকে।
   - **Shop Deactivation Enforcement:** `organizations.status != 'active'` হলে ওই Shop-এর কোনো Member (Owner/Manager/Technician) কোনো ডেটা Read বা Write করতে পারবেন না (অন্য Active Shop-গুলোতে অ্যাক্সেস চালু থাকবে)।
   - **Staff Deactivation Enforcement:** `organization_members.status != 'active'` হলে ওই Staff সংশ্লিষ্ট Shop-এ প্রবেশ ও API কল করতে পারবেন না; তবে তাঁর অতীত Job/Payment রেকর্ড অক্ষত থাকবে।
3. **Technician Data Boundary:**
   - RLS এবং Edge Function নিশ্চিত করবে যে Technician কেবল নিজের অ্যাসাইন করা (`job_technicians`-এ থাকা) Job এবং ওই জবের Customer ও Appliance দেখতে পারবেন; Financial Dashboard, অন্যের জব, বা Bill তৈরি/এডিট করতে পারবেন না।
   - Payment Record করার সময় সার্ভার যাচাই করবে: `organization_members.can_collect_payment = true`, টেকনিশিয়ান জবে অ্যাসাইনড আছেন এবং মাধ্যম কেবল `Cash`, `bKash` বা `Nagad`।
   - Primary vs Supporting যাচাই: Job Status পরিবর্তন করলে সার্ভার যাচাই করবে ব্যবহারকারী Owner, Manager অথবা ওই জবের `Primary` Technician কি না (`Supporting` হলে Status আপডেট ব্লক)।

---

## ৫. Conceptual Entities & Relationships (No SQL / Schema Code)

নিচে Final Business Rules বাস্তবায়নের জন্য প্রয়োজনীয় Conceptual Entity ও তাদের সম্পর্ক নির্ধারণ করা হলো:

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERS : "belongs to many shops"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "has staff & owners"
    ORGANIZATIONS ||--o{ CUSTOMERS : "owns"
    CUSTOMERS ||--o{ APPLIANCES : "owns"
    ORGANIZATIONS ||--o{ SERVICE_JOBS : "manages"
    CUSTOMERS ||--o{ SERVICE_JOBS : "requests"
    APPLIANCES ||--o{ SERVICE_JOBS : "serviced in"
    SERVICE_JOBS ||--o{ JOB_TECHNICIANS : "assigned primary & supporting"
    ORGANIZATION_MEMBERS ||--o{ JOB_TECHNICIANS : "works on"
    SERVICE_JOBS ||--o| JOB_BILLS : "has one bill"
    JOB_BILLS ||--o{ BILL_CORRECTION_REQUESTS : "amended via"
    SERVICE_JOBS ||--o{ PAYMENTS : "receives payments"
    PAYMENTS ||--o{ PAYMENT_CORRECTION_REQUESTS : "corrected via"
    SERVICE_JOBS ||--o{ REFUNDS : "refunded via"
    ORGANIZATIONS ||--o{ SUPPORT_ACCESS_SESSIONS : "grants temporary access"
```

### কোর এনটিটি ও দায়িত্ব তালিকা

1. **`users` (Central Identity):** `id`, `mobile_number` (unique), `full_name`, `password_hash`, `is_platform_super_admin`, `created_at`।
2. **`otp_verifications` / `staff_invitations`:** `mobile_number`, `purpose` (`registration`, `staff_invite`, `password_reset`), `otp_hash`, `expires_at`, `attempts`, `organization_id` (invite-এর ক্ষেত্রে), `target_role`, `status`।
3. **`organizations` (Shops):** `id`, `name`, `phone`, `address`, `logo_url`, `status` (`active`, `deactivated`), `subscription_plan`, `subscription_status`, `subscription_expires_at`, `created_by`, `created_at`।
4. **`organization_members` (Multi-Shop Role & Permissions):** `id`, `organization_id`, `user_id`, `role` (`owner`, `manager`, `technician`), `can_collect_payment` (boolean — টেকনিশিয়ানের জন্য), `specialization`, `status` (`invited`, `active`, `suspended`), `deactivated_at`, `created_at`।
5. **`customers`:** `id`, `organization_id`, `name`, `mobile_number` (non-unique within shop — duplicate warning অ্যাপ্লিকেশন/কুইক-চেক দিয়ে), `alt_phone`, `address`, `area`, `notes`, `status` (`active`, `archived`), `archived_at`, `archived_by`, `created_at`। *(স্থায়ী Delete নেই।)*
6. **`appliances`:** `id`, `organization_id`, `customer_id`, `appliance_type`, `brand`, `model`, `serial_number`, `installation_date`, `warranty_expiry_date`, `created_at`।
7. **`service_jobs`:** `id`, `organization_id`, `job_number`, `customer_id`, `appliance_id`, `follow_up_of_job_id` (nullable — Follow-up লিংক), `service_type`, `issue_description`, `priority`, `status` (`Pending`, `Assigned`, `In Progress`, `On Hold`, `Completed`, `Cancelled`), `previous_status` (`On Hold` থেকে Resume-এর জন্য), `status_reason_code` (`Cancel` বা `On Hold` Predefined Reason), `status_reason_note` (`Other` হলে বাধ্যতামূলক), `scheduled_at`, `completed_at`, `created_by`, `created_at`।
8. **`job_technicians` & `job_technician_history` (Multi-Technician Assignment):**
   - `job_technicians`: `job_id`, `member_id`, `assignment_role` (`primary`, `supporting`), `assigned_by`, `assigned_at`। (সার্ভার-সাইড কনস্ট্রেইন্ট: সক্রিয় Assignment থাকলে প্রতিটি জবে ঠিক ১ জন `primary` থাকবেন; Supporting থাকা অবস্থায় Primary Replace না করে Primary রিমুভ করা যাবে না।)
   - `job_technician_history`: `job_id`, `member_id`, `action` (`assigned`, `promoted_to_primary`, `demoted_to_supporting`, `unassigned`), `actor_member_id`, `reason`, `created_at`।
9. **`job_status_history` & `job_work_notes`:** প্রতিটি স্ট্যাটাস পরিবর্তন (`from_status`, `to_status`, `reason_code`, `reason_note`, `is_workflow_exception`, `changed_by`, `created_at`) এবং Primary/Supporting টেকনিশিয়ানের Work Updates সংরক্ষণ।
10. **`job_bills` (Bill Separation):** `id`, `organization_id`, `job_id` (unique — প্রতি জবে ১টি প্রধান বিল), `bill_type` (`simple`, `detailed`), `total_amount` (simple), `service_charge`, `parts_cost`, `fixed_discount` (detailed), `final_bill`, `created_by`, `updated_at`।
    - Server-side formula ও validation: `final_bill = total_amount` (simple) অথবা `(service_charge + parts_cost) - fixed_discount` (detailed); `fixed_discount <= subtotal`, সব মান `>= 0`।
11. **`bill_correction_requests` & `bill_correction_history`:** `id`, `organization_id`, `bill_id`, `requested_by`, `reviewed_by` (Owner), `status` (`pending`, `approved`, `rejected`), `reason`, `old_bill_snapshot`, `new_bill_snapshot`, `review_note`, `created_at`, `reviewed_at`। (Owner সরাসরি সংশোধন করলে সরাসরি `approved` হিসেবে History-তে লিপিবদ্ধ হবে।)
12. **`payments` (Advance, Partial & Valid Payments):** `id`, `organization_id`, `job_id`, `amount` (`> 0`), `payment_method` (`Cash`, `bKash`, `Nagad`, `Rocket`, `Bank Transfer`), `transaction_id`, `reference_note`, `payment_date` (`<= today`, backdated allowed), `entry_at` (server timestamp), `collected_by_member_id`, `recorded_by_member_id`, `status` (`valid`, `voided`), `voided_by`, `voided_at`, `void_reason`। *(কোনো Delete নেই।)*
13. **`payment_correction_requests`:** `id`, `organization_id`, `payment_id`, `requested_by` (Manager), `reviewed_by` (Owner), `status` (`pending`, `approved`, `rejected`), `reason`, `proposed_details`, `review_note`, `created_at`, `reviewed_at`।
14. **`refunds` (Refund Management):** `id`, `organization_id`, `job_id`, `refund_trigger` (`job_cancelled`, `no_charge`, `bill_correction_excess`), `amount` (`> 0`), `refund_method`, `refund_date`, `reason`, `status` (`pending_approval`, `approved`, `rejected`), `requested_by`, `approved_by` (Owner), `processed_at`, `created_at`। *(Refund History অপরিবর্তনীয়।)*
15. **`support_access_sessions` (Super Admin Support Access):** `id`, `organization_id`, `super_admin_user_id`, `reason`, `status` (`requested`, `active`, `expired`, `closed_by_admin`, `revoked_by_owner`, `rejected`), `approved_by_owner_id`, `starts_at`, `expires_at` (সর্বোচ্চ `starts_at + 60 minutes`), `ended_at`, `created_at`।
16. **`audit_logs` (Immutable Central Audit Trail):** `id`, `organization_id` (nullable কেবল প্ল্যাটফর্ম-লেভেল অ্যাকশনের জন্য), `actor_user_id`, `actor_role`, `support_session_id` (nullable), `entity_type`, `entity_id`, `action`, `old_data`, `new_data`, `reason`, `created_at`।

---

## ৬. গুরুত্বপূর্ণ আর্কিটেকচারাল প্রবাহসমূহ

### ক. Advance Payment, Bill, Void ও Refund গণনা আর্কিটেকচার
- আর্থিক Integrity নিশ্চিত করতে `Total Paid`, `Total Refunded`, `Net Paid`, `Due` এবং `Refundable Amount` সার্ভার-সাইডে হিসাব (বা Derived/Transactional Consistency) বজায় রাখা হবে:
  - `Total Paid` = `payments` যেখানে `status = 'valid'`
  - `Total Refunded` = `refunds` যেখানে `status = 'approved'`
  - `Net Paid = Total Paid - Total Refunded`
  - `Due` (যখন `job` Cancelled নয় এবং বিল তৈরি আছে): `max(0, final_bill - Net Paid)`
  - `Refundable Amount`:
    - `job.status = 'Cancelled'` বা `final_bill = 0` (`No Charge`) হলে: `Net Paid`
    - অন্যথায় (`Net Paid > final_bill` হলে): `Net Paid - final_bill`
- বিল তৈরি থাকলে নতুন Payment নেওয়ার সময় সার্ভার এটমিক্যালি যাচাই করবে: `new_payment_amount <= current_due` (Overpayment রোধ)।

### খ. Super Admin Temporary Read-Only Support Access আর্কিটেকচার
- সাধারণ অবস্থায় Platform Super Admin কেবল `organizations`, `subscription` মেটাডেটা এবং `support_access_sessions` দেখতে পারবেন; Tenant টেবিলগুলোতে (`customers`, `appliances`, `service_jobs`, `job_bills`, `payments`, `refunds`) কোনো প্রবেশাধিকার থাকবে না।
- Owner Support Request Approve করলে `support_access_sessions`-এ `starts_at` ও `expires_at = starts_at + 60 minutes` সেট হবে।
- Read-only RLS পলিসি চেক করবে: সেশন `active` আছে কি না এবং `now() < expires_at` কি না। কেবল `SELECT` অনুমোদিত থাকবে; যেকোনো `INSERT`/`UPDATE`/`DELETE` ব্লক থাকবে।
- ১ ঘণ্টা পার হলে অথবা Super Admin/Owner বন্ধ করলে সেশন তাৎক্ষণিক অকার্যকর হবে; সব Read/Diagnostic ভিউ অ্যাক্টিভিটি `audit_logs`-এ যুক্ত হবে।

### গ. Data Retention & Immutability
- সিস্টেমে **Soft-Archive** (Customer-এর জন্য) এবং **Deactivate/Void** (Staff, Shop, Payment-এর জন্য) নীতি ব্যবহৃত হবে; কোনো আর্থিক রেকর্ড, Refund, Status History, Assignment History বা Audit Log কখনোই Hard Delete করা হবে না।

---

## ৭. Frontend Modular Structure

```text
src/
├── app/                  # Router, Auth & Shop Context Providers, Role Guards, App Shell
├── components/
│   ├── ui/               # Design System ভিত্তিক Reusable UI (Button, Input, Table, Modal, Drawer, Badge, Alert)
│   └── layout/           # Sidebar, Topbar (Active Shop Switcher + Quick Action), MobileDrawer
├── i18n/                 # Bangla-first (bn default, en fallback) I18nProvider, locales/bn.ts, locales/en.ts, storage.ts
├── features/             # বিজনেস ডোমেইন অনুযায়ী মডিউল
│   ├── auth/             # Login, Owner Registration + OTP, Accept Invite, OTP Password Reset, Select Shop
│   ├── super-admin/      # Shop Management, Subscription, Support Access Console
│   ├── dashboard/        # Role-based Dashboard (Owner, Manager, Technician)
│   ├── customers/        # Customers, Archive/Reactivate, Duplicate Warning, 360 Details
│   ├── appliances/       # Appliances Registry & History
│   ├── jobs/             # Service Jobs, 6 Statuses, Primary/Supporting Assignment, Reasons, Follow-up
│   ├── technicians/      # Staff Management, Per-Tech Payment Permission, Suspend/Reactivate
│   ├── billing/          # Simple/Detailed Bills, Payments, Void/Reverse, Refunds
│   ├── approvals/        # Bill & Payment Correction Requests, Refund Approvals
│   ├── history/          # Service History & Job Audit Timeline
│   └── settings/         # Business Profile, Support Access Approval, My Security
├── services/             # Supabase client, Edge Function callers & API wrappers
├── hooks/                # Shared hooks (useShopContext, useRolePermissions, useDebounce)
├── types/                # Shared TypeScript interfaces matching business entities
└── utils/                # Formatters (৳ currency, BD 01XXXXXXXXX normalization, dates) & Zod validation
```
