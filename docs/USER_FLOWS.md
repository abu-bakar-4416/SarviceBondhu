# ServiceBondhu — End-to-End User Flows

> **সংস্করণ:** v2.0 (Aligned with Final MVP Business Rules)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)  
> **লক্ষ্য:** প্রতিটি ব্যবহারকারীর কাজের ধাপ, শর্ত, বিকল্প পথ এবং এরর হ্যান্ডলিং স্পষ্টভাবে সংজ্ঞায়িত করা যাতে Backend, API ও UI একই নিয়মে কাজ করে।

---

## ১. Owner Registration ও OTP Verification

- **Actor:** নতুন Shop Owner
- **Preconditions:** ব্যবহারকারীর একটি সক্রিয় বাংলাদেশি মোবাইল নম্বর আছে এবং তিনি রেজিস্ট্রেশন পেজ (`/register`)-এ আছেন।
- **Main Steps:**
  1. Owner দোকানের নাম, নিজের নাম এবং মোবাইল নম্বর দিয়ে **"Send OTP"** বাটনে ক্লিক করেন।
  2. সিস্টেম ওই মোবাইল নম্বরে একটি সময়-সীমাবদ্ধ OTP পাঠায়।
  3. Owner প্রাপ্ত OTP ইনপুট দিয়ে Verify করেন।
  4. OTP যাচাই সফল হলে Owner কমপক্ষে ৮ অক্ষরের Password সেট করে **"Create Shop Account"**-এ ক্লিক করেন।
  5. সিস্টেম Secure Hash হিসেবে Password সংরক্ষণ করে, Shop (Organization) তৈরি করে, Owner-কে সক্রিয় (`owner` role) করে এবং ড্যাশবোর্ডে প্রবেশ করায়।
- **Alternative Flow:**
  - ব্যবহারকারীর ওই মোবাইল নম্বরে আগে থেকেই অন্য কোনো Shop-এর অ্যাকাউন্ট থাকলে, OTP Verify করার পর নতুন পাসওয়ার্ডের বদলে বিদ্যমান অ্যাকাউন্ট যাচাই করে নতুন Shop-টির সাথে Owner হিসেবে যুক্ত করা হয়।
- **Error Cases:**
  - ভুল বা মেয়াদোত্তীর্ণ OTP দিলে ইনলাইন এরর দেখাবে এবং Resend OTP-এর সুযোগ দেবে (Rate Limit-সহ)।
  - Password ৮ অক্ষরের কম হলে বা দুর্বল ফরম্যাট হলে ফর্ম সাবমিট ব্লক হবে।
  - SMS Gateway ব্যর্থ হলে স্পষ্ট Retry বার্তা দেখাবে এবং অসম্পূর্ণ Shop তৈরি হবে না।

---

## ২. Login ও Multi-Shop Selection

- **Actor:** Shop Owner, Manager, Technician অথবা Platform Super Admin
- **Preconditions:** ব্যবহারকারীর সক্রিয় অ্যাকাউন্ট ও Password রয়েছে।
- **Main Steps:**
  1. ব্যবহারকারী `/login` পেজে মোবাইল নম্বর ও Password দিয়ে **"Sign In"** করেন।
  2. সিস্টেম Secure Hash যাচাই করে ব্যবহারকারীর কেন্দ্রীয় অ্যাকাউন্ট ও যুক্ত থাকা সব Shop Membership খুঁজে বের করে।
  3. একাধিক Shop-এ যুক্ত থাকলে ব্যবহারকারীকে Shop Selection স্ক্রিনে (`/select-shop`) পাঠানো হয় (প্রতিটি Shop-এর পাশে তাঁর Role দেখায়)।
  4. ব্যবহারকারী একটি **Active Shop** নির্বাচন করেন।
  5. সিস্টেম নির্বাচিত Shop-এর Role ও Permission লোড করে নির্দিষ্ট Dashboard-এ নিয়ে যায় (`Owner/Manager` → Business Dashboard, `Technician` → Assigned Jobs View)।
- **Alternative Flow:**
  - ব্যবহারকারী কেবল ১টি Active Shop-এর সদস্য হলে Shop Selection ধাপ এড়িয়ে সরাসরি সেই Shop-এর ওয়ার্কস্পেসে প্রবেশ করেন।
  - ব্যবহারকারী Password ভুলে গেলে **"Forgot Password?"** থেকে Mobile OTP Verify করে নতুন (>=৮ অক্ষরের) Password সেট করতে পারেন।
- **Error Cases:**
  - ভুল মোবাইল নম্বর বা Password দিলে নিরাপত্তা-সম্মত এরর ("Invalid credentials") দেখাবে।
  - ব্যবহারকারীর সব Shop Deactivated বা তাঁর Staff অ্যাকাউন্ট Suspended থাকলে প্রবেশ ব্লক হবে ও কারণ জানাবে।
  - Deactivated Shop-এ ক্লিক করার সুযোগ থাকবে না (Disabled/Locked অবস্থায় দেখাবে)।

---

## ৩. Shop Creation (Super Admin কর্তৃক)

- **Actor:** Platform Super Admin
- **Preconditions:** Super Admin প্ল্যাটফর্ম কনসোলে (`/super-admin`) লগইন করা আছেন।
- **Main Steps:**
  1. Super Admin **"Create New Shop"** ফর্মে দোকানের নাম, ঠিকানা, Subscription প্ল্যান, এবং Owner-এর নাম ও মোবাইল নম্বর ইনপুট দেন।
  2. সিস্টেম নতুন Shop (`Active`) তৈরি করে এবং Owner-এর মোবাইল নম্বরে OTP Invitation পাঠায়।
  3. Owner OTP Verify করে >= ৮ অক্ষরের Password সেট করলে অ্যাকাউন্ট সক্রিয় হয় এবং তিনি Shop-এ প্রবেশ করেন।
- **Alternative Flow:**
  - Owner যদি ইতিমধ্যেই প্ল্যাটফর্মের নিবন্ধিত ব্যবহারকারী হন, তবে নতুন Shop তৈরি হওয়ার সাথে সাথেই তাঁর Multi-Shop তালিকায় নতুন Shop-টি `Owner` রোলে যুক্ত হয়।
- **Error Cases:**
  - আবশ্যিক তথ্য (দোকানের নাম, Owner মোবাইল নম্বর) অসম্পূর্ণ থাকলে তৈরি ব্লক হবে।
  - ভ্যালিড বাংলাদেশি মোবাইল নম্বর না হলে ফর্ম ভ্যালিডেশন এরর দেখাবে।

---

## ৪. Staff Invitation ও Activation

- **Actor:** Shop Owner (আমন্ত্রণকারী), Manager / Technician (আমন্ত্রিত Staff)
- **Preconditions:** Owner সক্রিয় Shop-এ লগইন করা আছেন।
- **Main Steps:**
  1. Owner **Technicians / Team** সেকশন থেকে **"Add Staff"**-এ গিয়ে Staff-এর নাম, মোবাইল নম্বর এবং Role (`Manager` বা `Technician`) নির্বাচন করে আমন্ত্রণ পাঠান।
  2. সিস্টেম Staff-এর মোবাইল নম্বরে **OTP Invitation** পাঠায়।
  3. Staff ইনভাইটেশন লিংক/পেজে (`/accept-invite`) গিয়ে OTP Verify করেন এবং নিজের >= ৮ অক্ষরের Password সেট করেন।
  4. Staff অ্যাকাউন্ট `Active` হয় এবং তিনি সংশ্লিষ্ট Shop-এ নিজের Role ও Permission অনুযায়ী প্রবেশ করতে পারেন।
- **Alternative Flow:**
  - Staff আগে থেকেই অন্য Shop-এ কাজ করলে OTP Verify-এর পর তাঁর বিদ্যমান কেন্দ্রীয় অ্যাকাউন্টে এই Shop-এর নতুন Role ও Permission যুক্ত হয়।
  - Owner পরবর্তীতে যেকোনো Staff-কে **Suspend / Deactivate** করলে তাঁর লগইন বন্ধ হয় (অতীত Job/Payment History অক্ষত থাকে) এবং চাইলে পুনরায় **Reactivate** করতে পারেন।
- **Error Cases:**
  - একই Shop-এ একই মোবাইল নম্বর ইতিমধ্যেই Active Staff হিসেবে থাকলে ডুপ্লিকেট ইনভাইটেশন ব্লক হবে।
  - Manager যদি Staff তৈরি বা Deactivate করার চেষ্টা করেন, সিস্টেম Permission Denied দেখাবে।
  - OTP মেয়াদোত্তীর্ণ হলে Staff-কে Owner-এর কাছ থেকে Resend Invitation নিতে হবে।

---

## ৫. Customer Creation ও Archive

- **Actor:** Shop Owner অথবা Manager
- **Preconditions:** ব্যবহারকারী Active Shop-এ লগইন করা আছেন।
- **Main Steps (Creation):**
  1. ব্যবহারকারী **Customers** পেজ বা Job তৈরির সময় **"+ Quick Add Customer"**-এ গিয়ে নাম, মোবাইল নম্বর, ঠিকানা ও এলাকা লেখেন।
  2. সিস্টেম ওই Shop-এ একই মোবাইল নম্বর আগে আছে কি না যাচাই করে।
  3. নম্বরটি নতুন হলে সরাসরি নতুন Customer Profile তৈরি হয়।
- **Main Steps (Archive & Reactivate):**
  1. ব্যবহারকারী Customer তালিকা বা Profile থেকে **"Archive Customer"**-এ ক্লিক করে Confirmation দেন।
  2. Customer `Archived` হয়; তাঁর পুরোনো Job, Bill, Payment ও Refund History অক্ষত থাকে।
  3. প্রয়োজনে **"Archived"** ট্যাব থেকে Owner বা Manager **"Reactivate Customer"**-এ ক্লিক করে Customer-কে পুনরায় Active করতে পারেন।
- **Alternative Flow (Duplicate Mobile Number):**
  - একই Shop-এ ওই মোবাইল নম্বরে এক বা একাধিক Customer (Active বা Archived) আগে থেকেই থাকলে সিস্টেম একটি স্পষ্ট **Warning** দেখায় (যেমন: *"এই মোবাইল নম্বরে ইতিমধ্যেই 'রহিম সাহেব' নামে একটি প্রোফাইল আছে"* )।
  - ব্যবহারকারী Warning দেখে চাইলে বিদ্যমান প্রোফাইল ব্যবহার করতে পারেন, অথবা একই পরিবারের/অফিসের আলাদা ব্যক্তি হলে Warning সত্ত্বেও **নতুন আলাদা Customer Profile** সেভ করতে পারেন।
- **Error Cases:**
  - স্থায়ীভাবে Customer Delete করার কোনো অপশন থাকবে না।
  - Archived Customer-কে সিলেক্ট করে নতুন Service Job তৈরি করতে চাইলে সিস্টেম ব্লক করবে ও আগে Reactivate করতে বলবে।
  - Technician Customer তৈরি, এডিট বা Archive করার চেষ্টা করলে অনুমোদন মিলবে না।

---

## ৬. Appliance Registration

- **Actor:** Shop Owner অথবা Manager
- **Preconditions:** Target Customer `Active` অবস্থায় আছেন।
- **Main Steps:**
  1. ব্যবহারকারী Customer Details (`/customers/:id`), Appliances (`/appliances`) অথবা Create Job-এর **"+ Quick Add Appliance"** থেকে ফর্ম খোলেন।
  2. Customer নির্বাচন করে Appliance-এর ধরন (`AC`, `Refrigerator`, `RO Purifier`, `IPS`, `Other`), ব্র্যান্ড, মডেল, সিরিয়াল নম্বর ও ওয়ারেন্টি/ইনস্টলেশন তারিখ ইনপুট দেন।
  3. সেভ করলে Appliance-টি Customer-এর প্রোফাইলে যুক্ত হয় এবং Service History-র জন্য প্রস্তুত হয়।
- **Alternative Flow:**
  - নতুন জব তৈরির সময় তালিকায় কাঙ্ক্ষিত যন্ত্র না থাকলে পেজ না ছেড়েই Quick Add Modal দিয়ে Appliance যোগ করে সরাসরি জবে সিলেক্ট করা যায়।
- **Error Cases:**
  - Archived Customer-এর অধীনে নতুন Appliance যোগ বা জব চালু করা হলে সতর্কবার্তা দেখাবে।
  - Appliance Type ও Customer নির্বাচন না করলে ফর্ম সেভ হবে না।

---

## ৭. Service Job Creation

- **Actor:** Shop Owner অথবা Manager
- **Preconditions:** Customer `Active` এবং প্রয়োজনীয় Appliance নিবন্ধিত আছে (বা ইনলাইনে Quick Add করা হবে)।
- **Main Steps:**
  1. ব্যবহারকারী Top Bar-এর **`+ New Job`** বা `/jobs/new` পেজে যান।
  2. Active Customer ও তাঁর Appliance নির্বাচন করেন।
  3. Service Type (যেমন Installation, Repair, Servicing), সমস্যার বিবরণ, Priority এবং ভিজিটের সময়সূচি দেন।
  4. ঐচ্ছিকভাবে Primary Technician (ও প্রয়োজনে Supporting Technician) নির্বাচন করেন।
  5. **"Create Service Job"**-এ ক্লিক করলে জব তৈরি হয়।
- **Alternative Flow:**
  - জব তৈরির সময় কোনো Technician Assign না করলে জবের Status হয় `Pending`।
  - Primary Technician Assign করলে জবের Status সরাসরি `Assigned` হয়।
  - পূর্বে `Completed` বা `Cancelled` হওয়া কোনো জব বা Appliance থেকে **"Create Follow-up Job"**-এ ক্লিক করলে পূর্বের তথ্য প্রি-ফিল হয়ে নতুন জব তৈরি হয়।
- **Error Cases:**
  - Archived Customer নির্বাচন করার চেষ্টা করলে সিস্টেম জব তৈরি আটকে দেবে।
  - Primary Technician নির্বাচন না করে কেবল Supporting Technician দিয়ে জব তৈরি করতে চাইলে Validation Error দেখাবে।

---

## ৮. Technician Assignment ও Reassignment

- **Actor:** Shop Owner অথবা Manager
- **Preconditions:** Job-টি `Completed` বা `Cancelled` নয় এবং নির্বাচিত Technician-রা ওই Shop-এ `Active` আছেন।
- **Main Steps (Assignment):**
  1. ব্যবহারকারী Job Drawer থেকে **"Assign Technicians"** খোলেন।
  2. **১ জন Primary Technician** এবং প্রয়োজন হলে এক বা একাধিক **Supporting Technician** নির্বাচন করে সেভ করেন।
  3. `Pending` জব হলে Status স্বয়ংক্রিয়ভাবে `Assigned` হয় এবং Assignment History রেকর্ড হয়।
- **Main Steps (Primary Replacement / Reassignment):**
  1. ব্যবহারকারী কোনো Job থেকে বর্তমান Primary Technician-কে সরাতে বা বদলাতে চান।
  2. Job-এ যদি ১ বা একাধিক **Supporting Technician** থাকেন, তবে সিস্টেম বাধ্যতামূলকভাবে Supporting-দের মধ্য থেকে **নতুন Primary Technician** নির্বাচন করতে বলে।
  3. নতুন Primary নির্বাচন সম্পন্ন হলেই কেবল পুরোনো Primary-কে সরানো (বা Supporting-এ নামানো) যায়।
  4. সব পরিবর্তন Technician Assignment History-তে সেভ হয়।
- **Alternative Flow:**
  - কোনো Job-এ Supporting Technician না থাকলে (একমাত্র Primary থাকলে), তাঁকে Unassign করলে Job-টির Status `Pending`-এ ফিরে যায়।
  - কোনো Technician **Deactivate** হলে তাঁর অসমাপ্ত জবগুলোতে Owner/Manager এই প্রবাহের মাধ্যমে অন্য Active Technician Assign করেন।
- **Error Cases:**
  - Supporting Technician থাকা অবস্থায় নতুন Primary নির্বাচন না করে পুরোনো Primary-কে Remove করতে চাইলে সিস্টেম ব্লক করবে ("Primary Technician সরানোর আগে Supporting-দের মধ্য থেকে নতুন Primary নির্বাচন করুন")।
  - Deactivated/Suspended Technician-কে নতুন জবে Assign করা যাবে না।

---

## ৯. Job Status Changes

- **Actor:** Shop Owner, Manager অথবা সংশ্লিষ্ট জবের **Primary Technician**
- **Preconditions:** জবটি Terminal State (`Completed` বা `Cancelled`)-এ নেই।
- **Main Steps:**
  1. Actor Job Detail / Drawer থেকে Status পরিবর্তন করেন: `Pending` → `Assigned` → `In Progress` → `Completed`।
  2. কাজের সময় Primary ও Supporting উভয় Technician Notes ও Work Updates যোগ করেন।
  3. সিস্টেম প্রতিটি Status পরিবর্তনের Actor, Timestamp ও Note সহ Status History সংরক্ষণ করে।
- **Alternative Flow (`On Hold`, `Cancelled`, `Resume` ও `Workflow Exception`):**
  - **On Hold:** কাজ স্থগিত করতে হলে Predefined Reason (`Waiting for Parts`, `Waiting for Customer Decision`, `Technician Issue`, `Waiting for Additional Work Approval`, `Other`) নির্বাচন করতে হয়। `Other` হলে বিস্তারিত Note বাধ্যতামূলক। **Resume** করলে জবটি তার **আগের Status**-এ ফিরে আসে।
  - **Cancelled:** কেবল Owner বা Manager Predefined Reason (`Customer Cancelled`, `Customer Unreachable`, `Job Created by Mistake`, `Parts Unavailable`, `Other`) ও `Other` ক্ষেত্রে বাধ্যতামূলক Note দিয়ে জব `Cancelled` করেন। (আগে Advance নেওয়া থাকলে Refund প্রবাহ শুরু হয়।)
  - **Workflow Exception:** Owner বা Manager বিশেষ প্রয়োজনে ধাপ এড়িয়ে (যেমন `Pending → In Progress`) Status বদলাতে চাইলে Reason লিখে পরিবর্তন করতে পারেন।
- **Error Cases:**
  - **Supporting Technician** Status পরিবর্তন করতে চাইলে বাটন ডিজেবল থাকবে এবং API স্তরে Permission Denied হবে।
  - Primary Technician জব `Cancelled` করার চেষ্টা করলে অনুমোদন মিলবে না।
  - `Completed` বা `Cancelled` জব Reopen করার চেষ্টা করলে সিস্টেম ব্লক করে **"Create Follow-up Job"** ব্যবহার করতে বলবে।
  - `On Hold` বা `Cancelled`-এ Reason না দিলে (বা `Other`-এ বিস্তারিত Note ফাঁকা রাখলে) সাবমিট হবে না।

---

## ১০. Simple ও Detailed Bill Creation

- **Actor:** Shop Owner অথবা Manager
- **Preconditions:** জব বিদ্যমান এবং জবে এখনো কোনো Valid Payment রেকর্ড হয়নি (অথবা প্রথমবার Bill তৈরি হচ্ছে)।
- **Main Steps:**
  1. ব্যবহারকারী Job Drawer বা `/billing` পেজ থেকে **"Create / Edit Bill"** খোলেন।
  2. **Simple Bill** অথবা **Detailed Bill** নির্বাচন করেন:
     - **Simple Bill:** সরাসরি `Total Amount` ইনপুট দেন।
     - **Detailed Bill:** `Service Charge`, `Parts Cost` এবং `Fixed Discount` ইনপুট দেন; সিস্টেম স্বয়ংক্রিয়ভাবে `Final Bill = (Service Charge + Parts Cost) - Discount` হিসাব করে।
  3. **"Save Bill"**-এ ক্লিক করলে `Final Bill`, `Due` এবং `Payment Status` (`Unpaid`, `Partial`, `Paid`, বা `0` হলে `No Charge`) আপডেট হয়।
- **Alternative Flow:**
  - Payment (`Total Paid = 0`) না হওয়া পর্যন্ত ব্যবহারকারী Simple থেকে Detailed বা Detailed থেকে Simple-এ বিল পরিবর্তন করতে পারেন।
  - Warranty বা বিনামূল্যের সার্ভিসে `Final Bill = 0` সেভ করলে Status স্বয়ংক্রিয়ভাবে `No Charge` হয়। (আগে Advance নেওয়া থাকলে Section 14-এর Refund প্রবাহ চালু হয়।)
- **Error Cases:**
  - Technician বিল তৈরি বা এডিট করার চেষ্টা করলে Permission Denied হবে।
  - Discount Negative হলে, Percentage দেওয়ার চেষ্টা হলে, বা `Discount > (Service Charge + Parts Cost)` হলে Validation Error দেখাবে।
  - ইতিমধ্যেই Payment হয়ে গেলে সরাসরি Bill এডিট বা Bill Type পরিবর্তন ব্লক হবে (Bill Correction Workflow ব্যবহার করতে হবে)।

---

## ১১. Advance ও Partial Payment

- **Actor:** Shop Owner, Manager অথবা অনুমতিপ্রাপ্ত Technician (নিজের জবে)
- **Preconditions:** Job `Cancelled` নয়। (Job `Completed` হওয়ার আগেও Advance/Partial Payment নেওয়া যাবে।)
- **Main Steps:**
  1. ব্যবহারকারী Job বা `/billing` থেকে **"Record Payment"** খোলেন।
  2. `Collected By` (কে টাকা সংগ্রহ করেছে), `Amount`, `Payment Method` (রোল অনুযায়ী অনুমোদিত মাধ্যম), `Payment Date` (আজকের বা Backdated তারিখ) এবং Digital মেথডে Transaction ID (অথবা Reference/Note) ইনপুট দেন।
  3. সিস্টেম `Recorded By` (লগইনকৃত ব্যবহারকারী) ও `Entry Date/Time` (সার্ভার টাইম) স্বয়ংক্রিয়ভাবে সেভ করে।
  4. `Total Paid`, `Net Paid`, `Due` এবং `Payment Status` (`Partial` বা `Paid`) আপডেট হয়।
- **Alternative Flow:**
  - **Bill তৈরির আগে Advance:** Bill তৈরি হওয়ার আগেই Advance Payment রেকর্ড করা যাবে। পরে যখন Bill তৈরি হবে, তখন `Final Bill`-এর সাথে নেওয়া Advance স্বয়ংক্রিয়ভাবে সমন্বয় হবে (এবং `Final Bill < Net Paid` হলে অতিরিক্ত অংশ Refund-এ যাবে)।
  - **Backdated Payment:** পুরোনো তারিখের পেমেন্ট এন্ট্রি করা হলে প্রকৃত `Payment Date` ও সিস্টেমের `Entry Date/Time` উভয়ই আলাদাভাবে সংরক্ষিত থাকে।
- **Error Cases:**
  - Bill তৈরি থাকা অবস্থায় `Payment Amount > Due` (Overpayment) দিলে সিস্টেম ব্লক করবে।
  - Future Date দিলে Payment সেভ হবে না।
  - Digital মেথডে Transaction ID এবং Reference/Note দুটোই ফাঁকা রাখলে Validation Error দেখাবে।

---

## ১২. Payment Correction Request (Manager → Owner Void/Reverse)

- **Actor:** Manager (অনুরোধকারী), Shop Owner (অনুমোদনকারী ও সংশোধনকারী)
- **Preconditions:** ভুলবশত কোনো Valid Payment রেকর্ড করা হয়েছে।
- **Main Steps:**
  1. Manager ভুল পেমেন্টটি সরাসরি Delete বা Void করতে পারেন না; তাই তিনি **"Request Payment Correction"**-এ ক্লিক করে ভুলের বিবরণ ও সংশোধনের কারণ লিখে সাবমিট করেন।
  2. Owner-এর Dashboard ও `/approvals` পেজে Pending Request প্রদর্শিত হয়।
  3. Owner Request পর্যালোচনা করে **"Approve"** বা **"Reject"** করেন।
  4. **Approve** করলে Owner পুরোনো ভুল Payment-টি **Void / Reverse** করেন (বাধ্যতামূলক Reason সহ)।
  5. Void হওয়া পেমেন্ট মুছে না গিয়ে `Voided` হিসেবে Audit History-তে থাকে এবং `Total Paid` থেকে বাদ যায়; এরপর Owner সঠিক Payment রেকর্ড করেন।
- **Alternative Flow:**
  - Owner নিজেই কোনো Request ছাড়া সরাসরি ভুল Payment **Void / Reverse** (Reason-সহ) করে নতুন সঠিক Payment এন্ট্রি দিতে পারেন।
  - Owner Request **Reject** করলে কারণ উল্লেখ করেন, পেমেন্ট অপরিবর্তিত থাকে এবং Audit History আপডেট হয়।
- **Error Cases:**
  - Manager বা Technician সরাসরি Payment Delete বা Void করার চেষ্টা করলে সিস্টেম ব্লক করবে।
  - Void/Reverse-এর Reason না লিখলে কার্যক্রম সম্পন্ন হবে না।

---

## ১৩. Bill Correction Approval

- **Actor:** Manager (অনুরোধকারী), Shop Owner (অনুমোদনকারী / সরাসরি সংশোধনকারী)
- **Preconditions:** জবে ইতিমধ্যেই কমপক্ষে একটি Valid Payment রেকর্ড হয়ে গেছে (`Total Paid > 0`)।
- **Main Steps:**
  1. Manager বিল পরিবর্তনের জন্য **"Request Bill Correction"** ফর্মে প্রস্তাবিত নতুন বিলের মান এবং বাধ্যতামূলক **Correction Reason** লিখে সাবমিট করেন।
  2. Owner `/approvals` বা Job/Billing সেকশন থেকে Request-টি দেখেন এবং **Approve** বা **Reject** করেন।
  3. Approve হলে সিস্টেম **Old Bill** এবং **New Bill** উভয়ের Snapshot ও Correction History সংরক্ষণ করে।
  4. জবের `Due` (`max(0, New Final Bill - Net Paid)`) এবং `Payment Status` স্বয়ংক্রিয়ভাবে পুনরায় হিসাব হয়।
- **Alternative Flow:**
  - **Owner-এর সরাসরি সংশোধন:** Owner কোনো Request ছাড়াই Reason দিয়ে সরাসরি Bill Correction করতে পারেন।
  - **নতুন বিল নেওয়া পেমেন্টের চেয়ে কম হলে:** `New Final Bill < Net Paid` হলে অতিরিক্ত টাকা (`Net Paid - New Final Bill`) **`Refundable Amount`** হিসেবে চিহ্নিত হয় এবং Refund Approval Flow (Flow 14)-এ যায়।
- **Error Cases:**
  - Correction Reason ছাড়া Request বা Bill Edit সাবমিট হবে না।
  - Discount বা চার্জের মান Negative বা `Discount > Subtotal` হলে ব্লক হবে।

---

## ১৪. Refund Approval

- **Actor:** Manager / Shop Owner (তৈরি/অনুরোধ), Shop Owner (চূড়ান্ত Approval ও প্রসেস)
- **Preconditions:** জব `Cancelled` হয়েছে, অথবা `No Charge` (`Final Bill = 0`) হয়েছে, অথবা Bill Correction-এর পর `Net Paid > Final Bill` হয়েছে—অর্থাৎ `Refundable Amount > 0`।
- **Main Steps:**
  1. সিস্টেম জবে ফেরতযোগ্য টাকা (`Refundable Amount`) প্রদর্শন করে।
  2. Manager বা Owner **"Initiate Refund"**-এ Refund Amount (`<= Refundable Amount`), Refund Date, Refund Method এবং Refund Reason ইনপুট দেন।
  3. চূড়ান্ত **Owner Approval** সম্পন্ন হলে Refund রেকর্ড সেভ হয়।
  4. `Total Refunded` বৃদ্ধি পায়, `Net Paid` কমে যায় এবং Refund History অপরিবর্তনীয়ভাবে সংরক্ষিত থাকে।
- **Alternative Flow:**
  - Owner নিজে সরাসরি এক ধাপেই Approve ও Refund রেকর্ড সম্পন্ন করতে পারেন।
- **Error Cases:**
  - Owner Approval ছাড়া Refund সম্পন্ন করা যাবে না (Manager একাই চূড়ান্ত অনুমোদন দিতে পারবেন না)।
  - `Refund Amount > Refundable Amount`, Future Refund Date, বা Reason ছাড়া Refund সাবমিট হবে না।
  - Refund History মুছে ফেলার কোনো সুযোগ থাকবে না।

---

## ১৫. Technician Payment Collection

- **Actor:** Technician (Primary বা Supporting)
- **Preconditions:**
  - Technician সংশ্লিষ্ট Shop-এ `Active` এবং ওই জবে Assigned আছেন।
  - Shop Owner ওই নির্দিষ্ট Technician-এর জন্য **Payment Collection Permission** চালু (Enabled) রেখেছেন।
- **Main Steps:**
  1. Technician তাঁর মোবাইল/ব্রাউজারে নিজের Assigned Job খুলে **"Record Payment"** বাটনে ট্যাপ করেন।
  2. পেমেন্টের পরিমাণ (`<= Due`), মাধ্যম (**কেবল `Cash`, `bKash` বা `Nagad`**), তারিখ (`<= আজ`) এবং Digital মেথডে Transaction ID / Reference দেন।
  3. সেভ করলে `Collected By` ও `Recorded By` উভয়েই ওই Technician হিসেবে এবং সার্ভার `Entry Date/Time` রেকর্ড হয়।
  4. জবের `Total Paid` ও `Due` তাৎক্ষণিক আপডেট হয়।
- **Alternative Flow:**
  - কোনো Technician-এর Permission বন্ধ থাকলে তিনি কাস্টমারের কাছ থেকে টাকা এনে Manager/Owner-কে দেবেন; Manager/Owner পেমেন্ট এন্ট্রি দেওয়ার সময় `Collected By` হিসেবে ওই Technician-কে নির্বাচন করবেন।
- **Error Cases:**
  - Permission বন্ধ থাকলে Technician-এর স্ক্রিনে "Record Payment" বাটন থাকবে না এবং API-তে চেষ্টা করলে `403 Forbidden` হবে।
  - Technician `Rocket` বা `Bank Transfer` নির্বাচন করার চেষ্টা করলে অনুমোদিত হবে না।
  - অন্য Technician-এর জবের (যেখানে তিনি অ্যাসাইন নন) পেমেন্ট রেকর্ড করতে চাইলে সিস্টেম ব্লক করবে।

---

## ১৬. Shop Deactivation

- **Actor:** Platform Super Admin (কার্যকরকারী), Shop Owner / Manager / Technician (প্রভাবিত ব্যবহারকারী)
- **Preconditions:** Shop-টি বর্তমানে `Active` অবস্থায় আছে এবং Super Admin প্ল্যাটফর্ম কনসোলে আছেন।
- **Main Steps:**
  1. Super Admin Subscription মেয়াদ উত্তীর্ণ বা প্রশাসনিক কারণে নির্দিষ্ট Shop-কে **"Deactivate Shop"** করেন (Reason-সহ Audit Log সেভ হয়)।
  2. ওই Shop-এর সব ব্যবহারকারীর চলমান সেশন বন্ধ হয় এবং নতুন করে ওই Shop-এ প্রবেশ ব্লক হয়।
  3. ওই Shop-এর সব Customer, Appliance, Job, Bill, Payment, Refund ও Audit ডেটা অক্ষত অবস্থায় সংরক্ষিত থাকে।
  4. পরবর্তীতে Super Admin **"Activate Shop"** করলে Shop-টি আগের সব তথ্য ও মেম্বারসহ পুনরায় সচল হয়।
- **Alternative Flow:**
  - Deactivated Shop-এর কোনো Member যদি একাধিক Shop-এ যুক্ত থাকেন, তবে তিনি Login-এর পর অন্য **Active Shop**-গুলোতে কোনো বাধা ছাড়াই প্রবেশ ও কাজ করতে পারবেন।
- **Error Cases:**
  - Deactivated Shop-এর Direct URL বা API Endpoint-এ প্রবেশের চেষ্টা করলে সিস্টেম `Shop Deactivated / Access Suspended` বার্তা দেখিয়ে অ্যাক্সেস আটকে দেবে।

---

## ১৭. Super Admin Support Access

- **Actor:** Platform Super Admin (অনুরোধকারী), Shop Owner (অনুমোদনকারী)
- **Preconditions:** Super Admin-কে একটি Shop-এর টেকনিক্যাল সমস্যা সমাধানের জন্য ভেতরের তথ্য দেখা প্রয়োজন।
- **Main Steps:**
  1. Super Admin কনসোল থেকে সংশ্লিষ্ট Shop-এর জন্য **"Request Support Access"** পাঠান এবং **Reason** উল্লেখ করেন।
  2. Shop Owner-এর Settings / Dashboard-এ Support Access অনুরোধ আসে।
  3. Owner স্পষ্টভাবে **"Approve Support Access (1 Hour)"** অনুমোদন করেন।
  4. সিস্টেম সর্বোচ্চ **১ ঘণ্টা (60 Minutes)**-এর জন্য **Read-only Support Session** চালু করে এবং Countdown Timer শুরু হয়।
  5. Super Admin ওই ১ ঘণ্টার মধ্যে Shop-এর তথ্য দেখে সমস্যা নির্ণয় করেন; তাঁর দেখা/কার্যক্রম এবং Start/End Time Audit Log-এ রেকর্ড হয়।
  6. কাজ শেষ হলে Super Admin **"End Support Access"** ক্লিক করে সেশন বন্ধ করেন, অথবা ১ ঘণ্টা পূর্ণ হলে সেশন **স্বয়ংক্রিয়ভাবে বন্ধ (Auto-Expire)** হয়ে যায়।
- **Alternative Flow:**
  - ১ ঘণ্টার পরও আরও সহায়তা লাগলে Owner Settings থেকে পুনরায় নতুন অনুমতি দিয়ে সময় (নতুন ১ ঘণ্টার সেশন) বাড়াতে পারবেন।
  - Owner চাইলে চলমান সেশনটি যেকোনো সময় নিজেই Revoke/বন্ধ করে দিতে পারবেন।
- **Error Cases:**
  - Owner-এর অনুমোদন ছাড়া Super Admin Shop-এর Customer, Job, Bill বা Payment ডেটা দেখার চেষ্টা করলে সিস্টেম কঠোরভাবে ব্লক করবে।
  - ১ ঘণ্টা পার হওয়ার পর পুরোনো Support Session Token ব্যবহার করলে সিস্টেম অ্যাক্সেস প্রত্যাখ্যান করবে।
  - Support Access-এ থাকাকালীন Super Admin কোনো ডেটা Edit, Delete, Void বা Create করার চেষ্টা করলে Read-only গার্ড তা ব্লক করবে।
