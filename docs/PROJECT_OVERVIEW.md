# ServiceBondhu — Project Overview

> **অবস্থা:** Aligned Product & Architecture Specification (v2.0)  
> **প্রজেক্টের ধরন:** Multi-Tenant B2B SaaS Web Application (ভবিষ্যতে PWA এবং Android App)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)

---

## ১. প্রজেক্টের পরিচয়, ভিশন ও উদ্দেশ্য (Product Vision & Purpose)

**ServiceBondhu** হলো বাংলাদেশের হোম ও কমার্শিয়াল অ্যাপ্লায়েন্স সার্ভিসিং ব্যবসার জন্য তৈরি একটি আধুনিক **Multi-Tenant B2B SaaS (Software as a Service)** প্ল্যাটফর্ম।

বাংলাদেশে AC, Refrigerator, RO Water Purifier, IPS এবং অন্যান্য Home Appliance সার্ভিসিং ও রিপেয়ার ব্যবসাগুলো এখনো মূলত কাগজের খাতা, রেজিস্টার বা বিচ্ছিন্ন স্প্রেডশিটের ওপর নির্ভরশীল। এর ফলে:
- কাস্টমারের পুরোনো সার্ভিস হিস্ট্রি ও অ্যাপ্লায়েন্সের তথ্য দ্রুত খুঁজে পাওয়া যায় না।
- কোন টেকনিশিয়ান কোন কাজে গেছেন, একাধিক টেকনিশিয়ানের মধ্যে কে নেতৃত্ব দিচ্ছেন এবং কাজের বর্তমান অবস্থা কী—তা ট্র্যাক করা কঠিন হয়।
- অগ্রিম (Advance), আংশিক (Partial) পেমেন্ট, বকেয়া (Due), বিল সংশোধন ও রিফান্ডের হিসাবে গরমিল তৈরি হয়।
- কর্মী পরিবর্তন হলে বা নতুন শাখা/দোকান পরিচালনা করতে গেলে তথ্যের ধারাবাহিকতা হারিয়ে যায়।

**ServiceBondhu-এর মূল ভিশন ও উদ্দেশ্য** হলো বাংলাদেশের সার্ভিসিং প্রতিষ্ঠানগুলোকে একটি সহজ, পরিষ্কার, স্বচ্ছ ও অডিটযোগ্য ডিজিটাল সিস্টেম দেওয়া—যাতে মালিক, ম্যানেজার ও টেকনিশিয়ানরা নির্ভুলভাবে দৈনন্দিন অপারেশন এবং আর্থিক হিসাব পরিচালনা করতে পারেন।

---

## ২. লক্ষ্যমাত্রা ও টার্গেট ব্যবহারকারী (Target Domain & Users)

### টার্গেট ব্যবসা
বাংলাদেশের হোম ও কমার্শিয়াল অ্যাপ্লায়েন্স সার্ভিসিং প্রতিষ্ঠানসমূহ, বিশেষ করে যারা নিচের যন্ত্রপাতিগুলোর সার্ভিসিং, ইনস্টলেশন ও মেরামতের কাজ করে:
- **Air Conditioner (AC)** — ইনস্টলেশন, গ্যাস রিফিল, মাস্টার সার্ভিস, রিপেয়ার
- **Refrigerator / Freezer** — কম্প্রেসর, থার্মোস্ট্যাট, গ্যাস ও কুলিং রিপেয়ার
- **RO Water Purifier** — ফিল্টার/মেমব্রেন পরিবর্তন, পাম্প রিপেয়ার, নিয়মিত সার্ভিস
- **IPS / Inverter & Battery** — সার্কিট রিপেয়ার, ব্যাটারি চেকআপ ও সেটআপ
- **অন্যান্য Home Appliances** — ওয়াশিং মেশিন, মাইক্রোওয়েভ ওভেন, গিজার ইত্যাদি

### টার্গেট ব্যবহারকারী
- সার্ভিস শপের মালিক (**Shop Owner**), যাঁরা ব্যবসা, কর্মী, আর্থিক অনুমোদন ও হিসাবের নিয়ন্ত্রণ রাখতে চান।
- ফ্রন্ট-ডেস্ক ও অপারেশন সমন্বয়ক (**Manager**), যাঁরা দৈনন্দিন কল রিসিভ, জব তৈরি, টেকনিশিয়ান পরিচালনা ও বিলিং সামলান।
- ফিল্ড ও শপ সার্ভিস কর্মী (**Technician**), যাঁরা মোবাইল/ব্রাউজারে কাজের বিবরণ দেখে আপডেট দেন এবং অনুমতি সাপেক্ষে পেমেন্ট সংগ্রহ রেকর্ড করেন।
- প্ল্যাটফর্ম পরিচালনাকারী (**Platform Super Admin**), যিনি শপ অনবোর্ডিং, সাবস্ক্রিপশন ও অনুমোদন-সাপেক্ষ সাপোর্ট পরিচালনা করেন।

---

## ৩. Multi-Tenant SaaS Structure & Isolation

ServiceBondhu প্রথম সংস্করণ থেকেই **Multi-Tenant B2B SaaS** হিসেবে ডিজাইন করা হয়েছে:
- **Organization Isolation:** প্রতিটি সার্ভিসিং প্রতিষ্ঠান (Shop / Organization) প্ল্যাটফর্মে একটি স্বতন্ত্র Tenant। কাস্টমার, অ্যাপ্লায়েন্স, জব, স্টাফ, বিল, পেমেন্ট, রিফান্ড ও অডিট ডেটা `organization_id` ও Database-level Row-Level Security (RLS) দিয়ে সম্পূর্ণ আলাদা (isolated) থাকবে।
- **Multi-Shop Membership:** একজন কেন্দ্রীয় ব্যবহারকারী (Owner, Manager বা Technician) একাধিক Shop-এর সদস্য হতে পারবেন। প্রতিটি Shop-এ তাঁর Role এবং Permission আলাদা হতে পারবে। Login করার পর তিনি সক্রিয় Shop নির্বাচন করে কাজ করবেন এবং সবসময় স্পষ্ট **Current Shop Context** দেখতে পাবেন।
- **Shop Lifecycle & Deactivation:** Super Admin কোনো Shop Deactivate করলে ওই Shop-এ কোনো সদস্য প্রবেশ করতে পারবেন না, তবে তাঁর অন্য Active Shop-গুলোতে প্রবেশাধিকার বহাল থাকবে। Deactivated Shop-এর সব ডেটা অক্ষত থাকবে এবং পুনরায় Activate হলে আগের অবস্থায় ফিরে আসবে।
- **Strict Tenant Privacy:** Owner-এর স্পষ্ট অনুমতি ছাড়া Platform Super Admin কোনো Shop-এর অভ্যন্তরীণ Customer, Job, Payment বা Financial ডেটা দেখতে পারবেন না। Support-এর প্রয়োজনে Owner-এর অনুমোদিত ও সর্বোচ্চ ১ ঘণ্টার Read-only Support Access লগসহ ব্যবহৃত হবে।

---

## ৪. চারটি User Role (User Roles Overview)

| রোল | স্তর (Scope) | প্রধান দায়িত্ব |
|---|---|---|
| **Platform Super Admin** | প্ল্যাটফর্ম স্তর | নতুন Shop Account তৈরি, Shop Active/Deactivate, Subscription Management এবং Owner-এর অনুমতিতে সর্বোচ্চ ১ ঘণ্টার Read-only Support Access। |
| **Shop Owner** | প্রতিষ্ঠান (Shop) স্তর | নিজ Shop-এর পূর্ণ নিয়ন্ত্রণ; Manager/Technician তৈরি ও Deactivate/Reactivate, Per-Technician পেমেন্ট পারমিশন নিয়ন্ত্রণ, Payment Void/Reverse, Bill Correction ও Refund অনুমোদন এবং পূর্ণ Financial Dashboard। |
| **Manager** | প্রতিষ্ঠান (Shop) স্তর | Customer ও Appliance পরিচালনা (Archive/Reactivate-সহ), Job তৈরি, Primary/Supporting Technician Assign ও Replace, Job Status পরিবর্তন, Simple/Detailed Bill তৈরি, Payment Record, Bill/Payment Correction Request পাঠানো এবং Financial Dashboard দেখা। |
| **Technician** | প্রতিষ্ঠান (Shop) স্তর | নিজের অ্যাসাইন করা Job, Customer ও Appliance তথ্য দেখা এবং Notes/Work Updates দেওয়া; **Primary Technician** হলে Job Status পরিবর্তন (`Supporting` হলে শুধু Notes/Updates); Owner অনুমতি দিলে নির্ধারিত মাধ্যমে নিজের জবের Payment Record করা। |

---

## ৫. MVP-এর মূল উদ্দেশ্য ও Scope

### MVP Scope (In Scope)
1. **Shop Onboarding ও Authentication:** Mobile OTP Verification-সহ Owner Self-Registration, Super Admin Shop Creation, >= ৮ অক্ষরের Secure Password ও OTP Password Reset, এবং Multi-Shop Switcher।
2. **Staff Management:** Owner কর্তৃক OTP Invitation-এ Manager/Technician যোগ, স্টাফের নিজস্ব Password সেট, Per-Technician পেমেন্ট পারমিশন, এবং Suspend/Deactivate ও Reactivate (অতীত ইতিহাস অক্ষত রেখে)।
3. **Customer & Appliance Management:** Customer Profile, Duplicate Mobile Number-এ Warning-সহ আলাদা Profile, Customer স্থায়ী Delete-এর বদলে Archive/Reactivate, এবং Appliance রেজিস্ট্রি ও সার্ভিস হিস্ট্রি।
4. **Job Lifecycle & Multi-Technician Assignment:** ৬টি স্ট্যাটাস (`Pending`, `Assigned`, `In Progress`, `On Hold`, `Completed`, `Cancelled`), Predefined Reason + `Other`-এ বিস্তারিত নোট, `Primary` ও `Supporting` Technician অ্যাসাইনমেন্ট, Primary Replacement নীতি এবং Follow-up Job।
5. **Billing, Payment, Correction & Refund:** Simple ও Detailed Bill (Fixed Discount), `No Charge`, Advance/Partial Payment, রোল-ভিত্তিক Payment Methods (`Cash`, `bKash`, `Nagad`, `Rocket`, `Bank Transfer`), `Collected By` ও `Recorded By`, Backdated Payment, Manager Payment/Bill Correction Request ও Owner Approval, Payment Void/Reverse এবং Refund Management।
6. **Security & Audit Trail:** Multi-Tenant RLS, Role-based Access Control এবং সব আর্থিক ও অপারেশনাল পরিবর্তনের অপরিবর্তনীয় Audit History।

### MVP-এর বাইরে (Out of Scope)
- Automated Online Payment Gateway (bKash/Nagad/SSLCommerz API অটো-ডিডাকশন)।
- Double-Entry Accounting Ledger, Payroll ও পূর্ণাঙ্গ Spare-Parts Warehouse/Inventory ERP।
- Customer Self-Service Portal বা B2C Marketplace।
- Automated SMS/WhatsApp Marketing Campaigns।

---

## ৬. প্ল্যাটফর্মের বিবর্তন রোডম্যাপ (Platform Evolution)

```text
[ধাপ ১: Responsive Web Application (MVP)]
   Desktop, Tablet ও Mobile ব্রাউজারে সম্পূর্ণ ব্যবহারযোগ্য Multi-Tenant B2B SaaS
          │
          ▼
[ধাপ ২: Progressive Web App (PWA)]
   মোবাইলে ইনস্টলযোগ্য, দ্রুত লোডিং ও অফলাইন-সহায়ক শেল অভিজ্ঞতা
          │
          ▼
[ধাপ ৩: Android Application]
   একই Supabase Backend ও API ব্যবহার করে ডেডিকেটেড ফিল্ড Android App
```

---

## ৭. ডকুমেন্টেশন সূচি (Documentation Index)

প্রজেক্টের চূড়ান্ত স্পেসিফিকেশন হিসেবে `docs/` ফোল্ডারে নিচের ডকুমেন্টগুলো রয়েছে:
1. [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md) — **প্রধান Business Rules Source of Truth** (২৯টি সেকশনে চূড়ান্ত নিয়ম, ফর্মুলা ও Validation)
2. [PROJECT_OVERVIEW.md](file:///home/abubakar/meramot/docs/PROJECT_OVERVIEW.md) — প্রজেক্ট ভিশন, Multi-Tenant SaaS কাঠামো, ৪টি রোল ও MVP Scope
3. [PRODUCT_REQUIREMENTS.md](file:///home/abubakar/meramot/docs/PRODUCT_REQUIREMENTS.md) — বিস্তারিত Functional Requirements, Permissions Matrix, Screen Specs ও Security Requirements
4. [USER_FLOWS.md](file:///home/abubakar/meramot/docs/USER_FLOWS.md) — ১৭টি বিস্তারিত End-to-End User Journey (Actor, Preconditions, Steps, Alternative & Error Cases)
5. [TECHNICAL_ARCHITECTURE.md](file:///home/abubakar/meramot/docs/TECHNICAL_ARCHITECTURE.md) — টেক স্ট্যাক, Multi-Shop Auth, RLS, Entity ও Relationship আর্কিটেকচার এবং Audit Trail
6. [UI_UX_GUIDELINES.md](file:///home/abubakar/meramot/docs/UI_UX_GUIDELINES.md) — Shop Context, Role-based Navigation, Approval/Refund UX, বাংলা/ইংরেজি কনটেন্ট ও রেসপন্সিভ নির্দেশিকা
7. [DESIGN_SYSTEM.md](file:///home/abubakar/meramot/docs/DESIGN_SYSTEM.md) — কালার, টাইপোগ্রাফি, বাটন, ফর্ম, টেবিল, স্ট্যাটাস ব্যাজ, ডায়ালগ, ড্রয়ার, অ্যালার্ট ও রেসপন্সিভ সিস্টেম
