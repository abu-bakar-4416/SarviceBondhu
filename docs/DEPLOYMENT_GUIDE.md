# ServiceBondhu — Production Deployment & Hardening Guide

This guide covers everything required to deploy **ServiceBondhu** safely to a production Supabase + static web hosting environment.

> **Important:** Never deploy or commit `.env.local`, `supabase/functions/.env`, or server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `OTP_PROOF_SECRET`, `SMS_GATEWAY_API_KEY`, `SMS_WEBHOOK_SECRET`) into source control or `VITE_*` frontend environment variables.

---

## 1. Pre-Deployment Checklist

Before promoting to production, confirm:

- All database migrations (`supabase/migrations/0001_*.sql` through `0012_*.sql`) apply cleanly with zero errors.
- All 21 `public.*` tables have Row-Level Security (`RLS`) enabled.
- All 42 `public.rpc_*` `SECURITY DEFINER` functions enforce `SET search_path = ''`, revoke `PUBLIC`/`anon`, and verify `auth.uid()` / active membership.
- Production build passes `npm run typecheck` and `npm run build` with no secret values embedded in `dist/`.
- `ALLOWED_ORIGINS`, `OTP_PROOF_SECRET`, and a real HTTP SMS gateway are configured on Supabase Edge Functions.

---

## 2. Supabase Cloud Project Setup

1. Create a production Supabase project in your target region (for Bangladesh latency, `ap-south-1` Mumbai or `ap-southeast-1` Singapore is typically optimal).
2. Link the local repository to your remote project:
   ```bash
   npx supabase login
   npx supabase link --project-ref <YOUR_PROJECT_REF>
   ```
3. In **Authentication -> Providers -> Phone**:
   - Enable Phone authentication.
   - Set **Confirm phone** / phone verification so direct unverified public `auth.signUp()` calls cannot issue active sessions bypassing your OTP Edge Functions (`enable_confirmations = true`).
   - Disable unused third-party/anonymous sign-in providers.
4. Restrict direct table privileges as validated by migrations `0001`–`0012`:
   - `anon` has zero table access and zero `rpc_*` execution privileges.
   - `authenticated` can `SELECT` only via RLS and mutate state exclusively through validated `rpc_*` functions or Edge Functions.

---

## 3. Environment Variables Separation

### A. Frontend Environment Variables (Public / Browser-Safe ONLY)

Configure these in your static hosting provider (Cloudflare Pages / Vercel / Netlify):

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Production project HTTPS URL (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public `anon` / publishable key only |

**Never** expose any `SERVICE_ROLE`, database password, SMTP key, SMS API key, or HMAC secret as `VITE_*`.

### B. Edge Function Server Secrets (`supabase secrets set`)

Configure server-only secrets strictly via Supabase Secrets Manager:

```bash
npx supabase secrets set \
  APP_ENV=production \
  OTP_PROOF_SECRET="$(openssl rand -hex 32)" \
  SMS_PROVIDER=generic_http \
  SMS_GATEWAY_URL="https://sms-gateway.example.com/api/send" \
  SMS_GATEWAY_API_KEY="<GATEWAY_API_KEY>" \
  SMS_GATEWAY_AUTH_HEADER="Authorization" \
  SMS_GATEWAY_AUTH_SCHEME="Bearer" \
  SMS_SENDER_ID="ServiceBondhu" \
  SMS_TIMEOUT_MS="8000" \
  ALLOWED_ORIGINS="https://app.yourdomain.com,https://yourdomain.com"
```

Note the built-in production safeguards in `supabase/functions/_shared/env.ts` and `smsAdapter.ts`:
- `OTP_PROOF_SECRET` **must** be at least 32 characters in production (`DENO_DEPLOYMENT_ID` or `APP_ENV=production`); startup throws otherwise.
- `SMS_PROVIDER=console` **refuses execution in production** so mock OTP delivery cannot run accidentally in live environments.
- `ALLOWED_ORIGINS` **must** list your real production HTTPS origins; requests outside the allowlist do not receive a permissive wildcard `*` CORS origin.
- Raw OTP codes and verification tokens are never logged or returned in API responses.

---

## 4. Database Migrations & Seed Safety

Apply migrations `0001` through `0012` cleanly to the production project:

```bash
npx supabase db push
```

Verify applied migrations and schema integrity:

- Ensure `0001` through `0012` are recorded cleanly (`rpc_get_dashboard_summary` in `0012_dashboard_summary_rpc.sql` enforces server-side tenant & role isolation for Dashboard KPIs and hides financial figures from `technician` members).
- Do **not** run local development/demo seed scripts against production.
- Verify no test accounts or disposable data exist in `auth.users` or `public.users`.

---

## 5. Edge Function Deployment & Verification

Inspect `supabase/config.jsonc` / `supabase/functions/`:
All four public OTP & onboarding Edge Functions disable default gateway JWT enforcement intentionally because unauthenticated callers invoke them during login/registration/invite flows, while each handler performs its own origin/HMAC proof/OTP/rate-limit verification:

- `request-otp`
- `verify-otp`
- `complete-account-setup`
- `accept-staff-invitation`

Deploy with explicit `--no-verify-jwt` flags matching `supabase/config.jsonc`:

```bash
npx supabase functions deploy request-otp --no-verify-jwt
npx supabase functions deploy verify-otp --no-verify-jwt
npx supabase functions deploy complete-account-setup --no-verify-jwt
npx supabase functions deploy accept-staff-invitation --no-verify-jwt
```

---

## 6. SMS Gateway Integration (Bangladesh Carriers)

`supabase/functions/_shared/smsAdapter.ts` uses a provider-independent `SmsProviderAdapter` interface (`generic_http` / `webhook`):

- In **local development / E2E tests**, use `SMS_PROVIDER=console` (never logs raw OTP) or `SMS_PROVIDER=webhook` pointing to an isolated local HTTP sink (`tests/auth-e2e.test.mjs`).
- In **production**, configure an approved Bangladeshi A2P/Masking SMS aggregator endpoint (e.g., SSL Wireless, BulkSMSBD, BoomCast, Twilio/Infobip, etc.):
  - If the chosen gateway expects query parameters or a vendor-specific JSON body shape, implement a dedicated adapter class implementing `SmsProviderAdapter` inside `supabase/functions/_shared/smsAdapter.ts` rather than putting credentials or formatting logic in the frontend.
  - Keep BTRC DND/template compliance and `SMS_SENDER_ID` registration verified before launch.
  - Enforce timeouts (`SMS_TIMEOUT_MS`, clamped 1,000–30,000 ms) so slow SMS gateways fail gracefully without hanging workers.

---

## 7. Frontend Build, Static Hosting & Domain/HTTPS

1. Build the code-split production bundle:
   ```bash
   npm ci
   npm run typecheck
   npm run build
   ```
2. Verify `dist/` output:
   - Entry JS (`dist/assets/index-*.js`), cached vendor chunks (`vendor-react`, `vendor-supabase`, `vendor-icons`, `locales`), and route/modal chunks (`DashboardPage`, `CustomersPage`, `AppliancesPage`, `ServiceJobsPage`, `TechniciansPage`, `BillingPage`, `ServiceHistoryPage`, `SettingsPage`, `AuthPortal`, `CreateServiceJobModal`) are generated cleanly.
3. Deploy `dist/` to Cloudflare Pages, Vercel, or Netlify:
   - Configure SPA rewrite fallback (`/* -> /index.html` with HTTP 200) if deep links like `/accept-invite` are shared with staff.
   - Attach your custom domain and enforce HTTPS (HSTS + TLS 1.2+ + HTTP->HTTPS redirect).
   - Set recommended response headers on the static host:
     - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
     - `X-Content-Type-Options: nosniff`
     - `X-Frame-Options: DENY`
     - `Referrer-Policy: strict-origin-when-cross-origin`
   - Ensure `dist/assets/*` uses long-lived immutable cache headers while `index.html` uses `Cache-Control: no-cache` so users receive updated chunk hashes immediately after deployment.

---

## 8. Database Backups, Monitoring & Logging

- **Backups & PITR:** Enable automated daily backups and Point-in-Time Recovery (PITR) on Supabase before onboarding live shops. Test backup restoration in a staging project before go-live.
- **Audit Logs:** Remember `public.audit_logs`, `public.job_status_history`, `public.job_technician_history`, `public.job_work_notes`, and `public.bill_correction_history` are append-only and protected by immutability triggers (`trg_*_immutable` / `trg_*_prevent_hard_delete`). Monitor Supabase Postgres storage growth and schedule archive/export policies if needed rather than deleting audit history.
- **Edge Function Logs & Alerts:** Monitor Supabase Edge Function logs for spikes in `RATE_LIMITED`, `SMS_DELIVERY_FAILED`, or `5xx` errors, and monitor Postgres CPU/connection saturation and slow queries (`pg_stat_statements`).
- **Rate Limits:** OTP generation already enforces server-side cooldown (`60s`) and rolling window limits (`3 per 10 minutes`). Ensure Cloudflare/WAF rate limiting also covers `/functions/v1/*` and `/auth/v1/*` endpoints.

---

## 9. Rollback Plan

1. **Frontend rollback:** Re-promote the previous known-good deployment artifact in Cloudflare Pages / Vercel / Netlify (`index.html` immediately points back to prior hashed chunks).
2. **Edge Function rollback:** Keep tagged release commits and redeploy prior Edge Function source via `supabase functions deploy`.
3. **Database rollback:**
   - All schema migrations (`0001`–`0012`) are additive/versioned. Never run destructive `DROP TABLE` against production customer/financial data.
   - If an RPC bug occurs, ship a forward patch migration (`0013_*.sql`) or restore a pre-migration PITR snapshot into staging first to validate recovery before cutting over.

---

## 10. Post-Deployment Smoke Verification

After deploying to production, verify cleanly using a dedicated test shop (and disable/archive test records afterward):

1. Open the app over HTTPS and verify Bengali (`bn`) loads as default with `Noto Sans Bengali` / `Hind Siliguri`, and language switch (`bn` <-> `en`) persists across reload.
2. Complete **Owner Registration** (Request OTP -> real SMS receipt -> Verify OTP -> Setup Shop) and confirm no OTP appears in network responses or browser console.
3. Verify **Dashboard Live Sync (`Synced` badge)** loads shop metrics, recent jobs, and `৳` figures accurately for **Owner** and **Manager**, while a **Technician** sees assigned jobs only and zero shop financials.
4. Create a Customer -> Appliance -> Service Job -> Bill -> Partial Payment -> Full Payment -> Service History check -> Business Profile update.
5. Verify cross-shop isolation and non-member rejection (`42501`) across two separate accounts.
