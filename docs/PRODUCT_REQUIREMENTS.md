# ServiceBondhu — Product Requirements Document (PRD)

> **সংস্করণ:** v2.0 (Aligned with Final MVP Business Rules)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)  
> **মূলনীতি:** অপ্রয়োজনীয় জটিলতা ছাড়া বাংলাদেশের সার্ভিসিং ব্যবসার বাস্তব চাহিদা অনুযায়ী নির্ভুল, নিরাপদ ও অডিটযোগ্য Multi-Tenant SaaS প্রোডাক্ট স্পেসিফিকেশন।

---

## ১. Functional Requirements (কার্যকরী চাহিদাসমূহ)

### FR-1: Shop Registration, Authentication & Multi-Shop Access
1. **Owner Self-Registration:** নতুন Shop Owner মোবাইল নম্বর দিয়ে রেজিস্ট্রেশন করবেন, Mobile OTP Verify করে অ্যাকাউন্ট সক্রিয় করবেন এবং কমপক্ষে ৮ অক্ষরের Password সেট করবেন (Database-এ Secure Hash হিসেবে সংরক্ষিত হবে)।
2. **Super Admin Shop Creation:** Platform Super Admin নতুন Shop Account তৈরি করতে পারবেন; Owner OTP Verify করে Password সেট করবেন।
3. **Password Reset:** Mobile OTP Verification-এর মাধ্যমে Password Reset করা যাবে।
4. **Multi-Shop Membership:** একজন User একাধিক Shop-এ আলাদা Role ও Permission নিয়ে যুক্ত থাকতে পারবেন। লগইনের পর Active Shop-গুলোর তালিকা থেকে Shop নির্বাচন করবেন এবং কর্মরত অবস্থায় Shop Switcher দিয়ে Active Shop বদলাতে পারবেন (Deactivated Shop-এ প্রবেশ সম্পূর্ণ বন্ধ থাকবে)।

### FR-2: Staff Management & Technician Payment Permission
1. কেবল **Shop Owner** Manager ও Technician অ্যাকাউন্ট তৈরি করতে পারবেন (নাম, মোবাইল নম্বর, Role)।
2. **OTP Invitation**-এর মাধ্যমে Staff অ্যাকাউন্ট চালু হবে এবং Staff OTP Verify করে >= ৮ অক্ষরের Password তৈরি করবেন।
3. Owner প্রতিটি Technician-এর জন্য **আলাদাভাবে (Per-Technician)** Payment Collection Permission চালু বা বন্ধ করতে পারবেন (Manager এটি বদলাতে পারবেন না)।
4. Owner Staff অ্যাকাউন্ট **Suspend/Deactivate** ও **Reactivate** করতে পারবেন। Deactivate হলে সংশ্লিষ্ট Shop-এ লগইন বন্ধ হবে, কিন্তু পূর্বের সব Job ও Payment History অক্ষত থাকবে এবং অসমাপ্ত Job অন্য Active Technician-কে Assign করা যাবে।

### FR-3: Customer & Appliance Management
1. Owner ও Manager Customer তৈরি, সম্পাদনা, **Archive** এবং পুনরায় **Active (Reactivate)** করতে পারবেন। Customer স্থায়ীভাবে **Delete করা যাবে না**।
2. Archived Customer-এর পূর্বের Job, Bill, Payment ও Refund History অক্ষত থাকবে; তবে Reactivate না করা পর্যন্ত নতুন Job তৈরি করা যাবে না।
3. একই Shop-এ একাধিক Customer একই Mobile Number ব্যবহার করতে পারবেন। Duplicate Mobile Number দিলে Warning দেখাবে, তবে প্রতিটি Customer-এর আলাদা Profile তৈরি করা যাবে।
4. Owner ও Manager প্রতিটি Customer-এর অধীনে Appliance (`AC`, `Refrigerator`, `RO Purifier`, `IPS`, `Other`) নিবন্ধন ও সম্পাদনা করতে পারবেন।
5. Technician কেবল নিজের অ্যাসাইন করা Job-এর সাথে যুক্ত Customer ও Appliance তথ্য দেখতে পারবেন।

### FR-4: Service Job Management & Multi-Technician Assignment
1. কেবল Owner ও Manager নতুন Service Job তৈরি ও Technician Assign/Replace করতে পারবেন।
2. একটি Job-এ একাধিক Technician Assign করা যাবে: অবশ্যই **১ জন Primary Technician** এবং ০ বা ততোধিক **Supporting Technician**।
3. Primary Technician Job Status পরিবর্তন ও Notes/Updates দিতে পারবেন; Supporting Technician কেবল Notes/Updates দিতে পারবেন (Status পরিবর্তন করতে পারবেন না)।
4. **Primary Replacement নীতি:** Supporting Technician থাকা অবস্থায় Primary Technician-কে সরাতে হলে Owner বা Manager-কে Supporting-দের মধ্য থেকে নতুন Primary নির্বাচন করতে হবে—নতুন Primary নির্বাচন না করা পর্যন্ত পুরোনো Primary-কে সরানো যাবে না। কোনো Supporting না থাকলে একমাত্র Primary-কে Unassign করলে Job `Pending` হবে।
5. **Job Status (৬টি):** `Pending`, `Assigned`, `In Progress`, `On Hold`, `Completed`, `Cancelled`।
   - Normal Workflow: `Pending → Assigned → In Progress → Completed`।
   - `On Hold` ও `Cancelled`-এর জন্য Predefined Reason বাধ্যতামূলক (`Other` হলে বিস্তারিত Note বাধ্যতামূলক)।
   - `On Hold` থেকে Resume করলে Job আগের Status-এ ফিরবে।
   - `Completed` এবং `Cancelled` Job সরাসরি Reopen করা যাবে না; নতুন কাজের জন্য **Follow-up Job** তৈরি হবে।
   - Owner ও Manager বিশেষ প্রয়োজনে চলমান জবে Workflow ব্যতিক্রম করতে পারবেন (Reason বাধ্যতামূলক)।
   - Primary Technician কাজের ধাপে `Assigned → In Progress → Completed` এবং `On Hold` করতে পারবেন; জব `Cancelled` কেবল Owner ও Manager করবেন।
6. Status History এবং Technician Assignment History অপরিবর্তনীয়ভাবে সংরক্ষিত থাকবে।

### FR-5: Billing System
1. কেবল Owner ও Manager Simple ও Detailed Bill তৈরি ও সম্পাদনা করতে পারবেন (Technician বিল তৈরি বা এডিট করতে পারবেন না)।
2. **Simple Bill:** সরাসরি `Total Amount` এন্ট্রি (`Final Bill = Total Amount`)।
3. **Detailed Bill:** `Service Charge`, `Parts Cost` ও `Fixed Discount` এন্ট্রি (`Final Bill = Service Charge + Parts Cost - Discount`)।
4. Discount কেবল **Fixed Amount** হবে (Percentage নয়), `>= 0` এবং `<= Subtotal`।
5. কোনো Payment (`Total Paid > 0`) না হওয়া পর্যন্ত Simple ↔ Detailed Bill Type পরিবর্তন করা যাবে; Payment হয়ে গেলে সরাসরি Bill বা Bill Type পরিবর্তন করা যাবে না।
6. `Final Bill = 0` হলে Payment Status হবে **`No Charge`**।

### FR-6: Payment Management, Advance & Partial Payments
1. Job `Completed` হওয়ার আগেও Advance বা Partial Payment নেওয়া যাবে।
2. **Payment Methods:** Owner ও Manager: `Cash`, `bKash`, `Nagad`, `Rocket`, `Bank Transfer`। অনুমতিপ্রাপ্ত Technician: কেবল `Cash`, `bKash`, `Nagad` এবং কেবল নিজের অ্যাসাইন করা জবে।
3. Overpayment (`Payment > Due`) গ্রহণযোগ্য নয় (Bill তৈরি হওয়ার আগে Advance নেওয়া হলে পরবর্তীতে বিল কম হলে অতিরিক্ত অংশ Refund প্রক্রিয়ায় যাবে)।
4. প্রতিটি Payment-এ `Collected By`, `Recorded By`, `Amount`, `Payment Method`, `Payment Date` (Backdated অনুমোদিত, Future Date নিষিদ্ধ) এবং সার্ভারের `Entry Date/Time` সংরক্ষিত থাকবে।
5. Cash পেমেন্টে Transaction ID লাগবে না; Digital পেমেন্টে Transaction ID (অথবা না থাকলে Reference/Note) বাধ্যতামূলক।
6. হিসাব সূত্র: `Total Paid = সব Valid Payment-এর যোগফল`, `Total Refunded = সব Approved Refund-এর যোগফল`, `Net Paid = Total Paid - Total Refunded`, `Due = max(0, Final Bill - Net Paid)`।
7. **Payment Status:** `Unpaid`, `Partial`, `Paid`, `No Charge`।

### FR-7: Payment Correction, Bill Correction & Refund Management
1. **Payment Correction:** Payment সরাসরি Delete করা যাবে না। Manager **Payment Correction Request** পাঠাবেন → Owner Approve/Reject করবেন → Approve হলে Owner পুরোনো Payment **Void/Reverse** (Reason-সহ) করে সঠিক Payment রেকর্ড করবেন। Owner নিজেও সরাসরি Void/Reverse করতে পারবেন।
2. **Bill Correction:** Payment হওয়ার পর Bill পরিবর্তনের জন্য Manager **Bill Correction Request** পাঠাবেন → Owner Approve/Reject করবেন (অথবা Owner সরাসরি সংশোধন করবেন)। Reason বাধ্যতামূলক; Old Bill, New Bill ও History সংরক্ষিত থাকবে এবং `Due` পুনরায় হিসাব হবে। `New Final Bill < Net Paid` হলে অতিরিক্ত অংশ `Refundable Amount` হবে।
3. **Refund Management:** Job `Cancelled` হলে, `No Charge` (`Final Bill = 0`) হলে, বা Bill Correction-এ `Net Paid > Final Bill` হলে পূর্বের নেওয়া Advance/অতিরিক্ত টাকা **Owner Approval**-সাপেক্ষে Customer-কে Refund করতে হবে। Refund Amount, Date, Method ও Reason সংরক্ষণ বাধ্যতামূলক এবং Refund History কখনো মুছে ফেলা যাবে না।

### FR-8: Dashboard & Financial Visibility
1. **Shop Owner:** পূর্ণ বিজনেস ও Financial Dashboard (আয়, বকেয়া, রিফান্ড, জব ও টেকনিশিয়ান অবস্থা, Pending Correction/Refund Approvals)।
2. **Manager:** অপারেশনাল ও Financial Dashboard (দোকানের বিল, আদায়, বকেয়া, জব স্ট্যাটাস ও নিজ Request অবস্থা)।
3. **Technician:** কেবল নিজের Assigned/In-Progress/On-Hold/Completed জব ওভারভিউ; কোনো Financial Dashboard বা অন্য Technician-এর আর্থিক তথ্য দেখতে পারবেন না।

### FR-9: Platform Super Admin & Security Requirements
1. Super Admin Shop তৈরি, Active/Deactivate এবং Subscription পরিচালনা করবেন।
2. Owner-এর স্পষ্ট অনুমতি ছাড়া Super Admin কোনো Shop-এর Customer, Job, Payment বা Financial ডেটা দেখতে পারবেন না।
3. Support-এর প্রয়োজনে Owner-এর অনুমোদিত **সর্বোচ্চ ১ ঘণ্টার Read-only Support Access** থাকবে (Owner সময় বাড়াতে পারবেন, Super Admin আগে বন্ধ করতে পারবেন, ১ ঘণ্টা শেষে Auto-Expire হবে)। Reason, Access Time ও Activity Audit Log-এ সংরক্ষিত থাকবে।
4. সব Tenant ডেটা `organization_id` ও Database RLS দিয়ে সম্পূর্ণ isolated থাকবে এবং সব আর্থিক/অপারেশনাল পরিবর্তনের Immutable Audit Log থাকবে।

---

## ২. Role-Based Permissions Matrix

| মডিউল / সক্ষমতা | Super Admin | Shop Owner | Manager | Primary Technician | Supporting Technician |
|---|:---:|:---:|:---:|:---:|:---:|
| **Shop Self-Registration** | না | হ্যাঁ | না | না | না |
| **Shop Account তৈরি / Active-Deactivate / Subscription** | হ্যাঁ | না | না | না | না |
| **Support Access (Owner অনুমতিতে, সর্বোচ্চ ১ ঘণ্টা, Read-only)** | হ্যাঁ | অনুমোদন দেন | না | না | না |
| **Staff Management (তৈরি, Suspend/Deactivate, Reactivate)** | না | হ্যাঁ | না | না | না |
| **Technician Payment Permission চালু/বন্ধ** | না | হ্যাঁ | না | না | না |
| **Financial Dashboard দেখা** | না | হ্যাঁ | হ্যাঁ | না | না |
| **Customer (দেখা, যোগ, সম্পাদনা, Archive, Reactivate)** | না | হ্যাঁ | হ্যাঁ | শুধু দেখা (নিজের জব) | শুধু দেখা (নিজের জব) |
| **Customer স্থায়ী Delete** | না | না | না | না | না |
| **Appliance (যোগ, সম্পাদনা, দেখা)** | না | হ্যাঁ | হ্যাঁ | শুধু দেখা (নিজের জব) | শুধু দেখা (নিজের জব) |
| **Job তৈরি, Technician Assign ও Primary Replacement** | না | হ্যাঁ | হ্যাঁ | না | না |
| **Job Status পরিবর্তন** | না | হ্যাঁ (সবসময়) | হ্যাঁ (সবসময়) | হ্যাঁ (নিজের জবে; Cancel নয়) | না |
| **Job Notes ও Work Updates** | না | হ্যাঁ | হ্যাঁ | হ্যাঁ (নিজের জবে) | হ্যাঁ (নিজের জবে) |
| **Simple / Detailed Bill তৈরি ও এডিট (Payment-এর আগে)** | না | হ্যাঁ | হ্যাঁ | না | না |
| **Bill Correction Request** | না | প্রয়োজন নেই | হ্যাঁ | না | না |
| **Bill Correction Approve / Reject / সরাসরি সংশোধন** | না | হ্যাঁ | না | না | না |
| **Payment Record করা** | না | হ্যাঁ (৫ মাধ্যম) | হ্যাঁ (৫ মাধ্যম) | অনুমতি থাকলে (Cash/bKash/Nagad, নিজের জবে) | অনুমতি থাকলে (Cash/bKash/Nagad, নিজের জবে) |
| **Payment Correction Request** | না | প্রয়োজন নেই | হ্যাঁ | না | না |
| **Payment Void / Reverse** | না | হ্যাঁ | না | না | না |
| **Refund Approve & Record** | না | হ্যাঁ | না (Request) | না | না |

---

## ৩. Application Sitemap ও Navigation Structure

### Main Navigation (Authenticated Shop App Shell)
- **Primary Sidebar:** Dashboard (`/dashboard`), Service Jobs (`/jobs`), Customers (`/customers`), Appliances (`/appliances`), Technicians (`/technicians` — Owner/Manager), Billing & Payments (`/billing` — Owner/Manager), Approvals & Requests (`/approvals` — Owner/Manager: Bill Correction, Payment Correction, Refunds), Service History (`/history`)।
- **Sidebar Footer:** Settings (`/settings` — Owner: Business Profile, Team & Roles, Support Access Approval; Manager/Technician: My Profile & Password)।
- **Top Bar:** Current Active Shop Switcher (Multi-Shop Context), Global Quick Action **`+ New Job`** (Owner/Manager) এবং User Profile Menu।

### Complete Sitemap
```text
ServiceBondhu
├── /login                        [Public — Login + OTP Password Reset]
├── /register                     [Public — Owner Self-Registration + Mobile OTP]
├── /accept-invite                [Public — Staff OTP Invitation + Password Setup]
├── /select-shop                  [Authenticated — Multi-Shop Selector]
├── /super-admin                  [Platform Super Admin Console]
│   ├── /super-admin/shops        [Shop Creation, Active/Deactivate, Subscriptions]
│   └── /super-admin/support      [Request & Time-Bound Read-Only Support Access]
└── / (Shop Authenticated App Shell)
    ├── /dashboard                [Role-Specific Dashboard]
    ├── /customers                [Customers + Archive Filter + Duplicate Warning]
    │   └── /customers/:id        [Customer 360° Profile, Appliances, Jobs, Billing/Refunds]
    ├── /appliances               [Appliances Registry]
    ├── /jobs                     [Service Jobs + 6 Status Tabs + Slide-over Drawer]
    │   └── /jobs/new             [Create New Job + Primary/Supporting Assignment]
    ├── /technicians              [Technicians + Per-Tech Payment Toggle + Suspend/Reactivate]
    ├── /billing                  [Simple/Detailed Bills, Payments, Void/Refunds]
    ├── /approvals                [Correction Requests & Refund Approvals]
    ├── /history                  [Service History]
    └── /settings                 [Business Profile, Team, Support Access Approval, My Security]
```

---

## ৪. মূল স্ক্রিনসমূহের UI Requirements (সংক্ষিপ্ত স্পেক)

1. **Login, Register & Shop Selection (`/login`, `/register`, `/accept-invite`, `/select-shop`):**
   - `/register`: Shop Name, Owner Name, Mobile Number, Mobile OTP Verify, >= ৮ অক্ষরের Password সেট।
   - `/accept-invite`: Staff মোবাইল OTP Verify করে >= ৮ অক্ষরের Password সেট করবেন।
   - `/select-shop`: সব Active Shop দেখাবে; Deactivated Shop লকড/অকার্যকর অবস্থায় দেখাবে (প্রবেশ করা যাবে না)।
2. **Dashboard (`/dashboard`):**
   - Owner ও Manager: KPI Cards (Today's Jobs, Active/On-Hold Jobs, Net Collection `৳`, Total Due `৳`), Pending Approvals Alert (Correction/Refund Requests), Urgent Jobs ও Technician Workload।
   - Technician: শুধু নিজের Assigned, In Progress, On Hold ও Completed Today জব কার্ড (কোনো আর্থিক সংখ্যা নয়)।
3. **Customers & Customer Details (`/customers`, `/customers/:id`):**
   - `Active` ও `Archived` ফিল্টার ট্যাব। নতুন Customer তৈরির সময় Duplicate Mobile Number মিললে স্পষ্ট Warning (তবুও আলাদা Profile সেভ করা যাবে)। Delete বাটনের বদলে Archive / Reactivate অ্যাকশন (Owner ও Manager)।
4. **Service Jobs & Job Drawer (`/jobs`, `/jobs/new`):**
   - ৬টি স্ট্যাটাস ট্যাব (`All`, `Pending`, `Assigned`, `In Progress`, `On Hold`, `Completed`, `Cancelled`)।
   - Multiple Technician Picker (১ জন Primary বাধ্যতামূলক + ০ বা একাধিক Supporting); Primary বদলানোর সময় Supporting থাকলে নতুন Primary নির্বাচন বাধ্যতামূলক Modal।
   - `On Hold` ও `Cancelled` বাছাই করলে Predefined Reason Dropdown + Additional Note (`Other` হলে বাধ্যতামূলক) Modal।
   - `Completed`/`Cancelled` জবে সরাসরি Reopen থাকবে না; বরং **`+ Create Follow-up Job`** বাটন থাকবে।
5. **Billing, Payments, Corrections & Refunds (`/billing`, `/approvals`):**
   - Bill ফর্মে `Simple Bill` / `Detailed Bill` টগল (`Total Paid > 0` হলে বিল্ডার লক থাকবে এবং "Request Bill Correction" / "Correct Bill" দেখাবে)।
   - Payment Modal-এ `Collected By` ড্রপডাউন, `Amount` (`<= Due`), `Payment Method` (রোল অনুযায়ী ফিল্টারকৃত), `Payment Date` (Future disabled, Backdate allowed), ও Digital মেথডে Transaction ID / Reference।
   - কোনো Payment Row-তে সরাসরি Delete থাকবে না; Owner দেখবেন **Void / Reverse** (Reason-সহ), Manager দেখবেন **Request Correction**।
   - Refund Tab/Modal-এ `Cancelled`, `No Charge` ও Bill Correction Excess-এর জন্য Refund Amount, Date, Method, Reason ও Owner Approval অবস্থা থাকবে।
6. **Settings & Super Admin Support Access (`/settings`, `/super-admin`):**
   - Settings-এ Owner-এর জন্য **Support Access Approval** সেকশন (Active Request Accept, ১ ঘণ্টা Timer প্রদর্শন, নতুন অনুমতি দিয়ে সময় বাড়ানো বা বাতিল করা)।
   - Super Admin Console-এ কেবল Shop অ্যাকাউন্ট তালিকা, Active/Deactivate, Subscription ও Support Access Request থাকবে; Owner-এর অনুমোদিত ১ ঘণ্টার Read-only সেশন ছাড়া কোনো Tenant ডেটা থাকবে না।

---

## ৫. Security Requirements (নিরাপত্তা চাহিদা)

1. **Multi-Tenant RLS:** প্রতিটি টেবিলে `organization_id` থাকবে এবং PostgreSQL RLS পলিসি নিশ্চিত করবে যে ব্যবহারকারী কেবল সক্রিয় Membership ও Active Shop-এর ডেটাই পাবেন।
2. **Server-Side RBAC:** Role (`super_admin`, `owner`, `manager`, `technician`), Primary/Supporting অবস্থান এবং `can_collect_payment` সার্ভার ও ডেটাবেজ স্তরে যাচাই হবে।
3. **Password & OTP Security:** >= ৮ অক্ষরের Password, Secure Hash স্টোরেজ, OTP Expiry ও Rate Limiting।
4. **Immutable Audit Logs:** Payment Void/Reverse, Bill/Payment Correction, Refund, Job Status ও Assignment, এবং Super Admin Support Access কখনো Delete করা যাবে না।
5. **Bangla-First Localization (`bn` Default, `en` Supported):** বাংলাদেশের সাধারণ দোকানের মালিক ও টেকনিশিয়ানদের সহজ ব্যবহারের জন্য অ্যাপ্লিকেশনের ডিফল্ট ভাষা **বাংলা (`bn`)** এবং বিকল্প হিসেবে **ইংরেজি (`en`)** সমর্থিত থাকবে। সহজ বাংলা পরিভাষা (যেমন: *কাস্টমার*, *সার্ভিস*, *টেকনিশিয়ান*, *পেমেন্ট*), **Settings**-এ ভাষা পরিবর্তন ও ব্রাউজার রিলোডে তা সংরক্ষণের সুবিধা এবং বাংলাদেশি টাকা (`৳`), তারিখ-সময় (`Asia/Dhaka`), সংখ্যা ও মোবাইল নম্বরের (`01XXX-XXXXXX`) লোকেল-সম্মত ফরম্যাটিং থাকবে।

---

## ৬. MVP Exclusions (প্রথম সংস্করণের সীমারেখা)

- Automated Online Payment Gateway (bKash/Nagad/SSLCommerz API অটো-ডিডাকশন)।
- Full Double-Entry Accounting Ledger, Payroll ও Spare-Parts Warehouse/Inventory ERP।
- Customer Self-Service Portal বা B2C Marketplace।
- Automated Bulk SMS/WhatsApp Marketing Campaigns।
- Native Android App (প্রথম ধাপ Responsive Web App)।
