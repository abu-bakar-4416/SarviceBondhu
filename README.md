# ServiceBondhu

**ServiceBondhu** বাংলাদেশের হোম ও কমার্শিয়াল অ্যাপ্লায়েন্স সার্ভিসিং ব্যবসার জন্য তৈরি একটি বাংলা-প্রথম, multi-tenant **B2B SaaS** ওয়েব অ্যাপ। AC, refrigerator, RO water purifier, IPS/inverter এবং অন্যান্য appliance-এর customer, service job, technician assignment, billing, payment, due, service history ও shop settings এক জায়গা থেকে পরিচালনা করা যায়।

> Repository-র বর্তমান GitHub নাম `SarviceBondhu`, কিন্তু পণ্যের সঠিক নাম **ServiceBondhu**। GitHub repository rename করলে পুরোনো URL সাধারণত redirect করে; rename-এর পর local remote URL আপডেট করে নিন।

## প্রযুক্তি

- React 19 + TypeScript
- Vite
- Tailwind CSS 4
- Supabase Auth, PostgreSQL, Row-Level Security, RPC ও Edge Functions
- বাংলা (`bn`, default) ও English (`en`) i18n
- Vercel-ready static hosting configuration

## দ্রুত শুরু (Demo Mode)

প্রয়োজন: Node.js `^20.19.0 || >=22.12.0` এবং npm 10+।

```bash
npm ci
npm run dev
```

`.env.local` না থাকলে অ্যাপটি নিরাপদ **Demo Mode**-এ চলবে। Demo data শুধু browser memory-তে থাকে; database-এ কিছু সংরক্ষিত হয় না।

## Live Supabase Mode

1. `.env.example` কপি করে `.env.local` বানান।
2. শুধু public frontend মান বসান:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
```

3. Supabase migration, Edge Function, Auth ও secret setup-এর জন্য দেখুন:
   - [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md)
   - [`docs/PRODUCTION_INFRASTRUCTURE_SETUP.md`](docs/PRODUCTION_INFRASTRUCTURE_SETUP.md)
   - [`docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md`](docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md)

**নিরাপত্তা:** `SUPABASE_SERVICE_ROLE_KEY`, `OTP_PROOF_SECRET`, database password বা SMS credential কখনো `.env.local`, `VITE_*` variable, GitHub বা chat-এ রাখবেন না। Server secret শুধু Supabase secret manager-এ থাকবে।

## যাচাই ও build

```bash
# TypeScript + production build + মূল non-live tests
npm run check

# Live credential ছাড়া চালানো যায় এমন সব module/auth test
npm test

# শুধু production build
npm run build

# Build করা app local preview
npm run preview
```

কিছু `*-e2e` script-এর জন্য local/production Supabase, SMS sink/gateway, browser ও সংশ্লিষ্ট environment প্রয়োজন। সেগুলো সাধারণ `npm test`-এ অন্তর্ভুক্ত নয়।

## প্রজেক্ট কাঠামো

```text
src/
  components/       App shell, sidebar, topbar ও reusable UI
  features/         Dashboard, jobs, customers, appliances, billing ইত্যাদি
  i18n/             বাংলা/English dictionary ও locale context
  services/         Supabase client ও shared API
  utils/            Formatter ও shared helper
supabase/
  migrations/       Database schema, RLS, RPC ও audit logic
  functions/        OTP ও onboarding Edge Functions
  tests/            Auth/database integration tests
docs/               Product, architecture, deployment ও readiness docs
tests/              Module, i18n ও browser verification tests
```

## প্রধান module

- Dashboard ও business summary
- Service Jobs, assignment, status workflow ও follow-up
- Customers ও duplicate-mobile warning
- Appliances, warranty ও service history
- Technicians, availability ও payment permission
- Billing, advance/partial payment, due, correction ও refund flow
- Settings, staff, roles/permissions ও language
- Mobile OTP authentication, shop registration, staff invitation ও multi-shop context

## Production launch-এর আগে বাকি কাজ

কোড ও local verification প্রস্তুত থাকলেও live launch-এর জন্য এখনো প্রয়োজন:

1. Production Supabase project, migration deploy ও Auth configuration
2. বাংলাদেশি SMS gateway এবং তার credential/adapter যাচাই
3. Production domain, HTTPS ও `ALLOWED_ORIGINS`
4. Supabase server secrets (`OTP_PROOF_SECRET`সহ)
5. Backup/PITR, monitoring, alert ও restore drill
6. Staging-এ পূর্ণ OTP, billing, refund ও role-isolation UAT

বিস্তারিত অবস্থা: [`docs/PRODUCTION_READINESS_REPORT.md`](docs/PRODUCTION_READINESS_REPORT.md)।

## GitHub-এ পরিবর্তন push করা

Local পরিবর্তন দেখুন:

```bash
git status
git diff
```

তারপর:

```bash
git add .
git commit -m "Improve ServiceBondhu UI and reliability"
git push origin main
```

Push-এর আগে নিশ্চিত করুন `.env.local`, `node_modules/`, `dist/` বা কোনো secret commit হচ্ছে না।
