# ServiceBondhu — UI/UX Design Guidelines

> **সংস্করণ:** v2.0 (Aligned with Final MVP Business Rules)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)  
> **ডিজাইন প্রেরণা:** Linear, Stripe Dashboard এবং আধুনিক B2B SaaS Admin Panels  
> **মূল লক্ষ্য:** প্রিমিয়াম, শান্ত এবং ভুল-প্রতিরোধী ইন্টারফেস—যা বাংলাদেশের সার্ভিসিং ব্যবসার মালিক, ম্যানেজার ও টেকনিশিয়ানরা ন্যূনতম প্রশিক্ষণেই নিরাপদে ব্যবহার করতে পারবেন।

---

## ১. ডিজাইন দর্শন (Core Design Philosophy)

1. **Calm & Focused Interface:** Clean White (`#FFFFFF`) সারফেস, Soft Neutral (`#F8FAFC`) ব্যাকগ্রাউন্ড এবং সূক্ষ্ম `1px` বর্ডার (`#E2E8F0`) ব্যবহার করা হবে—যাতে দীর্ঘ সময় কাজ করলেও চোখে চাপ না পড়ে।
2. **Role-Appropriate Simplicity:** প্রতিটি Role কেবল নিজের কাজের জন্য প্রয়োজনীয় মেনু, ডেটা এবং অ্যাকশন বাটন দেখতে পাবে। অননুমোদিত বাটন UI-তে দেখিয়ে বিভ্রান্তি তৈরি করা হবে না (এবং ব্যাকএন্ডেও তা সুরক্ষিত থাকবে)।
3. **Financial Safety & Mistake Prevention:** বিল সংশোধন, পেমেন্ট Void/Reverse, রিফান্ড অনুমোদন, জব বাতিল বা Primary টেকনিশিয়ান পরিবর্তনের মতো গুরুত্বপূর্ণ কাজে স্পষ্ট Confirmation, Mandatory Reason এবং Preview থাকবে।
4. **Consistent Pattern Across Screens:** একই কাজের জন্য (যেমন Customer Quick Add, Status Reason Modal, Payment Form) সব স্ক্রিনে একই UI প্যাটার্ন ও নিয়ম ব্যবহৃত হবে।

---

## ২. Shop Context ও Multi-Shop UX

1. **স্পষ্ট Current Shop Context:**
   - Topbar বা Sidebar-এর শীর্ষে সবসময় বর্তমানে সক্রিয় **Shop-এর নাম** এবং ওই Shop-এ ব্যবহারকারীর **Role Badge** (`Owner` / `Manager` / `Technician`) স্পষ্টভাবে দেখাবে।
   - একাধিক Shop-এর সদস্য হলে Topbar-এ একটি **Shop Switcher Dropdown** থাকবে। Shop বদলালে পুরো স্ক্রিন রিফ্রেশ হয়ে নতুন Shop-এর ডেটা দেখাবে যাতে ভুল দোকানে এন্ট্রি না পড়ে।
2. **Deactivated Shop Lock State:**
   - `/select-shop` স্ক্রিনে Deactivated Shop-গুলো আলাদাভাবে **"Deactivated"** ট্যাগসহ অকার্যকর (Disabled) দেখাবে—সেখানে ক্লিক করে প্রবেশ করা যাবে না।
3. **Super Admin Support Access Banner:**
   - Owner-এর অনুমতিতে Super Admin যখন কোনো Shop-এ প্রবেশ করবেন, তখন স্ক্রিনের একেবারে ওপরে একটি স্থায়ী **Read-only Support Mode Banner** দেখাবে—যেখানে **বাকি সময় (Countdown Timer: সর্বোচ্চ ৬০ মিনিট)** এবং **"End Support Access"** বাটন থাকবে।

---

## ৩. Role-Based Navigation ও Dashboard UX

### ক. Role-Based Navigation
- **Shop Owner:** সব মডিউল (Dashboard, Service Jobs, Customers, Appliances, Technicians, Billing & Payments, Approvals & Requests, Service History, Settings)।
- **Manager:** Technicians তালিকা দেখা (Add/Deactivate ছাড়া), Billing & Payments, Approvals & Requests (নিজ Request ট্র্যাকিং), Customers (Archive/Reactivate-সহ), Appliances, Service Jobs, Service History ও My Profile।
- **Technician:** কেবল Dashboard (নিজ কাজের সারাংশ), Service Jobs (শুধু নিজের অ্যাসাইন করা জব), Service History (নিজের সংশ্লিষ্ট কাজ) ও My Profile। **Billing & Payments, Technicians, Approvals বা Financial Dashboard মেনুতে থাকবে না।**
- **Platform Super Admin:** কেবল প্ল্যাটফর্ম কনসোল (Shops, Subscriptions, Support Access Requests)—কোনো Shop-এর অভ্যন্তরীণ মেনুতে সাধারণ প্রবেশ থাকবে না।

### খ. Modern, Premium ও সহজ Dashboard
- **Owner Dashboard:** ৪টি মূল KPI Card (Today's Jobs, Active / On Hold Jobs, Net Collection `৳`, Total Due `৳`), **Pending Approvals Strip** (Bill Correction, Payment Correction, Refund Requests ও Support Access Requests-এর সংখ্যা ও দ্রুত লিংক), Urgent Jobs এবং Technician Status Overview।
- **Manager Dashboard:** আজকের জব, চলমান/অপেক্ষমাণ কাজ, Financial Summary (`৳`), Technician Workload এবং নিজের পাঠানো Correction/Refund Request-গুলোর অবস্থা।
- **Technician Dashboard:** জটিল গ্রাফ বা আর্থিক সংখ্যা ছাড়াই বড় ট্যাপযোগ্য কার্ডে নিজের `Assigned`, `In Progress`, `On Hold` এবং `Completed Today` জবগুলো।

---

## ৪. Customer, Appliance ও Job Management UX

1. **Duplicate Mobile Number Warning:**
   - নতুন Customer তৈরির সময় মোবাইল নম্বর টাইপ করার পর ওই Shop-এ একই নম্বর পাওয়া গেলে ইনপুটের নিচে একটি **Warning Banner** দেখাবে (যেমন: *"এই নম্বরে ইতিমধ্যেই 'মোঃ করিম' নামে Active/Archived প্রোফাইল আছে"*), পাশাপাশি **"View Existing"** ও **"Create Separate Profile Anyway"** অপশন থাকবে।
2. **Customer Archive (No Permanent Delete):**
   - Customer-এর অ্যাকশন মেনুতে কখনোই "Delete" থাকবে না; কেবল **"Archive Customer"** (Confirmation Dialog-সহ) এবং Archived ট্যাবে **"Reactivate Customer"** থাকবে। Archived Customer-এর নামে `+ New Job` বাটন নিষ্ক্রিয় থাকবে।
3. **Job Status & Predefined Reasons:**
   - Jobs পেজে ৭টি দ্রুত ফিল্টার ট্যাব থাকবে: `All`, `Pending`, `Assigned`, `In Progress`, `On Hold`, `Completed`, `Cancelled`।
   - `On Hold` বা `Cancelled` বাছাই করলে একটি পরিষ্কার **Reason Modal** খুলবে যেখানে নির্ধারিত ৫টি Predefined Reason রেডিও/ড্রপডাউন হিসেবে থাকবে এবং `Other` সিলেক্ট করলে বিস্তারিত Reason লেখা বাধ্যতামূলক হবে।
   - `Completed` ও `Cancelled` জবে কোনো Status পরিবর্তনের অপশন থাকবে না; তার বদলে **`Create Follow-up Job`** বাটন থাকবে।
4. **Multi-Technician Assignment & Primary Replacement:**
   - Job Drawer-এ Primary Technician (১ জন, ব্যাজসহ) এবং Supporting Technician (একাধিক) পরিষ্কারভাবে আলাদা থাকবে।
   - Supporting Technician লগইন করলে Job Detail-এ কেবল **Notes / Work Updates** ফর্ম সক্রিয় দেখবেন; Status Dropdown লুকানো বা Disabled থাকবে।
   - Supporting থাকা অবস্থায় Primary-কে সরাতে চাইলে একটি **Primary Replacement Modal** খুলবে—যেখানে Supporting-দের মধ্য থেকে নতুন Primary সিলেক্ট না করা পর্যন্ত Confirm বাটন সক্রিয় হবে না।

---

## ৫. Billing, Payment, Correction ও Refund UX

1. **Simple vs Detailed Bill Builder:**
   - Segmented Toggle দিয়ে `Simple Bill` (`Total Amount`) এবং `Detailed Bill` (`Service Charge` + `Parts Cost` − `Fixed Discount`) বেছে নেওয়া যাবে।
   - Detailed Bill-এ `Subtotal`, `Discount` (`৳` ফিক্সড) এবং `Final Bill` লাইভ ক্যালকুলেশন দেখাবে (`Final Bill = 0` হলে `No Charge` ব্যাজ দেখাবে)।
   - কোনো Payment হয়ে গেলে Bill ফর্ম **Locked** দেখাবে এবং Owner-এর জন্য **"Correct Bill"** ও Manager-এর জন্য **"Request Bill Correction"** দেখাবে।
2. **Payment Modal (Role-Aware):**
   - **Collected By** (কে টাকা সংগ্রহ করেছে) এবং **Payment Method** (Owner/Manager-এর জন্য ৫টি; অনুমতিপ্রাপ্ত Technician-এর জন্য কেবল `Cash`, `bKash`, `Nagad`)।
   - **Payment Date:** আজ ও পূর্বের তারিখ (Backdate) নির্বাচনযোগ্য; ভবিষ্যতের তারিখ ক্যালেন্ডারে Disabled থাকবে।
   - **Amount:** সর্বোচ্চ বকেয়া (`Due`) পাশে দেখানো হবে; Bill থাকলে `Amount > Due` ইনপুটে তৎক্ষণাৎ ইনলাইন এরর দেখাবে।
   - **Digital Method:** `bKash`, `Nagad`, `Rocket` বা `Bank Transfer` সিলেক্ট করলে Transaction ID (অথবা Reference/Note) ফিল্ড প্রদর্শিত ও বাধ্যতামূলক হবে।
3. **Payment Correction & Refund Approval Interface:**
   - Payment টেবিলে কখনো "Delete" আইকন থাকবে না। Owner দেখবেন **Void / Reverse** (Reason Dialog), আর Manager দেখবেন **Request Correction**।
   - `/approvals` পেজে Owner-এর জন্য ৩টি স্পষ্ট ট্যাব থাকবে: **Bill Corrections** (Old vs New তুলনা + Reason), **Payment Corrections** (Manager Reason + Approve → Void & Re-enter), এবং **Refund Requests** (Cancelled / No Charge / Excess-এর কারণে ফেরতযোগ্য টাকার হিসাব + Owner Approve)।

---

## ৬. Empty, Loading, Error ও Success States

- **Loading State:** পেজ ও টেবিল ব্লক না করে পরিষ্কার Skeleton Loader দেখানো (ধীরগতির নেটওয়ার্কে সহায়ক)।
- **Empty State:** ফাঁকা তালিকায় অর্থবহ আইকন, সংক্ষিপ্ত ব্যাখ্যা এবং অনুমতি অনুযায়ী প্রধান CTA বাটন (যেমন: Owner/Manager-এর জন্য *"+ Create First Job"*; Technician-এর জন্য *"No jobs assigned right now"*)।
- **Error State:** সহজ ভাষায় সমস্যার কারণ (যেমন: *"Internet connection lost"* বা *"You don't have permission to void this payment"*) ও **"Retry"** বাটন; কোনো টেকনিক্যাল স্ট্যাক ট্রেস নয়।
- **Success Feedback:** প্রতিটি স্ট্যাটাস পরিবর্তন, পেমেন্ট রেকর্ড, আর্কাইভ বা অ্যাপ্রুভালের পর সংক্ষিপ্ত Toast Notification (যেমন: *"Payment ৳1,500 recorded • Due updated to ৳500"*)।

---

## ৭. বাংলা ও ইংরেজি Content নির্দেশনা ও Mobile Responsive Layout

### ক. বাংলা-প্রথম (Bangla-First) ও ইংরেজি Content ব্যবহার
- **ডিফল্ট ভাষা বাংলা (`bn`), বিকল্প ইংরেজি (`en`):** সাধারণ দোকানের মালিক ও টেকনিশিয়ানরা যেন প্রথম দেখাতেই সহজে বুঝতে পারেন, সেজন্য ডিফল্ট ইন্টারফেস ভাষা **বাংলা (`bn`)** থাকবে এবং ব্যবহারকারী **Settings** থেকে যেকোনো সময় **English (`en`)**-এ পরিবর্তন করতে পারবেন (রিলোড করলেও পছন্দ সেভ থাকবে)।
- **স্বাভাবিক ও প্রচলিত পরিভাষা:** জটিল সাধু বাংলা বা কৃত্রিম অনুবাদ পরিহার করে দৈনন্দিন ব্যবসার পরিচিত শব্দ ব্যবহার করা হবে—যেমন: `কাস্টমার`, `সার্ভিস`, `টেকনিশিয়ান`, `পেমেন্ট`, `জব`, `বকেয়া`, `ওয়ারেন্টি`।
- কারিগরি কোড/স্ট্যাটাস ও পেমেন্ট মেথড পরিষ্কার ও চেনা রূপে উপস্থাপিত হবে (`Cash`, `bKash`, `Nagad`, `Rocket`, `Bank Transfer`, `#JOB-1042`)।
- অ্যাকশন বাটন ও অ্যালার্ট বার্তা যেন এক নজরে বোঝা যায় (যেমন *"Confirm Void Payment"* / *"পেমেন্ট বাতিল নিশ্চিত করুন"* — কেবল *"OK"* বা *"হ্যাঁ"* নয়)।
- সব ফোন নম্বর `01XXX-XXXXXX` (`tel:+8801XXXXXXXXX` ডায়ালার লিংকসহ) এবং সব টাকা `৳` ও `tabular-nums`-এ সক্রিয় লোকেল (`bn-BD` বা `en-BD`) অনুযায়ী প্রদর্শিত হবে।

### খ. Mobile Responsive Layout
- **Desktop (`>= 1024px`):** Fixed `240px` Sidebar + `64px` Topbar (Active Shop Switcher + `+ New Job`) + Data Tables + `480px` Slide-over Drawer।
- **Tablet (`768px`–`1023px`):** Collapsed Icon Sidebar / Drawer + 2-column KPI Grid।
- **Mobile (`< 768px`):** Hamburger Drawer + Horizontal Table-এর বদলে পরিষ্কার **Stacked Action Cards**। ফিল্ড টেকনিশিয়ানদের এক হাতে ব্যবহারের জন্য বাটন ও ইনপুট কমপক্ষে **`40px`–`44px`** উচ্চতার হবে এবং ফোন নম্বরে ১-ট্যাপ `tel:` কল লিংক থাকবে।
