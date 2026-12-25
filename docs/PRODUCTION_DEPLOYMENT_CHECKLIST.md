# ServiceBondhu — Production Deployment Preflight Checklist

Follow steps strictly in order during controlled production rollout. Do **not** skip verification checkpoints or place server secrets in `.env*` / `VITE_*` variables.

---

## Phase A — Provision Infrastructure & Accounts

- [ ] Provision production Supabase project (recommended region: `ap-south-1` Mumbai or `ap-southeast-1` Singapore, PostgreSQL 17).
- [ ] Record browser-safe credentials only (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`). Never export `SUPABASE_SERVICE_ROLE_KEY` into frontend build settings.
- [ ] Confirm production custom domain (e.g., `app.yourdomain.com`) and select static hosting provider (Cloudflare Pages / Vercel / Netlify).
- [ ] Confirm Bangladesh SMS provider credentials (`SMS_GATEWAY_URL`, `SMS_GATEWAY_API_KEY`, approved `SMS_SENDER_ID`) and verify BTRC registration/template rules.
  - [ ] *If carrier does not use the standard JSON POST + Bearer header in [smsAdapter.ts](file:///home/abubakar/meramot/supabase/functions/_shared/smsAdapter.ts), implement and unit-test a dedicated `SmsProviderAdapter` class first.*

---

## Phase B — Configure Supabase Auth & Push Database Migrations

- [ ] Link local CLI cleanly to target Supabase project:
  ```bash
  npx supabase login
  npx supabase link --project-ref <PRODUCTION_PROJECT_REF>
  ```
- [ ] In **Supabase Dashboard -> Authentication -> Providers**:
  - [ ] Enable **Phone** provider and ensure **Confirm Phone** (`enable_confirmations = true`) is enabled so direct unverified public `auth.signUp()` calls cannot receive active sessions.
  - [ ] Disable **Anonymous Sign-Ins** (`enable_anonymous_sign_ins = false`).
  - [ ] Disable **Email** signup if Email auth is not offered in production (prevents unwanted direct `/auth/v1/signup` calls).
  - [ ] Set **Site URL** and **Additional Redirect URLs** to `https://<your-production-domain>`.
- [ ] In **Supabase Dashboard -> Settings -> API**:
  - [ ] Verify exposed schemas are strictly `public, graphql_public` (never expose `private`).
- [ ] Push all migrations (`0001` through `0012`) — **do not run local test/demo seeds**:
  ```bash
  npx supabase db push
  ```
- [ ] Verify in Supabase SQL Editor:
  - [ ] Migrations `0001`–`0012` are all applied.
  - [ ] All 21 `public.*` tables report `rowsecurity = true`.
  - [ ] `anon` has zero `EXECUTE` privilege on all 42 `public.rpc_*` functions.
  - [ ] Zero disposable test accounts exist in `auth.users` or `public.users`.

---

## Phase C — Set Edge Function Secrets & Deploy Functions

- [ ] Generate a fresh `OTP_PROOF_SECRET` (>= 32 chars) and set all Edge secrets via Supabase Secrets Manager:
  ```bash
  npx supabase secrets set \
    APP_ENV=production \
    OTP_PROOF_SECRET="$(openssl rand -hex 32)" \
    SMS_PROVIDER=generic_http \
    SMS_GATEWAY_URL="<CARRIER_HTTP_ENDPOINT>" \
    SMS_GATEWAY_API_KEY="<CARRIER_API_KEY>" \
    SMS_GATEWAY_AUTH_HEADER="Authorization" \
    SMS_GATEWAY_AUTH_SCHEME="Bearer" \
    SMS_SENDER_ID="ServiceBondhu" \
    SMS_TIMEOUT_MS="8000" \
    ALLOWED_ORIGINS="https://<your-production-domain>"
  ```
- [ ] Deploy all 4 auth Edge Functions with `--no-verify-jwt` (matching [supabase/config.jsonc](file:///home/abubakar/meramot/supabase/config.jsonc)):
  ```bash
  npx supabase functions deploy request-otp --no-verify-jwt
  npx supabase functions deploy verify-otp --no-verify-jwt
  npx supabase functions deploy complete-account-setup --no-verify-jwt
  npx supabase functions deploy accept-staff-invitation --no-verify-jwt
  ```
- [ ] Verify Edge Function logs show clean boot with no `OTP_PROOF_SECRET` or `SMS_PROVIDER` startup errors.

---

## Phase D — Build & Deploy Frontend Static Hosting

- [ ] Set ONLY public frontend variables in hosting provider environment settings:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
- [ ] Run release candidate build verification locally / in CI:
  ```bash
  npm ci
  npm run typecheck
  npm run build
  ```
- [ ] Confirm `dist/` contains no `.map` source maps and zero server secrets.
- [ ] Configure hosting rules on Cloudflare Pages / Vercel / Netlify (and optionally commit the chosen host config file):
  - [ ] **SPA fallback:** Rewrite `/* -> /index.html` with HTTP `200` (required for `/accept-invite` and reloads).
  - [ ] **HTTPS:** Custom domain attached with forced HTTPS redirect and TLS 1.2+.
  - [ ] **Security headers:**
    - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
    - `X-Content-Type-Options: nosniff`
    - `X-Frame-Options: DENY`
    - `Referrer-Policy: strict-origin-when-cross-origin`
  - [ ] **Cache headers:**
    - `/assets/*`: `Cache-Control: public, max-age=31536000, immutable`
    - `/index.html`: `Cache-Control: no-cache, no-store, must-revalidate`

---

## Phase E — Enable Backups, WAF Rate Limits & Monitoring

- [ ] Enable **automated daily backups** and **Point-in-Time Recovery (PITR)** on production Supabase Postgres.
- [ ] Enable CDN/WAF rate limiting on `/functions/v1/*` and `/auth/v1/*` endpoints to reinforce in-isolate Edge IP throttling.
- [ ] Configure log alerts for Supabase Edge Function `5xx`, `RATE_LIMITED`, and `SMS_DELIVERY_FAILED` events, plus Postgres CPU/connection thresholds.
- [ ] Configure external uptime monitoring for `https://<your-production-domain>` and Edge Function health.
- [ ] Confirm rollback owners and procedures from [DEPLOYMENT_GUIDE.md](file:///home/abubakar/meramot/docs/DEPLOYMENT_GUIDE.md).

---

## Phase F — Controlled Post-Deployment Smoke Verification

Use a dedicated QA shop and archive/deactivate smoke test records after validation:

- [ ] Load `https://<your-production-domain>` and verify Bengali (`bn`) loads by default with `Noto Sans Bengali`, then switch `bn <-> en` and reload to verify persistence.
- [ ] Open DevTools Network & Console and run **Owner Registration** (Request OTP -> verify real SMS arrival -> Verify OTP -> Setup Shop); verify zero OTP codes, tokens, or `service_role` strings appear in responses or logs.
- [ ] Verify Live **Dashboard (`Synced` badge)** loads shop metrics cleanly for Owner and Manager without falling back to Demo Mode.
- [ ] Create Customer -> Appliance -> Service Job -> Assign Technician -> Bill -> Partial Payment -> Full Payment -> Service History -> Update Business Profile.
- [ ] Sign in as invited **Technician** and confirm Technician sees only assigned jobs and **zero** shop financial KPIs, invoices, or payments.
- [ ] Verify cross-shop isolation across two separate test accounts (`42501` denial on cross-tenant access attempts).
- [ ] Verify no server errors appear in Supabase Edge Function or Postgres logs.
