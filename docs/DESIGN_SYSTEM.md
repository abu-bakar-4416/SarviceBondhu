# ServiceBondhu — Design System Specification

> **সংস্করণ:** v2.0 (Aligned with Final MVP Business Rules)  
> **Business Rules Source of Truth:** [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)  
> **ভিত্তি:** Stripe-এর মতো পরিচ্ছন্ন ড্যাশবোর্ড কাঠামো এবং Linear-এর মতো সূক্ষ্ম বর্ডার, পরিষ্কার টাইপোগ্রাফি ও শান্ত রঙের ব্যবহার।  
> **স্টাইল সিস্টেম:** Tailwind CSS টোকেন ও ইউটিলিটির সাথে সরাসরি সামঞ্জস্যপূর্ণ।

---

## ১. Color Palette

### Primary Colors (Professional Navy & Blue)
| Token | Hex | ব্যবহার |
|---|---|---|
| `primary-950` (Brand Navy) | `#0F172A` | হেডিং, ডার্ক টেক্সট, ব্র্যান্ড অ্যাকসেন্ট |
| `primary-800` (Deep Navy) | `#1E3A8A` | অ্যাক্টিভ ব্র্যান্ড এলিমেন্ট, লোগো মার্ক |
| `primary-600` (Primary Action) | `#2563EB` | প্রাইমারি বাটন, অ্যাক্টিভ লিংক, ফোকাস রিং |
| `primary-700` (Primary Hover) | `#1D4ED8` | প্রাইমারি বাটন হোভার স্টেট |
| `primary-50` (Primary Soft Tint) | `#EFF6FF` | অ্যাক্টিভ সাইডবার আইটেম ব্যাকগ্রাউন্ড, সিলেক্টেড স্টেট |

### Semantic Colors (Status, Alerts & Roles)
| Semantic Role | Text / Icon Hex | Border Hex | Soft Background Hex | ব্যবহার |
|---|---|---|---|---|
| **Success** | `#047857` | `#A7F3D0` | `#ECFDF5` | `Completed`, `Paid`, `Active`, `Approved` |
| **Warning** | `#B45309` | `#FDE68A` | `#FFFBEB` | `Pending`, `Partial`, `Pending Approval`, Duplicate Phone Warning |
| **Hold / Attention** | `#C2410C` | `#FED7AA` | `#FFF7ED` | `On Hold`, `Refund Pending` |
| **Info / Active** | `#0369A1` | `#BAE6FD` | `#F0F9FF` | `Assigned`, `In Progress` (`#1D4ED8`/`#EEF2FF`), Support Access Banner |
| **Danger / Due** | `#B91C1C` | `#FECACA` | `#FEF2F2` | `Cancelled`, `Unpaid / Due`, `Rejected`, `Deactivated`, Error |
| **Neutral / Muted** | `#475569` | `#CBD5E1` | `#F1F5F9` | `No Charge`, `Archived`, `Voided`, `Supporting` |

### Neutral Surfaces & Text
| Token | Hex | ব্যবহার |
|---|---|---|
| `bg-canvas` | `#F8FAFC` | অ্যাপ্লিকেশনের মূল ব্যাকগ্রাউন্ড |
| `bg-surface` | `#FFFFFF` | কার্ড, টেবিল, মোডাল, সাইডবার, টপ নেভ |
| `bg-subtle` | `#F1F5F9` | টেবিল হেডার, সেকেন্ডারি বাটন হোভার, ইনপুট ডিজেবলড |
| `border-default` | `#E2E8F0` | কার্ড বর্ডার, টেবিল ডিভাইডার, ইনপুট বর্ডার |
| `border-strong` | `#CBD5E1` | হোভার বর্ডার, সেকেন্ডারি বাটন বর্ডার |
| `text-primary` | `#0F172A` | প্রধান শিরোনাম ও মূল কনটেন্ট |
| `text-secondary` | `#475569` | সাবটাইটেল, টেবিল ডেটা, বর্ণনা |
| `text-muted` | `#64748B` | প্লেসহোল্ডার, মেটাডেটা, তারিখ ও সাহায্যকারী টেক্সট |

---

## ২. Typography & Font Sizes

### Font Stack
- **Unified Sans Stack:** `'Inter', 'Noto Sans Bengali', 'Hind Siliguri', system-ui, -apple-system, sans-serif` (`Inter` Latin/সংখ্যায় ও `Noto Sans Bengali` বাংলা স্ক্রিপ্টে ব্যবহৃত হয়, যাতে একসঙ্গে বাংলা-ইংরেজি মিশ্র লেখাতেও সামঞ্জস্য থাকে)।
- **Bangla-First Rendering Rule:** `<html lang="bn">` ডিফল্ট থাকে এবং ভাষা পরিবর্তনের সাথে সাথে `lang` ও ডকুমেন্ট টাইটেল আপডেট হয়; `html:lang(bn)`-এ `line-height: 1.5` ও `text-rendering: optimizeLegibility` ব্যবহৃত হয় যাতে ডেস্কটপ ও মোবাইলে বাংলার মাত্রা ও যুক্তাক্ষর কেটে না যায়।
- **Numeric & Locale Rule:** টাকা (`৳`), মোবাইল নম্বর, কাউন্টডাউন টাইমার ও তারিখে `font-variant-numeric: tabular-nums` এবং `bn-BD` / `en-BD` লোকেল ফরম্যাটিং (`formatCurrencyBDT`, `formatDate`, `formatTime`, `formatNumber`, `formatPhoneNumber`) ব্যবহার হবে।

### Type Scale
| Role | Size / Line-Height | Weight | ব্যবহার |
|---|---|---|---|
| **Page Title (H1)** | `24px` (`1.5rem`) / `32px` | `600` (SemiBold) | প্রতিটি পেজের প্রধান শিরোনাম |
| **Section Title (H2)** | `18px` (`1.125rem`) / `26px` | `600` (SemiBold) | কার্ড গ্রুপ বা সেকশনের হেডিং |
| **Card Title (H3)** | `15px` (`0.9375rem`) / `22px` | `600` (SemiBold) | কার্ড বা মোডাল হেডার |
| **KPI Metric Value** | `26px` (`1.625rem`) / `32px` | `700` (Bold) | ড্যাশবোর্ডের বড় সংখ্যা ও টাকার পরিমাণ (`৳`) |
| **Body Default** | `14px` (`0.875rem`) / `20px` | `400` (Regular) | ফর্ম, বিবরণ, নোট, রিজনের লেখা |
| **Table Cell / UI Label** | `13px`–`14px` / `20px` | `500` (Medium) | ইনপুট লেবেল, বাটন, টেবিল ডেটা |
| **Table Header / Overline** | `12px` (`0.75rem`) / `16px` | `600` (SemiBold) | টেবিল কলাম হেডার (`uppercase`, `tracking-wider`) |
| **Caption / Helper / Badge** | `12px` (`0.75rem`) / `16px` | `500` (Medium) | স্ট্যাটাস ব্যাজ, এরর/ওয়ার্নিং মেসেজ, টাইমস্ট্যাম্প |

---

## ৩. Spacing, Radius & Elevation

- **Base Grid:** `4px` স্কেল (`4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`)।
- **Border Radius:**
  - Inputs & Buttons: `8px` (`rounded-lg`)
  - Cards & Tables: `12px` (`rounded-xl`)
  - Badges & Pills: `9999px` (`rounded-full`) বা `6px` (`rounded-md`)
  - Modals & Drawers: `12px`–`16px`
- **Shadows (Subtle):**
  - Card Shadow: `0 1px 2px 0 rgba(15, 23, 42, 0.04)` + `1px solid #E2E8F0`
  - Dropdown / Popover: `0 4px 12px -2px rgba(15, 23, 42, 0.08)`
  - Modal / Drawer: `0 20px 25px -5px rgba(15, 23, 42, 0.10)`

---

## ৪. Component Specifications

### A. Buttons
| Variant | Background | Text | Border | ব্যবহার |
|---|---|---|---|---|
| **Primary** | `#2563EB` (hover `#1D4ED8`) | `#FFFFFF` | None | `+ New Job`, `Save Bill`, `Record Payment`, `Approve` |
| **Secondary** | `#FFFFFF` (hover `#F8FAFC`) | `#0F172A` | `1px solid #CBD5E1` | `Cancel`, `Edit`, `Filter`, `Request Correction`, `Switch Shop` |
| **Ghost** | `transparent` (hover `#F1F5F9`) | `#475569` | None | আইকন বাটন, টেবিল রো অ্যাকশন |
| **Danger** | `#DC2626` (hover `#B91C1C`) | `#FFFFFF` | None | `Confirm Cancel Job`, `Void Payment`, `Deactivate`, `Reject` (Confirmation-এর ভেতর) |

- **Sizes:** `sm` (`32px`), `md` (`38px`–`40px` — ডিফল্ট), `lg` (`44px` — লগইন, ওটিপি ও মোবাইল)।
- **States:** `disabled` (`opacity-50`, `cursor-not-allowed`), `loading` (স্পিনার + স্পষ্ট টেক্সট)।

### B. Forms & Specialized Inputs
- **Standard Input:** উচ্চতা `40px` (মোবাইলে `44px`), সাদা ব্যাকগ্রাউন্ড, `1px solid #CBD5E1`, radius `8px`। Focus `#2563EB`, Error `#DC2626`।
- **Mobile & OTP Input:** `+88` প্রিফিক্স সহ `01XXXXXXXXX` ভ্যালিডেশন; OTP ভেরিফিকেশনের জন্য ৬-ঘরের স্পেসড ইনপুট + Resend Countdown।
- **Password Input:** Show/Hide টগল + ন্যূনতম ৮ অক্ষরের ভিজ্যুয়াল হেল্পার টেক্সট।
- **Currency Input:** বাম পাশে `৳` প্রিফিক্স (`tabular-nums`), ডান পাশে লাইভ সীমা/হেল্পার (যেমন: `Max Due: ৳ 1,500`)।
- **Date Input (Payment / Refund):** Future Date ডিজেবলড (`max = today`); Backdated হলে পরিষ্কার `Payment Date` ও `Entry Date` লেবেল।
- **Reason Form:** Predefined Reason Select/Radio + `Other` সিলেক্ট করলে বাধ্যতামূলক Textarea সক্রিয় হওয়া।
- **Toggle Switch (Segmented / Switch):** `Simple Bill` ↔ `Detailed Bill` সেগমেন্টেড কন্ট্রোল; এবং টেকনিশিয়ানের `Payment Collection Permission`-এর জন্য লক/আউটলাইন টগল (শুধু Owner-এর জন্য সক্রিয়)।

### C. Cards
- **Standard Card:** সাদা ব্যাকগ্রাউন্ড, `1px solid #E2E8F0`, `rounded-xl`, প্যাডিং `20px`–`24px`।
- **KPI Metric Card:** উপরে মিউটেড লেবেল + ডানে আইকন ব্যাজ, মাঝে বড় Bold সংখ্যা (`26px`), নিচে প্রাসঙ্গিক সাব-টেক্সট।
- **Approval / Request Card:** বাম পাশে Old Value / Request বিবরণ, ডান পাশে Reason ও `Approve` / `Reject` বাটন (শুধু Owner দেখবেন; Manager দেখবেন Status Badge)।
- **Shop Selection Card:** Shop-এর নাম, ঠিকানা, ব্যবহারকারীর Role Badge এবং Status (`Active` হলে ক্লিকেবল, `Deactivated` হলে গ্রে-আউট ও লক আইকন)।

### D. Tables
- **Header:** `#F8FAFC` ব্যাকগ্রাউন্ড, `12px` SemiBold `#475569` টেক্সট, নিচে `1px solid #E2E8F0`।
- **Rows:** সাদা ব্যাকগ্রাউন্ড, `1px solid #F1F5F9` বর্ডার, হোভার `#F8FAFC`, Cell Padding `12px 16px`।
- **Audit / Void Row Styling:** Voided Payment বা Archived Customer ডিলিট না করে হালকা muted opacity (`opacity-70`) ও `Voided`/`Archived` ব্যাজসহ দেখানো।
- **Mobile Rule:** `768px`-এর নিচে টেবিলের বদলে Stacked Action Cards রেন্ডার হবে।

### E. Status Badges (সকল স্টেট ও রোল ব্যাজ)
সব ব্যাজ `rounded-full` বা `rounded-md`, `12px` Medium ফন্ট ও `1px` ম্যাচিং বর্ডারে থাকবে:
- **Job Status Badges (৬টি):**
  - `Pending` → Warning (Amber `#B45309` / `#FFFBEB`)
  - `Assigned` → Info (Sky Blue `#0369A1` / `#F0F9FF`)
  - `In Progress` → Primary Indigo (`#1D4ED8` / `#EEF2FF`)
  - `On Hold` → Hold Attention (Orange `#C2410C` / `#FFF7ED`)
  - `Completed` → Success (Green `#047857` / `#ECFDF5`)
  - `Cancelled` → Danger (Red `#B91C1C` / `#FEF2F2`)
- **Payment Status Badges (৪টি):**
  - `Paid` → Success (Green)
  - `Partial` → Warning (Amber)
  - `Unpaid` → Danger (Red)
  - `No Charge` → Neutral Slate (`#475569` / `#F1F5F9`)
- **Account, Technician & Approval Badges:**
  - `Active` / `Approved` → Success
  - `Pending Approval` → Warning
  - `Archived` / `Voided` / `Supporting` → Neutral Slate
  - `Primary` → Primary Blue (`#1E3A8A` / `#EFF6FF`)
  - `Deactivated` / `Suspended` / `Rejected` → Danger

### F. Alerts & Banners
- **Top Support Access Banner:** `#F0F9FF` ব্যাকগ্রাউন্ড, `#BAE6FD` বর্ডার, Read-only আইকন, লাইভ **Countdown Timer (`mm:ss`)** এবং ডানে `End Access` বাটন।
- **Inline Duplicate Warning Alert:** `#FFFBEB` ব্যাকগ্রাউন্ড, `#FDE68A` বর্ডার—Customer ফর্মে Duplicate Mobile পেলে বিদ্যমান প্রোফাইলের লিংকসহ সতর্কবার্তা।
- **Pending Approvals Strip (Owner Dashboard):** হালকা `#FFFBEB` বা `#EFF6FF` স্ট্রিপে অমীমাংসিত Bill/Payment Correction ও Refund সংখ্যা।
- **Blocked / Locked Notice:** `#FEF2F2` ব্যাকগ্রাউন্ড—Deactivated Shop বা পেমেন্ট-পরবর্তী Bill Lock বোঝাতে ব্যবহৃত।

### G. Dialogs & Confirmation Modals
- **Backdrop:** `rgba(15, 23, 42, 0.45)` হালকা ব্লার।
- **Form Modal (`480px`–`600px`):** Record Payment, Quick Add Customer/Appliance, Simple/Detailed Bill, Initiate Refund, Request Correction।
- **Confirmation & Reason Dialog (`420px`–`480px`):**
  - Cancel Job / On Hold Dialog (Predefined Reason + `Other` নোট বাধ্যতামূলক)
  - Primary Technician Replacement Dialog (Supporting তালিকা থেকে নতুন Primary নির্বাচন বাধ্যতামূলক)
  - Void Payment / Approve Refund / Archive Customer / Support Access Approval Dialog (সুনির্দিষ্ট অ্যাকশন লেবেল, যেমন *"Confirm Void Payment"*)।

### H. Drawers (Slide-over Panels)
- **Desktop Job & Audit Drawer (`480px`–`540px` প্রস্থ):** ডান পাশ থেকে খুলবে; ট্যাবের মাধ্যমে Job Overview, Primary/Supporting Technicians, Work Notes, Billing/Payments Summary এবং Immutable Status/Audit Timeline একসাথে দেখাবে।
- **Mobile Navigation Drawer (`280px` প্রস্থ):** `< 1024px` স্ক্রিনে বাম পাশ থেকে Sidebar মেনু ও Shop Switcher দেখাবে।

### I. Navigation Shell
- **Sidebar (`240px` Desktop / `72px` Tablet):** সাদা ব্যাকগ্রাউন্ড, `1px solid #E2E8F0` বর্ডার, `#EFF6FF` Active Pill, `1.75px` Lucide Icons। Role অনুযায়ী কেবল অনুমোদিত মেনু রেন্ডার হবে।
- **Topbar (`64px`):** বামে মোবাইল মেনু ও Breadcrumb; মাঝে/ডানে **Current Shop Context + Switcher**, **`+ New Job`** বাটন (Owner/Manager) এবং ইউজার প্রোফাইল মেনু।

---

## ৫. Responsive Breakpoints

| Breakpoint | Min Width | Layout Behavior |
|---|---|---|
| `base` (Mobile) | `0px` | Single column, Drawer sidebar, Stacked cards instead of tables, `44px` touch targets |
| `sm` | `640px` | Large mobile, 2-column form fields where appropriate |
| `md` | `768px` | Tablet: 2-column KPI grid, Collapsed/Drawer sidebar |
| `lg` | `1024px` | Desktop: Fixed `240px` sidebar, Full Data Tables, 4-column KPI grid, `480px+` Slide-over Drawer |
| `xl` | `1280px` | Wide Desktop: Split dashboard layouts with optimal reading width |
| `2xl` | `1536px` | Max container width capped (`1440px`) যাতে কনটেন্ট অতিরিক্ত ছড়িয়ে না পড়ে |
