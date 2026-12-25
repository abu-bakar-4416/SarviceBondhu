# ServiceBondhu — Final MVP Business Rules Specification

> **নথির সংস্করণ:** v2.0 (Final MVP Specification)  
> **স্ট্যাটাস:** Business Rules Finalized (Design, Database, API ও Development-এর মূল রেফারেন্স)  
> **প্রস্তুতের ভিত্তি:** চূড়ান্তকৃত ব্যবসায়িক সিদ্ধান্তসমূহ (Steps 2–3) এবং বিদ্যমান প্রজেক্ট ডকুমেন্টেশন ([PROJECT_OVERVIEW.md](file:///home/abubakar/meramot/docs/PROJECT_OVERVIEW.md), [PRODUCT_REQUIREMENTS.md](file:///home/abubakar/meramot/docs/PRODUCT_REQUIREMENTS.md), [USER_FLOWS.md](file:///home/abubakar/meramot/docs/USER_FLOWS.md), [TECHNICAL_ARCHITECTURE.md](file:///home/abubakar/meramot/docs/TECHNICAL_ARCHITECTURE.md), [UI_UX_GUIDELINES.md](file:///home/abubakar/meramot/docs/UI_UX_GUIDELINES.md), [DESIGN_SYSTEM.md](file:///home/abubakar/meramot/docs/DESIGN_SYSTEM.md)) পর্যালোচনা।  
> **নোট:** চূড়ান্ত সিদ্ধান্তগুলোর সাথে সামঞ্জস্য রেখে প্রয়োজনীয় অপারেশনাল ও অ্যাকাউন্টিং নিয়মাবলি সুস্পষ্ট **Assumption** হিসেবে চিহ্নিত করা হয়েছে।

---

## ১. Product Overview

**ServiceBondhu** হলো বাংলাদেশের হোম ও কমার্শিয়াল অ্যাপ্লায়েন্স সার্ভিসিং এবং রিপেয়ার ব্যবসাগুলোর জন্য নির্মিত একটি **Multi-Tenant B2B SaaS** প্ল্যাটফর্ম।

বাংলাদেশে AC, Refrigerator/Freezer, RO Water Purifier, IPS/Inverter & Battery এবং অন্যান্য হোম অ্যাপ্লায়েন্স সার্ভিসিং প্রতিষ্ঠানগুলো প্রচলিত কাগজের খাতা বা বিচ্ছিন্ন স্প্রেডশিটের ওপর নির্ভরশীল হওয়ায় কাস্টমার হিস্ট্রি, টেকনিশিয়ান ট্র্যাকিং, বকেয়া আদায় এবং ওয়ারেন্টি/সার্ভিস ফলোআপে নিয়মিত সমস্যায় পড়ে। ServiceBondhu প্রতিটি সার্ভিসিং প্রতিষ্ঠানকে (Shop / Organization) একটি আলাদা, নিরাপদ ও সহজ ডিজিটাল ওয়ার্কস্পেস দেয়, যাতে মালিক, ম্যানেজার এবং টেকনিশিয়ানরা নির্ভুলভাবে দৈনন্দিন কার্যক্রম ও আর্থিক হিসাব পরিচালনা করতে পারেন।

---

## ২. MVP Scope

MVP সংস্করণে বাংলাদেশের বাস্তব সার্ভিসিং ব্যবসার মূল প্রয়োজনগুলো অন্তর্ভুক্ত করা হয়েছে:
1. **Multi-Tenant Shop Onboarding ও Multi-Shop Access:** Mobile OTP ভিত্তিক Shop Owner Self-Registration, Super Admin কর্তৃক Shop তৈরি, এবং এক User-এর একাধিক Shop-এ যুক্ত হয়ে Login-এর পর Shop নির্বাচনের ব্যবস্থা।
2. **Staff Lifecycle & Granular Control:** OTP Invitation ও নিজের Password সেট করা, রোল অনুযায়ী অনুমতি, Per-Technician পেমেন্ট পারমিশন এবং Staff Suspend/Deactivate ও Reactivate।
3. **Customer & Appliance Management:** Customer Profile, Duplicate Mobile Number সতর্কতা, Customer Archive/Reactivate এবং প্রতি কাস্টমারের Appliance রেজিস্ট্রি ও সার্ভিস হিস্ট্রি।
4. **Service Job & Multi-Technician Workflow:** ৬টি Job Status, Reason-সহ `On Hold` ও `Cancelled`, Primary ও Supporting Technician অ্যাসাইনমেন্ট, Primary Replacement নীতি এবং Status/Assignment History।
5. **Dual Billing, Payment & Correction:** Simple ও Detailed Bill, Fixed Discount, Advance/Partial Payment, `No Charge` সাপোর্ট, ৫টি Payment Method (রোল-ভিত্তিক), `Collected By`/`Recorded By` পৃথকীকরণ, Backdated Payment, Payment Void/Reverse, Bill Correction Approval এবং Refund Management।
6. **Governance, Security & Audit Trail:** Super Admin-এর অনুমতি-নির্ভর ১ ঘণ্টার Support Access, Shop Deactivation নিয়ন্ত্রণ, কঠোর Multi-Tenant ডেটা আইসোলেশন এবং অপরিবর্তনীয় Audit Log।

---

## ৩. User Roles & Responsibilities

ServiceBondhu প্ল্যাটফর্মে ৪টি নির্ধারিত User Role থাকবে:

| রোল | স্তর (Scope) | মূল দায়িত্ব ও ক্ষমতা |
|---|---|---|
| **Platform Super Admin** | প্ল্যাটফর্ম স্তর | নতুন Shop Account তৈরি, Shop Active/Deactivate, Subscription পরিচালনা এবং Owner-এর স্পষ্ট অনুমতি সাপেক্ষে সীমিত সময়ের (সর্বোচ্চ ১ ঘণ্টা) Support Access গ্রহণ। |
| **Shop Owner** | প্রতিষ্ঠান (Shop) স্তর | নিজ Shop-এর পূর্ণ নিয়ন্ত্রণ; Manager/Technician তৈরি ও Deactivate/Reactivate, Per-Technician Payment Permission নিয়ন্ত্রণ, Bill/Payment Correction ও Refund অনুমোদন, Payment Void/Reverse এবং পূর্ণ Financial Dashboard দেখা। |
| **Manager** | প্রতিষ্ঠান (Shop) স্তর | দৈনন্দিন অপারেশনস পরিচালনা; Customer/Appliance ব্যবস্থাপনা, Job তৈরি, Technician Assign/Replace, Job Status পরিবর্তন, Simple/Detailed Bill তৈরি, Payment Record, Bill ও Payment Correction Request পাঠানো এবং Financial Dashboard দেখা। |
| **Technician** | প্রতিষ্ঠান (Shop) স্তর | নিজের অ্যাসাইন করা Job ও সংশ্লিষ্ট Customer/Appliance তথ্য দেখা, কাজের Notes ও Updates দেওয়া, Primary Technician হলে Job Status পরিবর্তন, এবং Owner-এর অনুমতি থাকলে নির্ধারিত মাধ্যমে Payment Record করা। |

---

## ৪. Shop Registration & Authentication

### ক. Shop Owner Self-Registration
1. নতুন Shop Owner নিজেই প্ল্যাটফর্মে Registration করতে পারবেন।
2. Registration-এর সময় **Mobile OTP Verification** বাধ্যতামূলক; OTP যাচাই সফল হলে Account সক্রিয় (Active) হবে।
3. **Owner Password Policy:**
   - OTP Verification-এর পর Owner নিজের Password সেট করবেন।
   - Password কমপক্ষে **৮ অক্ষরের** হতে হবে।
   - **Mobile OTP**-এর মাধ্যমে Owner Password Reset করতে পারবেন।
   - Database-এ Password কখনোই Plain Text হিসেবে সংরক্ষণ করা যাবে না; অবশ্যই **Secure Hash** (যেমন bcrypt/Argon2 বা প্ল্যাটফর্ম Auth-এর নিরাপদ হ্যাশ) ব্যবহার করতে হবে।

### খ. Super Admin কর্তৃক Shop Account তৈরি
1. Platform Super Admin প্ল্যাটফর্ম অ্যাডমিন প্যানেল থেকে নতুন Shop Account তৈরি করতে পারবেন।
2. **Assumption:** Super Admin কোনো Shop তৈরি করলে নির্ধারিত Owner-এর মোবাইল নম্বরে OTP Invitation যাবে অথবা প্রথম লগইনে OTP Verify করে Owner নিজের ৮+ অক্ষরের Password সেট করবেন—যাতে কোনো অবস্থাতেই Plain Text পাসওয়ার্ড আদান-প্রদান না হয়।

### গ. সাধারণ Login ও Password নিরাপত্তা
1. **Assumption:** Staff (Manager ও Technician)-দের Password-ও Owner-এর মতোই কমপক্ষে ৮ অক্ষরের হবে, Secure Hash-এ সংরক্ষিত থাকবে এবং Mobile OTP দিয়ে Reset করা যাবে।
2. **Assumption:** একজন User-এর জন্য তাঁর Mobile Number ভিত্তিক একটি কেন্দ্রীয় Auth Identity থাকবে, যা দিয়ে তিনি একাধিক Shop-এর সদস্য হতে পারবেন।

---

## ৫. Multi-Shop Membership

1. **একই User, একাধিক Shop:** একজন User (Owner, Manager বা Technician) একাধিক Shop-এর সঙ্গে যুক্ত থাকতে পারবেন।
2. **Per-Shop Role ও Permission:** প্রতিটি Shop-এ ওই User-এর Role (যেমন এক Shop-এ Manager, অন্য Shop-এ Technician) এবং Permission (যেমন Technician Payment Collection Permission) সম্পূর্ণ আলাদা হতে পারবে।
3. **Login-এর পর Shop Selection:**
   - সফল Login-এর পর User তাঁর যুক্ত থাকা Active Shop-গুলোর তালিকা দেখতে পাবেন এবং কাজ করার জন্য একটি নির্দিষ্ট Shop নির্বাচন করবেন।
   - **Assumption:** User কেবল একটি Active Shop-এর সদস্য হলে Login-এর পর সরাসরি সেই Shop-এর ওয়ার্কস্পেসে প্রবেশ করতে পারবেন; তবে শীর্ষ নেভিগেশনে তাঁর বর্তমান Shop-এর নাম স্পষ্টভাবে প্রদর্শিত হবে।
   - কর্মরত অবস্থায় Shop Switcher-এর মাধ্যমে অন্য Active Shop-এ যাওয়া গেলে সাথে সাথে পূর্ববর্তী Shop-এর ক্যাশ/স্টেট রিসেট হয়ে নতুন Shop-এর Role ও Permission লোড হবে।
4. **Shop Deactivation-এর প্রভাব:**
   - কোনো একটি Shop Deactivated হলে User সেই Shop-এ প্রবেশ করতে পারবেন না, কিন্তু তাঁর যুক্ত থাকা অন্যান্য **Active Shop**-এ স্বাভাবিকভাবে কাজ চালিয়ে যেতে পারবেন।

---

## ৬. Staff Management

1. **Account Creation & OTP Invitation:**
   - কেবল **Shop Owner** নিজ Shop-এ Manager ও Technician অ্যাকাউন্ট তৈরি করতে পারবেন।
   - অ্যাকাউন্ট তৈরির সময় Owner স্টাফের **নাম**, **মোবাইল নম্বর** এবং **Role** (`Manager` বা `Technician`) নির্ধারণ করবেন।
   - **OTP Invitation**-এর মাধ্যমে Staff অ্যাকাউন্ট চালু হবে; Staff তাঁর মোবাইল নম্বরে পাওয়া OTP Verify করে নিজের Password (কমপক্ষে ৮ অক্ষর) তৈরি করবেন।
   - **Assumption:** যে Staff ইতিমধ্যেই অন্য কোনো Shop-এর কারণে সিস্টেমে নিবন্ধিত আছেন, তাঁকে নতুন Shop-এ যুক্ত করার সময়ও OTP Verification/নিশ্চিতকরণ অথবা স্পষ্ট Membership Acceptance প্রবাহ থাকবে যাতে অনুমতি ছাড়া কাউকে যুক্ত করা না যায়।
2. **Technician Payment Permission:**
   - Owner প্রতিটি Technician-এর জন্য **আলাদাভাবে (Per-Technician)** Payment Collection Permission চালু (Allow) বা বন্ধ (Restrict) করতে পারবেন।
   - Manager এই Permission পরিবর্তন করতে পারবেন না।
3. **Suspend / Deactivate ও Reactivate:**
   - Owner যেকোনো Staff অ্যাকাউন্ট (Manager বা Technician) **Suspend / Deactivate** করতে পারবেন।
   - Deactivate করা হলে ওই Staff-এর সংশ্লিষ্ট Shop-এ Login ও সক্রিয় সেশন তাৎক্ষণিকভাবে বন্ধ হবে।
   - Deactivate হলেও তাঁর পূর্বের সব **Job, Bill, Payment ও Audit History** অক্ষত থাকবে।
   - Deactivate হওয়া Technician-এর হাতে থাকা অসমাপ্ত Job অন্য Active Technician-কে Assign করা যাবে (Section 11 অনুযায়ী Primary Replacement নীতি মেনে)।
   - Owner চাইলে পরবর্তীতে Deactivate করা Staff-কে পুনরায় **Activate** করতে পারবেন।

---

## ৭. Role & Permission Matrix

| মডিউল / অ্যাকশন | Platform Super Admin | Shop Owner | Manager | Primary Technician | Supporting Technician |
|---|:---:|:---:|:---:|:---:|:---:|
| **Shop Self-Registration** | প্রযোজ্য নয় | হ্যাঁ | না | না | না |
| **Shop Account তৈরি (অন্যের জন্য)** | হ্যাঁ | না | না | না | না |
| **Shop Active / Deactivate & Subscription** | হ্যাঁ | না | না | না | না |
| **Shop-এর অভ্যন্তরীণ ডেটা দেখা** | কেবল Owner-এর অনুমতিতে (সর্বোচ্চ ১ ঘণ্টা) | হ্যাঁ | হ্যাঁ | নিজের জবের তথ্য | নিজের জবের তথ্য |
| **Staff তৈরি, Suspend/Deactivate, Reactivate** | না | হ্যাঁ | না | না | না |
| **Technician Payment Permission নিয়ন্ত্রণ** | না | হ্যাঁ | না | না | না |
| **Customer তৈরি, এডিট, Archive, Reactivate** | না | হ্যাঁ | হ্যাঁ | না (শুধু দেখা) | না (শুধু দেখা) |
| **Appliance তৈরি, এডিট** | না | হ্যাঁ | হ্যাঁ | না (শুধু দেখা) | না (শুধু দেখা) |
| **Job তৈরি ও Technician Assign/Replace** | না | হ্যাঁ | হ্যাঁ | না | না |
| **Job Status পরিবর্তন** | না | হ্যাঁ (সবসময়) | হ্যাঁ (সবসময়) | হ্যাঁ (নিজের জবে) | না |
| **Job Notes ও Work Updates দেওয়া** | না | হ্যাঁ | হ্যাঁ | হ্যাঁ (নিজের জবে) | হ্যাঁ (নিজের জবে) |
| **Workflow ব্যতিক্রম (Reason সহ)** | না | হ্যাঁ | হ্যাঁ | না | না |
| **Simple ও Detailed Bill তৈরি/সম্পাদনা (Payment-এর আগে)** | না | হ্যাঁ | হ্যাঁ | না | না |
| **Bill Correction Request পাঠানো** | না | প্রয়োজন নেই (সরাসরি করেন) | হ্যাঁ | না | না |
| **Bill Correction Approve / Reject / সরাসরি সংশোধন** | না | হ্যাঁ | না | না | না |
| **Payment Record করা** | না | হ্যাঁ (৫ মাধ্যম) | হ্যাঁ (৫ মাধ্যম) | Owner অনুমতি দিলে (Cash/bKash/Nagad) | Owner অনুমতি দিলে (Cash/bKash/Nagad) |
| **Payment Correction Request পাঠানো** | না | প্রয়োজন নেই | হ্যাঁ | না | না |
| **Payment Void / Reverse (Approve সহ)** | না | হ্যাঁ | না | না | না |
| **Advance Refund Request Approve / Record** | না | হ্যাঁ | না (Request করতে পারেন — *Assumption*) | না | না |
| **Financial Dashboard দেখা** | না | হ্যাঁ | হ্যাঁ | না | না |
| **অন্য Technician-এর Financial তথ্য দেখা** | না | হ্যাঁ | হ্যাঁ | না | না |

> **গুরুত্বপূর্ণ নোট (Technician-এর সীমা):** Technician কোনোভাবেই Bill তৈরি বা সম্পাদনা করতে পারবেন না, Financial Dashboard দেখতে পারবেন না এবং অন্য কোনো Technician-এর আর্থিক তথ্য দেখতে পারবেন না।

---

## ৮. Customer Management

1. **Customer Profile:** প্রতিটি Customer নির্দিষ্ট Shop-এর (`organization_id`) অধীনে থাকবেন। তথ্যের মধ্যে থাকবে নাম, মোবাইল নম্বর, বিকল্প নম্বর (ঐচ্ছিক), ঠিকানা, এলাকা ও নোট।
2. **Duplicate Mobile Number নীতি:**
   - একই Shop-এ একাধিক Customer একই Mobile Number ব্যবহার করতে পারবেন।
   - Duplicate Mobile Number দিয়ে নতুন Customer তৈরির চেষ্টা করলে সিস্টেম একটি **Warning** দেখাবে (যেমন: এই নম্বরে আগে থেকেই কোন Customer Profile রয়েছে, Active না Archived)।
   - Warning দেখানোর পরও ব্যবহারকারী চাইলে **আলাদা Customer Profile** তৈরি করতে পারবেন।
   - **Assumption:** মোবাইল নম্বর যাচাইয়ের আগে `+88`, স্পেস ও হাইফেন বাদ দিয়ে স্ট্যান্ডার্ড ১১-ডিজিট ফরম্যাটে (`01XXXXXXXXX`) তুলনা করা হবে যাতে সঠিক Duplicate Warning দেখানো যায়।
3. **Customer Archive ও Reactivation:**
   - কোনো Customer-কে স্থায়ীভাবে **Delete করা যাবে না**; কেবল **Archive** করা যাবে।
   - Customer Archive করলেও তাঁর অতীত সব **Job, Bill, Payment, Refund ও Service History** সম্পূর্ণ অক্ষত থাকবে।
   - **Owner** অথবা **Manager** যেকোনো Customer-কে Archive করতে এবং পরবর্তীতে পুনরায় **Active (Reactivate)** করতে পারবেন।
   - **Assumption:** Archived Customer-এর জন্য নতুন কোনো Service Job তৈরি করা যাবে না যতক্ষণ না তাঁকে পুনরায় Active করা হয়; তবে তাঁর পূর্বের বকেয়া (Due) পরিশোধ ও হিস্ট্রি দেখা যাবে।
4. **Technician Access:** Technician কেবল নিজের অ্যাসাইন করা Job-এর সাথে যুক্ত Customer-এর তথ্য দেখতে পারবেন; সব Customer তালিকা বা এডিট করার অধিকার তাঁর থাকবে না।

---

## ৯. Appliance Management

1. **Appliance Registry:** প্রতিটি Appliance একজন নির্দিষ্ট Customer এবং একটি নির্দিষ্ট Shop-এর অধীনে নিবন্ধিত থাকবে।
2. **তথ্য সংরক্ষণ:** অ্যাপ্লায়েন্সের ধরন (`AC`, `Refrigerator`, `RO Purifier`, `IPS`, `Other`), ব্র্যান্ড, মডেল, সিরিয়াল নম্বর, ইনস্টলেশন/ক্রয় তারিখ এবং ওয়ারেন্টি তথ্য সংরক্ষিত থাকবে।
3. **অনুমতি:** Owner ও Manager Appliance যোগ ও সম্পাদনা করতে পারবেন। Technician কেবল নিজের অ্যাসাইন করা Job-এর Appliance তথ্য দেখতে পারবেন এবং কাজের অভিজ্ঞতা থেকে প্রয়োজনীয় তথ্য Job Notes-এ লিখবেন।
4. **Service History Link:** প্রতিটি Appliance-এর বিপরীতে অতীতের সব Completed/Cancelled Job-এর পূর্ণাঙ্গ টাইমলাইন থাকবে, যা Repeat Complaint যাচাই ও Follow-up Job তৈরিতে ব্যবহৃত হবে।

---

## ১০. Service Job Management

1. **Job তৈরি:** কেবল Owner এবং Manager নতুন Service Job তৈরি করতে পারবেন।
2. **বাধ্যতামূলক ও মূল তথ্য:** Customer নির্বাচন, Appliance নির্বাচন, Service Type (Installation, Repair, Regular Servicing ইত্যাদি), সমস্যার বিবরণ, Priority, Scheduled Date/Time এবং ঐচ্ছিক Technician Assignment।
3. **Archived Customer সুরক্ষা:** Archived Customer-এর নামে নতুন Job তৈরি করা যাবে না (প্রথমে Active করতে হবে)।
4. **Job History ও Repeat Job:**
   - `Completed` এবং `Cancelled` Job সরাসরি Reopen করা যাবে না।
   - পুনরায় কাজের প্রয়োজন হলে পূর্বের Job বা Appliance-এর রেফারেন্স থেকে নতুন **Follow-up Job** তৈরি করতে হবে।

---

## ১১. Technician Assignment

1. **Multiple Technician সাপোর্ট:** একটি Job-এ এক বা একাধিক Technician Assign করা যাবে।
2. **Primary বনাম Supporting Technician:**
   - প্রতিটি Assign-কৃত Job-এ অবশ্যই **১ জন Primary Technician** থাকবেন।
   - Primary Technician-এর সাথে **০, ১ বা একাধিক Supporting Technician** থাকতে পারবেন।
   - **Assumption:** Primary Technician ছাড়া কেবল Supporting Technician দিয়ে কোনো Job Assign করা যাবে না।
3. **দায়িত্বের বিভাজন:**
   - **Primary Technician:** Job-এর Status পরিবর্তন করতে পারবেন এবং Notes ও Work Updates দিতে পারবেন।
   - **Supporting Technician:** কেবল Notes ও Work Updates দিতে পারবেন; Job Status পরিবর্তন করতে পারবেন না।
   - **Owner ও Manager:** সবসময় Job Status পরিবর্তন ও Technician Assign/Unassign করতে পারবেন।
4. **Primary Technician Replacement নীতি (চূড়ান্ত):**
   - কোনো Job থেকে Primary Technician-কে সরাতে হলে এবং ওই Job-এ Supporting Technician থাকলে, Owner অথবা Manager-কে অবশ্যই Supporting Technician-দের মধ্য থেকে **নতুন Primary Technician নির্বাচন** করতে হবে।
   - নতুন Primary নির্বাচন না করা পর্যন্ত পুরোনো Primary Technician-কে সরানো যাবে না।
   - **Assumption:** নতুন Primary নির্বাচন একই অ্যাকশনে (Atomic Replacement) সম্পন্ন করা যাবে, অথবা Supporting Technician-কে Primary হিসেবে প্রমোট করার পর পুরোনো Primary-কে সরানো যাবে।
   - **Assumption:** যদি Job-এ কোনো Supporting Technician না থাকে (অর্থাৎ কেবল ১ জন Primary Technician-ই ছিলেন), তবে তাঁকে Unassign করলে Job-টি আবার `Pending` অবস্থায় ফিরে যাবে (যদি না সাথে সাথে অন্য কাউকে Assign করা হয়)।
5. **Staff Deactivation-এর পর Reassignment:**
   - কোনো Technician Deactivate হলে তাঁর হাতে থাকা অসমাপ্ত জব (`Assigned`, `In Progress`, `On Hold`) Owner বা Manager অন্য Active Technician-কে Assign করতে পারবেন (Supporting থাকলে তাঁদের মধ্য থেকে Primary নির্বাচন করে অথবা নতুন Technician Assign করে)।
6. **Technician Assignment History:**
   - প্রতিটি Job-এ কখন কাকে কোন ভূমিকায় (`Primary` / `Supporting`) Assign, Promote বা Unassign করা হয়েছে এবং কে করেছে—তার পূর্ণাঙ্গ History সংরক্ষিত থাকবে।

---

## ১২. Job Status & Workflow

### ক. প্রধান Job Status সমূহ (৬টি)
1. `Pending`
2. `Assigned`
3. `In Progress`
4. `On Hold`
5. `Completed`
6. `Cancelled`

### খ. স্বাভাবিক কর্মপ্রবাহ (Normal Workflow)
`Pending` → `Assigned` → `In Progress` → `Completed`

### গ. বিস্তারিত Transition Rules
1. **শুরুর Status:**
   - Technician ছাড়া Job তৈরি হলে → `Pending`।
   - Job তৈরির সময় Technician Assign করলে → `Assigned`।
2. **Assign ও Unassign:**
   - `Pending` → `Assigned` (Technician Assign করলে)।
   - `Assigned` → `Pending` (একমাত্র Technician-কে Unassign করলে)।
   - **Assumption:** `In Progress` অবস্থায় থাকা Job-এর একমাত্র Technician-কে (বা Deactivated Primary-কে) Unassign করে নতুন কাউকে না দিলে Job-টি `Pending`-এ ফিরবে; আর সরাসরি নতুন Primary Assign করলে Status `Assigned` হবে।
   - নতুন Technician Assign/Replace করলে Status `Assigned` (বা চলমান ক্ষেত্রে নির্ধারিত স্ট্যাটাসে) থাকবে।
3. **কাজ শুরু ও সমাপ্তি:**
   - `Assigned` → `In Progress` (কাজ শুরু হলে)।
   - `In Progress` → `Completed` (কাজ সম্পন্ন হলে)।
4. **On Hold ও Resume:**
   - কাজ সাময়িকভাবে আটকে গেলে `On Hold` করা যাবে।
   - `On Hold` থেকে **Resume** করলে Job-টি তার **আগের Status**-এ ফিরে আসবে।
   - **Assumption:** `Assigned` বা `In Progress` অবস্থা থেকে `On Hold`-এ যাওয়া যাবে; যদি `On Hold` থাকা অবস্থায় সকল Technician Unassign করা হয়, তবে Resume করলে টেকনিশিয়ান না থাকলে `Pending` এবং নতুন টেকনিশিয়ান থাকলে `Assigned` হবে।
5. **Cancelled ও Completed (Terminal States):**
   - `Completed` এবং `Cancelled` Job **সরাসরি Reopen করা যাবে না**।
   - নতুন কাজের প্রয়োজনে **Follow-up Job** তৈরি করতে হবে।
6. **Workflow Exception (ব্যতিক্রম):**
   - Owner ও Manager বিশেষ প্রয়োজনে স্বাভাবিক Workflow-এর ব্যতিক্রম করতে পারবেন (যেমন ধাপ এড়িয়ে `Pending → In Progress` বা `Assigned → Completed` করা), তবে সেক্ষেত্রে অবশ্যই **Reason** দিতে হবে।
   - **Assumption:** "Workflow-এর ব্যতিক্রম" কেবল অ-সমাপ্ত (`Pending`, `Assigned`, `In Progress`, `On Hold`) স্ট্যাটাসগুলোর মধ্যে প্রযোজ্য; `Completed` ও `Cancelled` Reopen করার ক্ষেত্রে নয় (কারণ সরাসরি Reopen নিষিদ্ধ)।
7. **Primary Technician-এর Status পরিবর্তনের সীমা (Assumption):**
   - Primary Technician স্বাভাবিক ধাপে `Assigned → In Progress → Completed` এবং কাজের বাধায় `On Hold` (Predefined Reason-সহ) করতে পারবেন ও `On Hold` থেকে Resume করতে পারবেন। তবে জব `Cancelled` করার ক্ষমতা কেবল **Owner ও Manager**-এর থাকবে—যাতে টেকনিশিয়ান একতরফাভাবে জব বাতিল করতে না পারেন।
8. **Cancel ও On Hold Reason (চূড়ান্ত তালিকা):**
   - `Cancelled` ও `On Hold` করার সময় Predefined Reason নির্বাচন করা **বাধ্যতামূলক**।
   - **`Other`** নির্বাচন করলে **বিস্তারিত Reason (Additional Note)** লেখা বাধ্যতামূলক; অন্যান্য ক্ষেত্রে Additional Note ঐচ্ছিক।

   **Cancel Reasons:**
   1. `Customer Cancelled`
   2. `Customer Unreachable`
   3. `Job Created by Mistake`
   4. `Parts Unavailable`
   5. `Other` *(বিস্তারিত Reason লেখা বাধ্যতামূলক)*

   **On Hold Reasons:**
   1. `Waiting for Parts`
   2. `Waiting for Customer Decision`
   3. `Technician Issue`
   4. `Waiting for Additional Work Approval`
   5. `Other` *(বিস্তারিত Reason লেখা বাধ্যতামূলক)*

9. **Status History:** প্রতিটি Status পরিবর্তন, পরিবর্তনকারীর নাম, সময় ও Reason/Exception Note অপরিবর্তনীয় Status History-তে সংরক্ষিত থাকবে।

---

## ১৩. Billing System

1. **Bill-এর মালিকানা ও অনুমতি:** কেবল **Owner** ও **Manager** Bill তৈরি এবং সম্পাদনা করতে পারবেন। Technician Bill তৈরি বা এডিট করতে পারবেন না।
2. **দুই ধরনের Bill:**
   - **Simple Bill:** ব্যবহারকারী সরাসরি `Total Amount` ইনপুট দেবেন।
     - সূত্র: `Final Bill = Total Amount`
   - **Detailed Bill:** ব্যবহারকারী আলাদাভাবে নিচের ৩টি মান দেবেন:
     - `Service Charge`
     - `Parts Cost`
     - `Fixed Discount`
     - সূত্র: `Subtotal = Service Charge + Parts Cost`
     - সূত্র: `Final Bill = Subtotal - Fixed Discount`
3. **Discount ও Validation Rules:**
   - Discount কেবল **Fixed Amount** হবে, Percentage (`%`) নয়।
   - `Discount >= 0` (Negative হতে পারবে না)।
   - `Discount <= Subtotal` (Subtotal-এর বেশি হতে পারবে না; ফলে `Final Bill >= 0`)।
4. **Bill Type পরিবর্তন:**
   - কোনো Payment রেকর্ড না হয়ে থাকলে (`Total Paid = 0`) Simple ও Detailed Bill-এর মধ্যে পরিবর্তন করা যাবে।
   - একবার কোনো Valid Payment হয়ে গেলে সরাসরি Bill Type পরিবর্তন করা যাবে না (Section 17 দেখুন)।
5. **Zero Amount Bill (`No Charge`):**
   - Warranty বা অন্য কারণে `Final Bill = 0` হলে Bill-এর Payment Status হবে **`No Charge`**।
   - যদি `No Charge` জবে পূর্বে Advance নেওয়া থাকে, তবে Section 18 অনুযায়ী Owner-এর অনুমোদনে Advance Refund করতে হবে।
6. **Assumption:** প্রতিটি Service Job-এর বিপরীতে সর্বোচ্চ **১টি প্রধান Bill** থাকবে এবং বাংলাদেশে প্রচলিত মুদ্রা `৳` (BDT)-তে হিসাব হবে (পয়সা/দশমিক প্রয়োজন হলে সর্বোচ্চ ২ দশমিক ঘর, অথবা পূর্ণসংখ্যা—*Assumption: পূর্ণসংখ্যা বা ২-দশমিক উভয়কে নিরাপদভাবে হ্যান্ডেল করার জন্য সংখ্যাসূচক স্টোরেজ*)।

---

## ১৪. Advance & Partial Payments

1. **Job সমাপ্তির আগে Payment:** Job `Completed` হওয়ার আগেও (`Pending`, `Assigned`, `In Progress`, `On Hold` অবস্থায়) Customer-এর কাছ থেকে **Advance** বা **Partial Payment** নেওয়া যাবে।
2. **Bill তৈরির আগে Advance Payment (Assumption — Overpayment সামঞ্জস্য):**
   - যদি Bill তৈরি হওয়ার **আগেই** Advance Payment রেকর্ড করা হয় (যেখানে চূড়ান্ত বিল এখনো নির্ধারিত হয়নি), তাহলে Advance এন্ট্রি করা যাবে এবং জব `Total Paid`-এ যোগ হবে।
   - পরবর্তীতে যখন Owner/Manager Bill তৈরি করবেন, তখন যদি `Final Bill < Net Paid` হয় (অথবা জব `No Charge` বা `Cancelled` হয়), তাহলে অতিরিক্ত টাকা **`Refundable Amount`** হিসেবে গণ্য হবে এবং Section 18 অনুযায়ী Owner-এর অনুমোদনে Refund করতে হবে।
   - আর যদি Bill ইতিমধ্যেই তৈরি থাকে, তাহলে সবসময় `Payment Amount <= Due` নিয়ম প্রযোজ্য হবে (Overpayment গ্রহণ করা যাবে না)।

---

## ১৫. Payment Management

1. **অনুমোদিত Payment Methods:**
   - **Owner ও Manager:** `Cash`, `bKash`, `Nagad`, `Rocket`, `Bank Transfer` (৫টি মাধ্যম)।
   - **Technician (Owner-এর অনুমতি থাকলে):** `Cash`, `bKash`, `Nagad` (৩টি মাধ্যম)।
   - **Technician (অনুমতি না থাকলে):** কোনো Payment রেকর্ড করতে পারবেন না।
   - **Assumption:** অনুমতিপ্রাপ্ত Technician কেবল **নিজের অ্যাসাইন করা Job**-এর পেমেন্ট রেকর্ড করতে পারবেন (দোকানের অন্য অসংযুক্ত জবের নয়)।
2. **Payment Metadata (Collected By বনাম Recorded By):**
   - প্রতিটি Payment রেকর্ডে **`Collected By`** (কে টাকা সংগ্রহ করেছে) এবং **`Recorded By`** (কে সিস্টেমে এন্ট্রি করেছে) আলাদাভাবে সংরক্ষণ করতে হবে।
   - **Assumption:** যে Technician-এর সিস্টেমে Payment Record করার অনুমতি নেই, তিনি মাঠ থেকে টাকা এনে Manager/Owner-কে জমা দিলে Manager/Owner এন্ট্রি দেওয়ার সময় `Recorded By` হিসেবে নিজেকে এবং `Collected By` হিসেবে ওই Technician-কে (বা প্রযোজ্য স্টাফকে) নির্বাচন করতে পারবেন—যাতে প্রকৃত হিসাবদায়বদ্ধতা (Accountability) ঠিক থাকে।
3. **Date ও Timestamp Rules:**
   - **Backdated Payment** (অতীতের তারিখের পেমেন্ট) করা যাবে।
   - **Future Date**-এর (ভবিষ্যতের তারিখের) Payment করা যাবে না।
   - প্রকৃত **`Payment Date`** এবং সিস্টেমে এন্ট্রির **`Entry Date/Time`** (সার্ভার টাইম) আলাদাভাবে সংরক্ষণ করতে হবে।
4. **Transaction Reference Rules:**
   - **Cash Payment:** Transaction ID প্রয়োজন নেই।
   - **Digital Payment** (`bKash`, `Nagad`, `Rocket`, `Bank Transfer`): **Transaction ID** রাখতে হবে; তবে তাৎক্ষণিকভাবে Transaction ID না থাকলে **Reference / Note** দেওয়ার সুযোগ থাকবে (অর্থাৎ Transaction ID অথবা Reference/Note—দুটির একটি দেওয়া বাধ্যতামূলক)।
5. **Payment ও Due হিসাবের সূত্র:**
   - `Total Paid` = সব Valid (অ-বাতিলকৃত/Non-Voided) Payment-এর যোগফল।
   - `Total Refunded` = সব Approved ও সম্পন্ন Refund-এর যোগফল।
   - `Net Paid = Total Paid - Total Refunded`।
   - সাধারণ জবে (`Final Bill > 0` এবং `Cancelled` নয়):
     - `Overpayment` (নতুন `Payment > Due`) গ্রহণযোগ্য নয়।
     - `Due = max(0, Final Bill - Net Paid)`।
     - `Net Paid > Final Bill` হলে (যেমন Bill Correction-এর পর বিল কমে গেলে বা বেশি Advance থাকলে): `Refundable Amount = Net Paid - Final Bill` এবং `Due = 0`।
6. **Payment Status সমূহ (৪টি):**
   - `No Charge`: `Final Bill = 0` (Warranty/Free Job; Advance থাকলে Refund Pending আলাদাভাবে ট্র্যাক হবে)।
   - `Unpaid`: `Final Bill > 0` এবং `Net Paid = 0`।
   - `Partial`: `Final Bill > 0` এবং `0 < Net Paid < Final Bill`।
   - `Paid`: `Final Bill > 0` এবং `Net Paid = Final Bill` (`Due = 0`)।

---

## ১৬. Payment Correction

1. **No Direct Deletion:** সিস্টেম থেকে কোনো Payment রেকর্ড সরাসরি Delete করা যাবে না।
2. **Manager Payment Correction Request (চূড়ান্ত):**
   - Manager সরাসরি কোনো Payment **Void / Reverse** করতে পারবেন না।
   - ভুল পেমেন্ট সংশোধনের জন্য Manager **Payment Correction Request** পাঠাবেন (যাতে সংশোধনের কারণ ও প্রস্তাবিত তথ্য উল্লেখ থাকবে)।
   - **Owner** সেই Request **Approve** অথবা **Reject** করবেন (Reject করলে কারণ উল্লেখ করতে হবে — *Assumption*)।
   - Approve হলে **Owner** পুরোনো ভুল Payment-টি **Void / Reverse** করবেন এবং তারপর সঠিক Payment রেকর্ড করবেন।
   - Owner নিজেও সরাসরি যেকোনো ভুল Payment Void / Reverse করতে পারবেন।
3. **বাধ্যতামূলক Reason ও সংরক্ষণ:**
   - প্রতিটি Void / Reverse-এর জন্য **Reason** লেখা বাধ্যতামূলক।
   - Void / Reverse হওয়া পুরোনো Payment রেকর্ড মুছে না গিয়ে সিস্টেমে `Voided/Reversed` অবস্থায় সংরক্ষিত থাকবে এবং `Total Paid` হিসাব থেকে বাদ যাবে।
   - Request, Approval/Rejection, Void/Reverse এবং নতুন Payment-এর সম্পূর্ণ **Audit History** সংরক্ষিত থাকবে।

---

## ১৭. Bill Correction

1. **Payment-এর পর সরাসরি পরিবর্তন নিষেধ:** কোনো জবে একবার Valid Payment হয়ে গেলে Bill সরাসরি এডিট বা Bill Type পরিবর্তন করা যাবে না।
2. **Bill Correction Request ও Approval:**
   - **Manager:** পেমেন্ট হওয়ার পর বিল সংশোধনের প্রয়োজন হলে **Bill Correction Request** পাঠাবেন।
   - **Owner:** Manager-এর পাঠানো Request **Approve** অথবা **Reject** করবেন।
   - **Owner-এর সরাসরি সংশোধন:** Owner নিজেও সরাসরি Bill Correction করতে পারবেন।
3. **বাধ্যতামূলক ইতিহাস ও Due পুনঃহিসাব:**
   - যেকোনো Bill Correction-এ **Correction Reason** দেওয়া বাধ্যতামূলক।
   - **Old Bill**, **New Bill** (উপাংশসহ) এবং পূর্ণাঙ্গ **Correction History** সংরক্ষিত থাকবে।
   - সংশোধনের পর `Due` এবং `Payment Status` স্বয়ংক্রিয়ভাবে পুনরায় হিসাব হবে।
4. **Bill Correction-এর পর `New Final Bill < Net Paid` হলে (Assumption):**
   - সংশোধনের কারণে নতুন বিল যদি ইতিমধ্যে নেওয়া নিট পেমেন্টের চেয়ে কম হয় (যেমন ভুল পেমেন্ট নয়, বরং কাস্টমারকে ডিসকাউন্ট বাড়ানো হয়েছে), তবে অতিরিক্ত অংশ **`Refundable Amount`** (`Net Paid - New Final Bill`) হিসেবে গণ্য হবে এবং Refund Workflow-এর মাধ্যমে কাস্টমারকে ফেরত দিতে হবে; আর যদি পেমেন্ট এন্ট্রি নিজেই ভুল হয়ে থাকে তবে Owner Payment Void/Reverse করবেন।
   - **Assumption:** Bill Correction প্রক্রিয়ায় Owner অনুমোদনের মাধ্যমে Simple ↔ Detailed রূপান্তর করতে চাইলে করতে পারবেন, তবে পুরোনো বিলের পূর্ণ Snapshot সংরক্ষিত থাকবে।

---

## ১৮. Refund Management

1. **কখন Refund প্রয়োজন হয়:**
   - **Job Cancelled:** পূর্বে Advance বা Partial Payment নেওয়া কোনো Job `Cancelled` হলে।
   - **No Charge Job:** Warranty বা অন্য কোনো কারণে Job `No Charge` (`Final Bill = 0`) ঘোষিত হলে পূর্বে নেওয়া Advance Customer-কে ফেরত দিতে হবে।
   - **Bill Correction Excess (Assumption):** Bill কমানোর কারণে `Net Paid > Final Bill` হলে অতিরিক্ত অংশ ফেরত দিতে হবে।
2. **Approval Workflow:**
   - প্রতিটি Advance/Excess Refund-এর জন্য **Owner Approval** বাধ্যতামূলক।
   - **Assumption:** Manager বা Owner Refund-এর প্রয়োজন চিহ্নিত করে Refund Entry/Request তৈরি করতে পারবেন, কিন্তু চূড়ান্ত অনুমোদন (এবং Refund কার্যকর) কেবল **Owner** করবেন।
3. **বাধ্যতামূলক তথ্য ও সংরক্ষণ:**
   - প্রতিটি Refund রেকর্ডে নিচের তথ্যগুলো সংরক্ষণ করতে হবে:
     - **Refund Amount** (`0 < Refund Amount <= Refundable Amount`)
     - **Refund Date** (Future Date নয়)
     - **Refund Method** (`Cash`, `bKash`, `Nagad`, `Rocket`, `Bank Transfer`)
     - **Refund Reason** (বাধ্যতামূলক)
     - **Approved By** (Owner) ও **Processed By**
   - **Refund History কখনোই মুছে ফেলা যাবে না** (Immutable Record)।
4. **Accounting Impact:**
   - Refund অনুমোদিত ও রেকর্ড হলে তা `Total Refunded`-এ যোগ হবে এবং `Net Paid = Total Paid - Total Refunded` কমবে; ফলে `Refundable Amount` কমে `0` হয়ে যাবে এবং জবের আর্থিক হিসাব সম্পূর্ণভাবে মিলে যাবে।

---

## ১৯. Dashboard & Financial Visibility

1. **Shop Owner:** পূর্ণ বিজনেস ও Financial Dashboard দেখবেন—আজকের/মাসিক জব সারাংশ, মোট বিল (`Total Billed`), মোট আদায় (`Total Collected`), মোট ফেরত (`Total Refunded`), নিট আয়, মোট বকেয়া (`Total Due`), টেকনিশিয়ান অবস্থা এবং Pending Correction/Refund Requests।
2. **Manager:** দোকানের অপারেশনাল ড্যাশবোর্ড ও **Financial Dashboard** দেখবেন (মোট বিল, আদায়, বকেয়া, জব স্ট্যাটাস সারাংশ ও নিজ পাঠানো Request-গুলোর অবস্থা)।
3. **Technician:** কেবল নিজের কাজের ড্যাশবোর্ড দেখবেন (নিজের `Assigned`, `In Progress`, `On Hold` ও `Completed Today` জবের সংখ্যা এবং নিজের কাজের তালিকা)। দোকানের Financial Dashboard, মোট আয়/বকেয়া বা অন্য কোনো Technician-এর আর্থিক তথ্য দেখতে পারবেন না।

---

## ২০. Shop Subscription & Deactivation

1. **Subscription Management:** Platform Super Admin প্রতিটি Shop-এর Subscription Plan, মেয়াদ ও Active/Deactivated অবস্থা পরিচালনা করবেন।
2. **Shop Deactivation-এর নিয়ম:**
   - Super Admin কোনো Shop Deactivate করলে ওই Shop-এর **কোনো Member** (Owner, Manager, Technician) সেই Shop-এ প্রবেশ করতে পারবেন না।
   - একাধিক Shop-এ যুক্ত User-দের অন্যান্য **Active Shop**-এ প্রবেশাধিকার ও কাজ সম্পূর্ণ অক্ষত থাকবে।
   - Deactivated Shop-এর **Customer, Appliance, Job, Bill, Payment, Refund ও Audit Data** কোনোভাবেই মুছে ফেলা হবে না—সম্পূর্ণ অক্ষত থাকবে।
   - Super Admin Shop-টি পুনরায় **Activate** করলে পূর্বের সব তথ্য, স্টাফ এবং সেটিংসসহ কাজ আগের মতোই চালু হবে।

---

## ২১. Platform Super Admin

1. **মূল ক্ষমতা:**
   - নতুন Shop Account তৈরি করা।
   - Shop Active / Deactivate করা।
   - Subscription Management পরিচালনা করা।
2. **ডেটা গোপনীয়তা ও Support Access নীতি (চূড়ান্ত):**
   - Shop Owner-এর স্পষ্ট অনুমতি ছাড়া Super Admin কোনো Shop-এর ভিতরের **Customer, Job, Payment ও Financial Data** দেখতে পারবেন না।
   - Support-এর প্রয়োজনে Super Admin-কে **Owner-এর স্পষ্ট অনুমতি** নিয়ে **Support Access** গ্রহণ করতে হবে।
   - **সময়সীমা ও নিয়ন্ত্রণ:**
     - প্রতিটি Support Access সর্বোচ্চ **১ ঘণ্টা (60 Minutes)**-এর জন্য কার্যকর থাকবে।
     - সময় শেষ হওয়ার আগেই কাজ শেষ হলে Super Admin নিজে Support Access বন্ধ করতে পারবেন।
     - ১ ঘণ্টা সময় শেষ হয়ে গেলে Access **স্বয়ংক্রিয়ভাবে বন্ধ (Auto-Expire)** হয়ে যাবে।
     - আরও সময় প্রয়োজন হলে **Owner নতুন করে অনুমতি দিয়ে** সময় বাড়াতে (নতুন ১ ঘণ্টার সেশন দিতে) পারবেন।
   - **Audit Log:** প্রতিটি Support Access-এর **Reason**, **Owner Approval Timestamp**, **Start/End Time**, **Duration** এবং সেশনে করা সব কার্যক্রম (Activity) Audit Log-এ সংরক্ষণ করতে হবে।
   - **Assumption:** নিরাপত্তার স্বার্থে Support Access চলাকালীন Super Admin ডেটা দেখতে/ডায়াগনসিস করতে পারবেন (**Read-only Support Mode**), সরাসরি কোনো আর্থিক রেকর্ড (Bill/Payment/Refund) তৈরি বা পরিবর্তন করতে পারবেন না।

---

## ২২. Security & Multi-Tenant Isolation

1. **Strict Tenant Isolation (`organization_id`):**
   - সব বিজনেস টেবিলে `organization_id` থাকবে এবং PostgreSQL **Row-Level Security (RLS)** ও সার্ভার-সাইড ভ্যালিডেশনের মাধ্যমে প্রতিটি কোয়েরি শুধু সক্রিয় ও অনুমোদিত `organization_id`-তে সীমাবদ্ধ থাকবে।
2. **Server-Side Authorization:**
   - Role (`super_admin`, `owner`, `manager`, `technician`), Technician `can_collect_payment`, Shop Active স্ট্যাটাস এবং Staff Active স্ট্যাটাস কেবল ফ্রন্টএন্ড UI-তে নয়, প্রতিটি API / Edge Function / RLS পলিসিতে যাচাই হবে।
3. **Authentication & Password Hygiene:**
   - Mobile OTP Verification ও OTP Password Reset-এ Rate Limiting ও Expiry থাকবে (*Assumption: OTP মেয়াদ ও ভুল প্রচেষ্টা সীমিত থাকবে*)।
   - Password কমপক্ষে ৮ অক্ষর এবং Database-এ সর্বদা Secure Hash হিসেবে থাকবে।
4. **Super Admin Access Boundary:**
   - Active, Owner-approved ও অ-মেয়াদোত্তীর্ণ Support Session টোকেন ছাড়া Super Admin-এর জন্য কোনো Shop-এর Tenant Data অ্যাক্সেস করা প্রযুক্তিগতভাবেই ব্লক থাকবে।

---

## ২৩. Audit Logs & Data Retention

1. **Immutable Records:** নিচের রেকর্ডগুলো কখনোই Hard Delete করা যাবে না:
   - Customer Profile (Archive করা যাবে, Delete নয়)
   - Staff History (Deactivate করা যাবে, অতীত Job/Payment মুছবে না)
   - Job Status History ও Technician Assignment History
   - Payment Records (Void/Reverse হলেও রেকর্ড থাকবে)
   - Payment Correction Requests & Approvals
   - Bill Correction Requests, Old/New Bill Snapshots & Approvals
   - Refund Records & Approvals
   - Super Admin Support Access Logs
2. **প্রতিটি Audit Entry-তে যা থাকবে:** `organization_id`, Action Type, Actor (`user_id` ও Role), Target Entity ও ID, Old Value / New Value, Reason (যেখানে প্রযোজ্য) এবং সার্ভার Timestamp।

---

## ২৪. Validation & Business Constraints

1. **Authentication:** Password দৈর্ঘ্য >= ৮ অক্ষর; Mobile OTP Verification সফল না হলে Registration/Invitation সম্পূর্ণ হবে না।
2. **Customer:** Duplicate Mobile Number হলে non-blocking Warning; Archived Customer-এ নতুন Job তৈরি ব্লক।
3. **Job & Technicians:**
   - `On Hold` বা `Cancelled`-এ Predefined Reason বাধ্যতামূলক; `Other` হলে বিস্তারিত Note বাধ্যতামূলক।
   - Supporting Technician থাকলে নতুন Primary নির্বাচন ছাড়া পুরোনো Primary সরানো ব্লক।
   - `Completed` ও `Cancelled` Job সরাসরি Reopen ব্লক।
   - Workflow ব্যতিক্রম (Owner/Manager) হলে Reason বাধ্যতামূলক।
4. **Billing:**
   - `Total Amount >= 0`, `Service Charge >= 0`, `Parts Cost >= 0`, `Fixed Discount >= 0`।
   - `Fixed Discount <= (Service Charge + Parts Cost)` (Percentage Discount অনুমোদিত নয়)।
   - `Total Paid > 0` হলে সরাসরি Bill এডিট ও Bill Type পরিবর্তন ব্লক।
5. **Payment:**
   - `Payment Amount > 0`; Bill তৈরি থাকলে `Payment Amount <= Due`।
   - `Payment Date <= Current Date` (Future Date ব্লক)।
   - `Collected By` ও `Recorded By` বাধ্যতামূলক।
   - Digital Payment-এ Transaction ID অথবা Reference/Note বাধ্যতামূলক।
   - Technician-এর `can_collect_payment = true` না হলে এবং মেথড `Cash`/`bKash`/`Nagad`-এর বাইরে হলে ব্লক।
6. **Correction & Refund:**
   - Payment Delete নিষিদ্ধ; Void/Reverse (Owner only) ও Bill Correction-এ Reason বাধ্যতামূলক।
   - `0 < Refund Amount <= Refundable Amount`; Refund Date Future হতে পারবে না; Owner Approval ও Reason বাধ্যতামূলক।
7. **Support Access:** Owner Approval ছাড়া প্রবেশ নিষিদ্ধ; Duration <= ৬০ মিনিট এবং Auto-expire।

---

## ২৫. Edge Cases & Exception Handling

| ক্রম | Edge Case (বিশেষ পরিস্থিতি) | সিস্টেমের আচরণ ও নিয়ম |
|---|---|---|
| ১ | **একটি জবে Advance নেওয়ার পর Job `Cancelled` হলো** | জবের `Net Paid` সম্পূর্ণ `Refundable Amount` হিসেবে চিহ্নিত হবে। Owner-এর অনুমোদনে Refund Record তৈরি করে Customer-কে ফেরত দেওয়া হবে এবং Refund History সংরক্ষিত থাকবে। |
| ২ | **একটি জবে Advance নেওয়ার পর Job `No Charge` (`Final Bill = 0`) হলো** | Payment Status হবে `No Charge`, আর আগে নেওয়া Advance `Refundable Amount` হবে। Owner Approval-এর মাধ্যমে Refund করে হিসাব শূন্য করতে হবে। |
| ৩ | **Payment নেওয়ার পর Bill Correction করে বিল কমানো হলো (`New Final Bill < Net Paid`)** | সরাসরি এডিট নয়, Bill Correction Approval-এর মাধ্যমে হবে। অতিরিক্ত অংশ (`Net Paid - New Final Bill`) কাস্টমারের জন্য `Refundable Amount` হবে (অথবা ভুল পেমেন্ট হলে Owner Void/Reverse করবেন)। `Due` কখনো ঋণাত্মক হবে না। |
| ৪ | **একজন Primary + ২ জন Supporting Technician থাকা জব থেকে Primary-কে সরাতে চাওয়া হলো** | সিস্টেম সরাসরি সরানো আটকে দেবে এবং Supporting ২ জনের মধ্য থেকে নতুন Primary নির্বাচন করতে বলবে। নির্বাচন সম্পন্ন হলেই কেবল পুরোনো Primary-কে সরানো যাবে। |
| ৫ | **কাজ `In Progress` থাকা অবস্থায় Primary Technician Deactivate হলেন** | তাঁর অ্যাকাউন্টে লগইন সাথে সাথে বন্ধ হবে, কিন্তু জব ও অতীত কাজ অক্ষত থাকবে। Owner বা Manager Supporting-দের মধ্য থেকে নতুন Primary নির্ধারণ করে (অথবা নতুন Technician Assign করে) কাজ চালিয়ে নেবেন। |
| ৬ | **একই Customer ভুলবশত দুবার তৈরি বা Archived অবস্থায় Duplicate Mobile দিয়ে এন্ট্রি** | একই Mobile Number দিলে Warning দেখাবে (Archived প্রোফাইল থাকলে সেটিও নির্দেশ করবে)। ব্যবহারকারী চাইলে আলাদা Profile তৈরি করতে পারবেন, অথবা আগের Archived প্রোফাইল Reactivate করতে পারবেন। |
| ৭ | **Shop A Deactivated, কিন্তু Staff-টি Shop B-তেও কাজ করেন** | Login-এর পর Shop A-তে প্রবেশ ব্লক থাকবে (বা নির্বাচনযোগ্য হবে না), কিন্তু Shop B-তে স্বাভাবিক Role ও Permission অনুযায়ী কাজ করতে পারবেন। Shop A Reactivate হলে আগের সব ডেটা ফিরে আসবে। |
| ৮ | **Super Admin Support Access-এর সময় ১ ঘণ্টা পার হয়ে গেছে** | সিস্টেম স্বয়ংক্রিয়ভাবে Support Session বাতিল করে Shop ডেটা অ্যাক্সেস বন্ধ করবে। কাজ বাকি থাকলে Owner-কে নতুন করে অনুমতি দিতে হবে। |
| ৯ | **অনুমতিহীন Technician মাঠ থেকে Cash নিয়ে এসেছেন** | Technician নিজে অ্যাপে Payment Record করতে পারবেন না। Manager বা Owner পেমেন্ট এন্ট্রি দেওয়ার সময় `Recorded By` হিসেবে নিজেকে এবং `Collected By` হিসেবে ওই Technician-কে সিলেক্ট করবেন। |
| ১০ | **Manager একই জবে ভুল পেমেন্ট ও ভুল বিল দুটোই দেখতে পেলেন** | Manager যথাক্রমে `Payment Correction Request` (Owner-কে Void/Reverse করে নতুন এন্ট্রির জন্য) এবং `Bill Correction Request` পাঠাবেন। Owner অনুমোদন করলে সঠিক ক্রমে (প্রথমে ভুল পেমেন্ট Void, তারপর বিল সংশোধন ও সঠিক পেমেন্ট) হিসাব ঠিক করা হবে। |

---

## ২৬. MVP Exclusions

MVP-তে নিচের ফিচারগুলো রাখা হচ্ছে না (ভবিষ্যৎ ধাপের জন্য সংরক্ষিত):
- Automated Online Payment Gateway (bKash/Nagad/SSLCommerz API অটো-ডিডাকশন)।
- Full Accounting / Double-Entry Ledger, Payroll ও Spare-Parts Warehouse/Inventory ERP।
- Customer Self-Service Portal বা B2C Marketplace।
- Automated Bulk SMS/WhatsApp Marketing Campaigns।
- Native Android App (প্রথম ধাপ Responsive Web App; পরবর্তীতে PWA ও Android App)।

---

## ২৭. Assumptions & Remaining Risks

### ক. নথিতে গৃহীত প্রধান Assumptions (সামঞ্জস্যের জন্য নির্ধারিত)
1. **User Identity:** একজন User-এর জন্য Mobile Number ভিত্তিক একটি কেন্দ্রীয় Auth Account থাকবে, যা একাধিক Shop-এর Membership ধারণ করবে; Staff Password-ও Owner-এর মতো কমপক্ষে ৮ অক্ষরের হবে।
2. **Primary Technician Status Scope:** Primary Technician `Assigned → In Progress → Completed` এবং `On Hold` (Reason-সহ) করতে পারবেন; `Cancelled` কেবল Owner/Manager করতে পারবেন।
3. **Workflow Exception Scope:** Owner/Manager-এর Workflow ব্যতিক্রম চলমান স্ট্যাটাসগুলোর মধ্যে সীমাবদ্ধ থাকবে; `Completed` ও `Cancelled` Reopen হবে না (Follow-up Job তৈরি হবে)।
4. **Permitted Technician Payment Scope:** অনুমতিপ্রাপ্ত Technician কেবল নিজের অ্যাসাইন করা জবের পেমেন্ট রেকর্ড করতে পারবেন; `Collected By` হিসেবে অনুমোদনহীন Technician-কেও Manager/Owner এন্ট্রির সময় সিলেক্ট করতে পারবেন।
5. **Accounting & Refund Formula:** `Net Paid = Total Paid - Total Refunded` এবং `Bill Correction < Net Paid` বা `Cancelled`/`No Charge`-এ অতিরিক্ত Advance হলে তা `Refundable Amount` হিসেবে Owner-approved Refund-এর মাধ্যমে সমন্বিত হবে।
6. **Customer Archive Limit:** Archived Customer-এর নামে নতুন Job তৈরি করা যাবে না যতক্ষণ না Reactivate করা হয়।
7. **Support Access Mode:** ১ ঘণ্টার Super Admin Support Access কেবল Read-only Diagnostic Access হবে।

### খ. Remaining Risks (ঝুঁকি ও করণীয়)
1. **SMS / OTP Gateway নির্ভরতা:** Registration, Login Password Reset ও Staff Invitation সম্পূর্ণ Mobile OTP নির্ভর হওয়ায় SMS ডেলিভারি বিলম্ব বা গেটওয়ে ব্যর্থতা অনবোর্ডিং আটকে দিতে পারে। (সমাধান: নির্ভরযোগ্য স্থানীয় SMS Aggregator + Retry/Cooldown ও Rate Limit)।
2. **Backdated Payment ও মাসিক হিসাব:** ব্যাকডেটেড পেমেন্ট অনুমোদিত হওয়ায় পূর্ববর্তী তারিখের ক্যাশ রিপোর্ট বদলে যেতে পারে। (সমাধান: রিপোর্টে `Payment Date` ও `Entry Date` আলাদা ফিল্টার রাখা)।
3. **Multi-Shop Context ভুল:** একাধিক Shop-এ কাজ করা স্টাফ ভুল দোকানে জব বা পেমেন্ট দিয়ে ফেলতে পারেন। (সমাধান: UI Topbar-এ বর্তমান Shop নাম ও রঙ/ব্যাজ দিয়ে স্পষ্ট চিহ্নিত করা)।
4. **Advance + Bill Correction জটিলতা:** জব বাতিল বা বিল কমানোর পর Pending Refund-গুলো Owner সময়মতো অনুমোদন না করলে হিসাব ঝুলে থাকতে পারে। (সমাধান: Owner ড্যাশবোর্ডে "Pending Refunds / Requests" আলাদা অ্যালার্ট কার্ড রাখা)।

---

## ২৮. Future Enhancements

1. **Phase 2 — PWA (Progressive Web App):** অফলাইন-সহায়ক অ্যাপ শেল, হোম-স্ক্রিন ইনস্টলেশন এবং Push Notification।
2. **Phase 3 — Dedicated Android App:** একই Supabase Backend ব্যবহার করে ফিল্ড টেকনিশিয়ানদের জন্য Native/Hybrid Android App।
3. **Parts Inventory ও Warranty Tracking:** স্পেয়ার-পার্টস স্টক ব্যবস্থাপনা এবং স্বয়ংক্রিয় ওয়ারেন্টি/সার্ভিস রিমাইন্ডার।
4. **SMS / WhatsApp Transactional Alerts:** জব কনফার্মেশন, টেকনিশিয়ান অ্যাসাইন ও বিল/রসিদ লিংক স্বয়ংক্রিয়ভাবে কাস্টমারকে পাঠানো।
5. **Online Payment Gateway ও Thermal Receipt Print:** কাস্টমারের জন্য bKash/Nagad পেমেন্ট লিংক এবং দোকানের পজ প্রিন্টার সাপোর্ট।

---

## ২৯. Consistency Audit ও বিদ্যমান Documentation alignment

এই স্পেসিফিকেশন চূড়ান্ত করার পূর্বে সম্পূর্ণ Consistency Audit সম্পন্ন করা হয়েছে:
- **পূর্বের সব Conflict সমাধান হয়েছে:**
  - *Manager Payment Correction:* Manager Request → Owner Approve/Reject → Owner Void/Reverse ও সঠিক এন্ট্রি চূড়ান্ত হয়েছে।
  - *Primary Technician Replacement:* Supporting থাকলে নতুন Primary নির্বাচন ছাড়া পুরোনো Primary সরানো যাবে না।
  - *Customer Delete বনাম Archive ও Duplicate Mobile:* Delete স্থায়ীভাবে বাতিল হয়ে Archive/Reactivate (Owner/Manager) এবং Duplicate Mobile-এ Warning-সহ আলাদা Profile চূড়ান্ত হয়েছে।
  - *Shop Deactivation ও Owner Password:* Deactivated Shop-এ প্রবেশ সম্পূর্ণ বন্ধ (অন্য Active Shop চালু থাকবে) এবং ৮+ অক্ষর + Secure Hash + Mobile OTP নীতি চূড়ান্ত হয়েছে।
  - *Advance Refund (Cancel ও No Charge), Support Access (সর্বোচ্চ ১ ঘণ্টা) ও Predefined Reasons:* সবগুলো স্পষ্টভাবে নির্ধারিত হয়েছে।
- **পরবর্তী ধাপে যেসব বিদ্যমান ডকুমেন্ট আপডেট করতে হবে (ভবিষ্যতে আলাদা টাস্কে):**
  - [PROJECT_OVERVIEW.md](file:///home/abubakar/meramot/docs/PROJECT_OVERVIEW.md), [PRODUCT_REQUIREMENTS.md](file:///home/abubakar/meramot/docs/PRODUCT_REQUIREMENTS.md), [USER_FLOWS.md](file:///home/abubakar/meramot/docs/USER_FLOWS.md), [TECHNICAL_ARCHITECTURE.md](file:///home/abubakar/meramot/docs/TECHNICAL_ARCHITECTURE.md), [UI_UX_GUIDELINES.md](file:///home/abubakar/meramot/docs/UI_UX_GUIDELINES.md) এবং [DESIGN_SYSTEM.md](file:///home/abubakar/meramot/docs/DESIGN_SYSTEM.md) — এই ফাইলগুলোর স্ক্রিন, পারমিশন ম্যাট্রিক্স, ডেটা মডেল ও ব্যাজগুলো এই `MVP_BUSINESS_RULES.md` v2.0 অনুযায়ী হালনাগাদ করতে হবে।
