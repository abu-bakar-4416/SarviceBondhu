# ServiceBondhu — Production Infrastructure Setup Guide (Phase 5.2A)

**Target Stack:**
- **Backend / Database / Auth / Edge Functions:** Supabase Cloud (PostgreSQL 17)
- **Frontend Hosting:** Vercel (initially Vercel subdomain `https://<project>.vercel.app`; custom domain later)
- **SMS Delivery:** Bangladesh SMS aggregator supporting the `generic_http` JSON contract
- **Scope:** Local setup preparation only — **no production deployment or account provisioning has been performed**

---

## 1. Supabase Cloud Setup Instructions

### 1.1 Create the Production Project *(Requires User Account Access)*
1. Sign in to the Supabase Dashboard using your organization account.
2. Create a new project:
   - **Recommended Database Region for Bangladesh:** **`ap-south-1` (Mumbai)** *(lowest round-trip latency from Dhaka)* or **`ap-southeast-1` (Singapore)** *(strong regional fallback)*.
   - **Database Version:** PostgreSQL `17` (matching `db.major_version: 17` in [supabase/config.jsonc](file:///home/abubakar/meramot/supabase/config.jsonc)).
   - Generate and store the database password in your team password manager (never in source files).

### 1.2 API & Schema Exposure Settings
In **Supabase Dashboard -> Project Settings -> API**:
- **Exposed Schemas:** Keep strictly `public, graphql_public`.
  - **Never expose `private` or `extensions`** directly via Data API.
- Record **ONLY** the two public browser values for Vercel:
  - `VITE_SUPABASE_URL` (`https://<project-ref>.supabase.co`)
  - `VITE_SUPABASE_ANON_KEY` (or Publishable key)
- Keep the `service_role` secret key strictly restricted to Supabase Managed Edge Runtime (never copy it to `.env.local` or Vercel).

### 1.3 Authentication & Phone Verification Settings
In **Supabase Dashboard -> Authentication -> Providers & Settings**:
- **Phone Provider:**
  - Enable **Phone**.
  - Enable **Confirm Phone (`enable_confirmations = true`)**. This guarantees public `/auth/v1/signup` calls cannot obtain an active session without verified OTP ownership (`complete-account-setup` and `accept-staff-invitation` mark `phone_confirm: true` server-side only after cryptographic proof verification).
- **Email Provider:**
  - Disable **Email** signup/signin if Phone + Password is the only supported production login flow (local CLI defaults `email.enabled = true`, so verify manually in Cloud).
- **Anonymous Sign-Ins:** Keep **Disabled** (`enable_anonymous_sign_ins = false`).
- **Password Policy & Tokens:**
  - Minimum password length: **`8`** (`minimum_password_length: 8`).
  - Refresh token rotation: **Enabled** (`enable_refresh_token_rotation: true`).
- **URL Configuration:**
  - **Site URL:** `https://<your-vercel-project>.vercel.app` (update when custom domain is attached).
  - **Redirect URLs:** Add exact allowed Vercel origins (`https://<your-vercel-project>.vercel.app/**`, and later custom domain).

### 1.4 Database Migrations (`0001`–`0012`)
Migrations are ordered sequentially in [supabase/migrations/](file:///home/abubakar/meramot/supabase/migrations):
```bash
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>
npx supabase db push
```
**Safety Verification:**
- All 12 migrations (`0001` through `0012`) are transactional, install `pgcrypto` and `pg_trgm` into `extensions`, enforce RLS on all **21** `public.*` tables, configure `v_job_financial_summary` with `security_invoker = true`, and lock down all **42** `public.rpc_*` `SECURITY DEFINER` functions with `SET search_path = ''` and zero `anon` privileges.
- Do **not** run any local demo/test fixtures or seed scripts against production.

### 1.5 Backups & Point-in-Time Recovery (PITR)
- Enable automated daily backups immediately on the Supabase project.
- Enable **Point-in-Time Recovery (PITR)** before onboarding paying or live service shops, and run a staging restore verification drill cleanly.
- Remember append-only audit tables (`audit_logs`, `job_status_history`, `job_technician_history`, `job_work_notes`, `bill_correction_history`) cannot be hard-deleted due to immutability triggers (`trg_*_immutable` / `trg_*_prevent_hard_delete`). Monitor database storage metrics accordingly.

### 1.6 Edge Function Secrets & Deployment
Deploy all 4 functions in [supabase/functions/](file:///home/abubakar/meramot/supabase/functions):
- `request-otp`
- `verify-otp`
- `complete-account-setup`
- `accept-staff-invitation`

Set production secrets first *(replace placeholders strictly at CLI/Dashboard runtime)*:
```bash
npx supabase secrets set \
  APP_ENV=production \
  OTP_PROOF_SECRET="$(openssl rand -hex 32)" \
  ALLOWED_ORIGINS="https://<your-vercel-project>.vercel.app" \
  SMS_PROVIDER=generic_http \
  SMS_GATEWAY_URL="<YOUR_SMS_GATEWAY_HTTP_ENDPOINT>" \
  SMS_GATEWAY_API_KEY="<YOUR_SMS_GATEWAY_API_KEY>" \
  SMS_GATEWAY_AUTH_HEADER="Authorization" \
  SMS_GATEWAY_AUTH_SCHEME="Bearer" \
  SMS_SENDER_ID="ServiceBondhu" \
  SMS_TIMEOUT_MS="8000"
```
Deploy preserving `--no-verify-jwt` (matching [supabase/config.jsonc](file:///home/abubakar/meramot/supabase/config.jsonc), because callers authenticate or verify OTP prior to obtaining a JWT):
```bash
npx supabase functions deploy request-otp --no-verify-jwt
npx supabase functions deploy verify-otp --no-verify-jwt
npx supabase functions deploy complete-account-setup --no-verify-jwt
npx supabase functions deploy accept-staff-invitation --no-verify-jwt
```

---

## 2. Vercel Hosting Setup Instructions

Repository configuration is prepared in [vercel.json](file:///home/abubakar/meramot/vercel.json).

### 2.1 Vercel Project Settings *(Requires User Account Access)*
1. Import the repository in Vercel.
2. Confirm build settings (also encoded in [vercel.json](file:///home/abubakar/meramot/vercel.json)):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **ONLY** public frontend environment variables in **Vercel -> Project -> Settings -> Environment Variables**:
   - `VITE_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `<your-public-anon-key>`
4. **Domain Strategy:**
   - Start with the auto-provisioned HTTPS subdomain (`https://<your-vercel-project>.vercel.app`).
   - Add that exact origin to Supabase `ALLOWED_ORIGINS` and Supabase Auth **Site URL / Redirect URLs**.
   - Later, when adding a custom domain (`app.yourdomain.com`), attach DNS on Vercel, enable automatic HTTPS redirect, update `ALLOWED_ORIGINS` (can temporarily include both subdomain and custom domain during cutover), and update Supabase Auth URLs.

### 2.2 Prepared Routing, Security & Caching Policies ([vercel.json](file:///home/abubakar/meramot/vercel.json))
- **SPA Fallback:** Rewrites `/((?!assets/).*)` -> `/index.html` so deep links (e.g. `/accept-invite`) load the SPA cleanly while nonexistent hashed `/assets/*` files fail cleanly as 404 instead of serving HTML.
- **Security Headers on `/(.*)`:**
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- **Cache Policy:**
  - `/index.html`: `no-cache, no-store, must-revalidate` (ensures browsers immediately fetch updated chunk manifests after releases).
  - `/assets/(.*)`: `public, max-age=31536000, immutable` (hashed Vite JS/CSS chunks).
- **Source Maps:** Vite `build.sourcemap` defaults to `false`; verified zero `.map` files are emitted in `dist/`.
- **Optional Strict CSP:** After obtaining your production Supabase URL, you may optionally add a `Content-Security-Policy` header permitting `'self'`, `https://<project-ref>.supabase.co` (`connect-src`), `https://fonts.googleapis.com` (`style-src`), and `https://fonts.gstatic.com` (`font-src`).

---

## 3. SMS Provider Compatibility Specification (`generic_http`)

Inspected directly from [smsAdapter.ts](file:///home/abubakar/meramot/supabase/functions/_shared/smsAdapter.ts), [env.ts](file:///home/abubakar/meramot/supabase/functions/_shared/env.ts), and [request-otp/index.ts](file:///home/abubakar/meramot/supabase/functions/request-otp/index.ts).

| Property | Exact Specification |
| --- | --- |
| **HTTP Method** | `POST` |
| **Target Endpoint** | `SMS_GATEWAY_URL` (falls back to `SMS_WEBHOOK_URL` if `SMS_GATEWAY_URL` is unset) |
| **Required Headers** | `Content-Type: application/json`<br>`X-Correlation-Id: <uuid>` |
| **Auth Header** | Set when `SMS_GATEWAY_API_KEY` is non-empty:<br>`<SMS_GATEWAY_AUTH_HEADER>: <SMS_GATEWAY_AUTH_SCHEME> <SMS_GATEWAY_API_KEY>`<br>*(Defaults: `Authorization: Bearer <key>`)* |
| **Webhook Secret Header** | Included only when `SMS_WEBHOOK_SECRET` is set:<br>`X-SMS-Webhook-Secret: <SMS_WEBHOOK_SECRET>` |
| **JSON Request Body** | `{ "correlationId": "<uuid>", "senderId": "<SMS_SENDER_ID>", "to": "+8801XXXXXXXXX", "localMobile": "01XXXXXXXXX", "purpose": "owner_registration \| staff_invitation \| password_reset", "ttlMinutes": 5, "message": "ServiceBondhu: Your <actionLabel> verification code is <6-digit OTP>. Valid for 5 minutes. Do not share this code with anyone." }` |
| **Expected Response** | Any HTTP `2xx` (`response.ok`). Optionally returns JSON `{ "messageId": "..." }` (non-JSON `2xx` also succeeds). |
| **Error Handling** | Non-`2xx` responses (first 200 chars logged internally) or network failures raise `SmsDeliveryError`; `request-otp` responds with HTTP `502` `{ success: false, error: { code: "SMS_DELIVERY_FAILED", message: "...", correlationId } }`. |
| **Timeout & Retry** | Request aborts after `SMS_TIMEOUT_MS` (clamped `1000`–`30000` ms, default `8000` ms). **No automatic retries** occur in `GenericHttpSmsAdapter`. Notice `rpc_request_otp` commits the OTP cooldown (`60s`) and rolling quota (`3 / 10 min`) *before* sending; if delivery fails, the user retries after the cooldown expires. |

**Important Provider Compatibility Check:**
- Many Bangladesh SMS gateways accept either query-string APIs or provider-specific JSON field names (e.g., `api_key`, `msisdn`, `sms`, `csms_id`).
- If your chosen Bangladesh provider does **not** natively accept the `generic_http` JSON body and header scheme above (or requires an intermediary webhook), add a dedicated carrier class implementing `SmsProviderAdapter` inside [smsAdapter.ts](file:///home/abubakar/meramot/supabase/functions/_shared/smsAdapter.ts) before deploying Edge Functions.
- `SMS_PROVIDER=console` / `mock` **explicitly throws** when `APP_ENV=production` or `DENO_DEPLOYMENT_ID` is set.

---

## 4. Complete Environment Variable Matrix

| Variable | Location | Public / Server | Local Value / Source | Production Value / Source |
| --- | --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env.local` / Vercel | Public (Browser) | `http://127.0.0.1:54321` (optional) | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | `.env.local` / Vercel | Public (Browser) | Local CLI anon key (optional) | Production project `anon` key |
| `SUPABASE_URL` | Edge Runtime | Auto-injected | Local stack URL | Auto-injected by Supabase |
| `SUPABASE_ANON_KEY` | Edge Runtime | Auto-injected | Local CLI anon key | Auto-injected by Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Runtime | **Server-Only Secret** | Auto-injected by CLI | Auto-injected by Supabase |
| `APP_ENV` | Edge Secrets | Config | `development` | `production` |
| `OTP_PROOF_SECRET` | Edge Secrets | **Server-Only Secret** | Fallback subkey allowed locally | Random hex >= 32 chars (**Required**) |
| `ALLOWED_ORIGINS` | Edge Secrets | Config | `http://127.0.0.1:5173,http://localhost:5173` | `https://<your-vercel-project>.vercel.app` |
| `SMS_PROVIDER` | Edge Secrets | Config | `console` or `webhook` | `generic_http` (or custom adapter name) |
| `SMS_GATEWAY_URL` | Edge Secrets | Config / Secret | Local webhook URL (if testing) | Carrier HTTP endpoint URL |
| `SMS_GATEWAY_API_KEY` | Edge Secrets | **Server-Only Secret** | Empty locally | Carrier API key / token |
| `SMS_GATEWAY_AUTH_HEADER` | Edge Secrets | Config | `Authorization` | Carrier auth header name |
| `SMS_GATEWAY_AUTH_SCHEME` | Edge Secrets | Config | `Bearer` | Carrier auth scheme (if applicable) |
| `SMS_SENDER_ID` | Edge Secrets | Config | `ServiceBondhu` | BTRC-approved sender / masking ID |
| `SMS_WEBHOOK_SECRET` | Edge Secrets | **Server-Only Secret** | Test secret (E2E) or empty | Optional shared HMAC/secret header |
| `SMS_TIMEOUT_MS` | Edge Secrets | Config | `8000` | `8000` (1000–30000 ms range) |

---

## 5. Expected Costs & Paid-Service Considerations *(Verify on Official Pricing Pages)*

- **Supabase:** Free tier may suffice for initial non-production staging, but **Point-in-Time Recovery (PITR)**, higher concurrent connection limits, and production SLA/compute typically require a **Supabase Pro plan + PITR add-on** (check Supabase official pricing before provisioning).
- **Vercel:** Hobby tier covers non-commercial personal testing only; **commercial SaaS production usage requires Vercel Pro** under Vercel's terms (verify current plan terms before commercial launch).
- **Bangladesh SMS Carrier & BTRC Compliance:** A2P OTP SMS traffic in Bangladesh incurs per-SMS carrier charges plus BTRC sender-ID / masking registration & pre-paid credit balance requirements; obtain merchant credentials before launching authentication.

---

## 6. Summary of Steps Requiring User Account Access

1. Create the Supabase Cloud organization/project (`ap-south-1` or `ap-southeast-1`) and configure Auth Phone/Email/Redirect settings.
2. Link CLI (`supabase login`, `supabase link`) and execute `supabase db push`.
3. Provision a Bangladesh SMS aggregator account, complete BTRC sender registration if required, and confirm HTTP JSON API compatibility.
4. Run `supabase secrets set ...` with `OTP_PROOF_SECRET`, `ALLOWED_ORIGINS`, and SMS credentials, then deploy the 4 Edge Functions.
5. Create the Vercel project, add `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`, deploy, and update `ALLOWED_ORIGINS` / Supabase Auth Site URL to match the issued `*.vercel.app` URL.
6. Enable Supabase backups, PITR, log alerts, and run post-deploy smoke verification cleanly.
