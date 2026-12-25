# ServiceBondhu — Production Launch Readiness Report (Phase 5.1)

**Prepared:** 2026-12-25  
**Target Project:** `/home/abubakar/meramot`  
**Scope:** Local preflight audit only (no production deployment or remote mutation executed)  
**Overall Verdict:** **`READY WITH BLOCKERS`** *(Codebase, database migrations, Edge Functions, security boundaries, code-split build, and automated regressions are verified; launch is blocked solely on unprovisioned external production infrastructure, server secrets, SMS gateway credentials, and host configuration.)*

---

## Executive Summary

ServiceBondhu has completed **Phase 5.0 (Pre-Production Hardening)** including Live Dashboard integration (`0012_dashboard_summary_rpc.sql`), route-level code splitting, PostgreSQL RLS and `SECURITY DEFINER` privilege verification, and cross-module regression testing in Bengali (`bn`) and English (`en`).

All application, database, and Edge Function engineering requirements in the repository are **READY**. However, going live requires external environment provisioning, secret generation, selecting and integrating a live Bangladesh SMS gateway, configuring static hosting rules, and enabling backups/monitoring—which are tracked below as **BLOCKED** or **NEEDS MANUAL CONFIGURATION**.

---

## 1. Environment Variables & Secret Isolation

**Classification:** Code Separation **`READY`** | Production Secret Values **`BLOCKED`**

| Category | Variable / Config | Where Set | Sensitivity | Status |
| --- | --- | --- | --- | --- |
| Frontend Public | `VITE_SUPABASE_URL` | Hosting build env / `.env.local` | Public | **BLOCKED** (needs prod URL) |
| Frontend Public | `VITE_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY`) | Hosting build env / `.env.local` | Public | **BLOCKED** (needs prod anon key) |
| Edge Runtime (Auto) | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase Managed Runtime | `service_role` is Server-Only | **READY** (auto-injected by Supabase) |
| Edge Secrets | `APP_ENV=production` | `supabase secrets set` | Config | **NEEDS MANUAL CONFIGURATION** |
| Edge Secrets | `OTP_PROOF_SECRET` (`>= 32` random chars) | `supabase secrets set` | Secret (Critical) | **BLOCKED** (throws if missing in prod) |
| Edge Secrets | `ALLOWED_ORIGINS` (comma-separated HTTPS origins) | `supabase secrets set` | Config | **BLOCKED** (defaults to localhost) |
| SMS Adapter | `SMS_PROVIDER` (`generic_http` or `webhook`) | `supabase secrets set` | Config | **BLOCKED** (`console` throws in prod) |
| SMS Adapter | `SMS_GATEWAY_URL`, `SMS_GATEWAY_API_KEY`, `SMS_SENDER_ID` | `supabase secrets set` | Secret | **BLOCKED** (provider pending) |
| SMS Adapter | `SMS_GATEWAY_AUTH_HEADER`, `SMS_GATEWAY_AUTH_SCHEME`, `SMS_WEBHOOK_SECRET`, `SMS_TIMEOUT_MS` | `supabase secrets set` | Secret / Config | **NEEDS MANUAL CONFIGURATION** |

**Verified Secret Isolation:**
- [src/services/supabaseClient.ts](file:///home/abubakar/meramot/src/services/supabaseClient.ts) and [src/vite-env.d.ts](file:///home/abubakar/meramot/src/vite-env.d.ts) only reference `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Production bundle secret scan across `dist/` returned `CLEAN_DIST_NO_SECRETS` (zero `service_role`, `OTP_PROOF_SECRET`, `SMS_WEBHOOK`, or Supabase JWT tokens in browser output).
- [.gitignore](file:///home/abubakar/meramot/.gitignore) ignores `.env`, `.env.local`, `.env.*.local`, and `dist/`.

---

## 2. Database Deployment Readiness (`0001`–`0012`)

**Classification:** Schema & Migrations **`READY`** | Production DB Provisioning **`BLOCKED`**

| Check | Result | Status | Evidence |
| --- | --- | --- | --- |
| Migration ordering (`0001`–`0012`) | Verified strictly sequential & transactional | **READY** | Clean `supabase db reset` applied `0001`–`0012` without errors |
| Extensions (`pgcrypto`, `pg_trgm`) | Installed in dedicated `extensions` schema | **READY** | [0001_extensions_private_schema_and_utilities.sql](file:///home/abubakar/meramot/supabase/migrations/0001_extensions_private_schema_and_utilities.sql) |
| Schema exposure | Only `public` and `graphql_public` exposed (`private` unexposed) | **READY** | [supabase/config.jsonc](file:///home/abubakar/meramot/supabase/config.jsonc) |
| Row-Level Security (RLS) | Enabled (`rowsecurity = t`) on all **21** `public.*` tables | **READY** | Verified in live `pg_tables` audit |
| `SECURITY DEFINER` safety | All **42** `public.rpc_*` functions set `search_path = ""` | **READY** | Verified in live `pg_proc` audit |
| `anon` / `authenticated` grants | `anon` has `EXECUTE = false` on all 42 RPCs; 6 OTP/onboarding RPCs restricted to `service_role` | **READY** | Verified via `has_function_privilege()` |
| Views | `v_job_financial_summary` uses `WITH (security_invoker = true)` | **READY** | [0005_billing_payments_corrections_and_refunds.sql](file:///home/abubakar/meramot/supabase/migrations/0005_billing_payments_corrections_and_refunds.sql) |
| Financial & Role Isolation | `rpc_get_dashboard_summary` returns `NULL`/`[]` financials for Technicians | **READY** | [0012_dashboard_summary_rpc.sql](file:///home/abubakar/meramot/supabase/migrations/0012_dashboard_summary_rpc.sql) |
| Production Supabase Project | Project ref, Postgres 17 instance, Auth Phone settings, and `db push` not yet executed | **BLOCKED** | Must provision Supabase Cloud project |
| Supabase Auth Provider Lockdown | Phone confirmations (`enable_confirmations = true`) required; disable Email signup if Phone-only | **NEEDS MANUAL CONFIGURATION** | Configure in Supabase Dashboard -> Auth -> Providers |

**Scaling Note (Non-blocking):** `api.max_rows` is `1000` in [supabase/config.jsonc](file:///home/abubakar/meramot/supabase/config.jsonc). Single-shop customer/job lists fit early MVP volumes, but high-volume shops (>1,000 rows) will need cursor pagination post-launch.

---

## 3. Edge Functions & SMS Delivery Readiness

**Classification:** Edge Function Code **`READY`** | Secrets & Live Carrier Gateway **`BLOCKED`**

Functions audited in [supabase/functions/](file:///home/abubakar/meramot/supabase/functions):
- `request-otp` ([index.ts](file:///home/abubakar/meramot/supabase/functions/request-otp/index.ts))
- `verify-otp` ([index.ts](file:///home/abubakar/meramot/supabase/functions/verify-otp/index.ts))
- `complete-account-setup` ([index.ts](file:///home/abubakar/meramot/supabase/functions/complete-account-setup/index.ts))
- `accept-staff-invitation` ([index.ts](file:///home/abubakar/meramot/supabase/functions/accept-staff-invitation/index.ts))

**Verified Safeguards:**
- **JWT Config:** All 4 functions intentionally set `verify_jwt: false` in [supabase/config.jsonc](file:///home/abubakar/meramot/supabase/config.jsonc) because OTP and onboarding calls occur prior to authentication. Each function validates payloads, UUIDs, HMAC verification proofs (`otpProof.ts`), and invitation/account state server-side. Must deploy with `--no-verify-jwt`.
- **OTP & Secrets Hygiene:** Raw OTPs are hashed in `public.otp_verifications` and never logged or returned in API responses (`ConsoleMockSmsAdapter` logs masked mobile only and explicitly throws in production).
- **Rate Limiting:** Postgres enforces `60s` OTP resend cooldown and `3 requests / 10 minutes` per mobile+purpose inside `rpc_request_otp`. In-memory `enforceIpRateLimit` provides secondary per-isolate throttling (`20` or `40` requests / `5 min`). **Security recommendation:** Add CDN/WAF rate limiting on `/functions/v1/*` and `/auth/v1/*` because Edge isolate memory resets across workers/regions.
- **CORS ([http.ts](file:///home/abubakar/meramot/supabase/functions/_shared/http.ts)):** `buildCorsHeaders` checks `ALLOWED_ORIGINS` with `Vary: Origin`, `Cache-Control: no-store`, `POST, OPTIONS` only, and 32 KB JSON body limit. `ALLOWED_ORIGINS` **must** be set cleanly for production (defaults to localhost otherwise).
- **SMS Gateway Requirement (`BLOCKED`):** `smsAdapter.ts` (`GenericHttpSmsAdapter`) posts `{ correlationId, senderId, to, localMobile, purpose, ttlMinutes, message }` to `SMS_GATEWAY_URL`. If the chosen Bangladesh SMS vendor uses query parameters or vendor-specific JSON keys, add a vendor-specific `SmsProviderAdapter` class in [smsAdapter.ts](file:///home/abubakar/meramot/supabase/functions/_shared/smsAdapter.ts) before deploy.

---

## 4. Hosting, Domain & Build Output Readiness

**Classification:** Vite Bundle **`READY`** | Hosting Rules **`NEEDS MANUAL CONFIGURATION`**

Reviewed against [DEPLOYMENT_GUIDE.md](file:///home/abubakar/meramot/docs/DEPLOYMENT_GUIDE.md), [vite.config.ts](file:///home/abubakar/meramot/vite.config.ts), and [index.html](file:///home/abubakar/meramot/index.html):

| Check | State | Status | Notes |
| --- | --- | --- | --- |
| Build & Code Splitting | `dist/assets/index-*.js` (`140.09 kB` / `36.22 kB` gzip) + split vendor/locale/route chunks | **READY** | Zero `[INEFFECTIVE_DYNAMIC_IMPORT]` or >500 kB warnings |
| Source Map Exposure | `vite build` does not emit `.map` files (`build.sourcemap` false by default) | **READY** | Verified in `dist/assets/` directory |
| SPA Routing Fallback | No host config file (`vercel.json`, `netlify.toml`, `_redirects`) in repo yet | **NEEDS MANUAL CONFIGURATION** | Required so deep links like `/accept-invite` resolve to `/index.html` (`200`) |
| HTTPS & Custom Domain | Domain DNS + TLS termination not provisioned | **BLOCKED** | Must enforce HTTPS + HSTS (`max-age=31536000; includeSubDomains`) |
| Security Headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` | **NEEDS MANUAL CONFIGURATION** | Configure in Cloudflare Pages / Vercel / Netlify headers |
| Cache Policies | `dist/assets/*` -> `public, max-age=31536000, immutable`; `index.html` -> `no-cache` | **NEEDS MANUAL CONFIGURATION** | Prevents stale chunk HTML caching after releases |
| Font Hosting | [index.html](file:///home/abubakar/meramot/index.html) loads `Inter` & `Noto Sans Bengali` from `fonts.googleapis.com` | **READY** | Allow Google Fonts origins if adding a strict CSP header later |

---

## 5. Backup, Recovery & Monitoring Readiness

**Classification:** Documented Strategy **`READY`** | Live Controls **`NEEDS MANUAL CONFIGURATION`**

- **Database Backups & PITR (`NEEDS MANUAL CONFIGURATION`):** Enable Supabase automated daily backups and Point-in-Time Recovery (PITR) before onboarding live businesses, and test a restore drill into staging. Do **not** run destructive SQL (`DROP TABLE`) or bypass append-only audit triggers (`audit_logs`, `job_status_history`, `job_technician_history`, `bill_correction_history`).
- **Rollback Plan (`READY`):** Documented independently across Static Host artifact re-promotion, tagged Edge Function redeployment, and forward-only SQL migrations (`0013_*.sql` or PITR restore).
- **Monitoring & Error Tracking (`NEEDS MANUAL CONFIGURATION`):**
  - App currently has no external client error SDK (Sentry/equivalent) wired in code; relies on hosting telemetry, Supabase Postgres/Auth/Edge Function logs, and external uptime checks.
  - Configure Supabase alerts for `5xx` Edge responses, `SMS_DELIVERY_FAILED`, `RATE_LIMITED` spikes, Postgres CPU/connection exhaustion, and uptime checks against `/` and `/functions/v1/`.

---

## 6. Release Candidate Verification Results

*(Exact results from release candidate checks on the current workspace)*:

- **TypeScript & Production Bundle:** `npm run typecheck`, `npm run build`, and `dist/` secret + sourcemap scan passed (`CLEAN_DIST_NO_SECRETS`, 0 `.map` files).
- **Unit, I18N, & Auth Tests:** `npm run test:i18n` (12/12), `npm run test:dashboard` (2/2), `npm run test:customers` (2/2), `npm run test:appliances` (2/2), `npm run test:service-jobs` (2/2), `npm run test:technicians` (2/2), `npm run test:billing` (2/2), `npm run test:service-history` (2/2), `npm run test:settings` (2/2), `npm run test:auth-ui` (4/4), and `npm run test:auth-unit` (6/6) all passed cleanly.
- **Live Local Supabase Database E2E:** `npm run test:dashboard-e2e`, `npm run test:customers-e2e`, `npm run test:appliances-e2e`, `npm run test:service-jobs-e2e`, `npm run test:technicians-e2e`, `npm run test:billing-e2e`, `npm run test:service-history-e2e`, `npm run test:settings-e2e`, and `npm run test:integration-e2e` all passed cleanly.
- **Edge Function Auth E2E (`npm run test:auth-e2e`):** Passed 8/8 (`3240.74ms`) against local `supabase functions serve` + isolated HTTP SMS sink.
- **Chrome Browser E2E (`npm run test:browser-full`):** Passed (`Chrome 159.0.8154.112`) across Demo Mode, Live Mode 16-step Customer-to-Payment workflow, `bn`/`en`, Desktop (`1280px`) & Mobile (`375px`), reload persistence, and Owner / Manager / Primary Technician / Supporting Technician views with zero console, page, or HTTP errors.

---

## 7. Required User-Provided Information & Blockers Before Launch

1. **Production Supabase Project:** Project URL (`VITE_SUPABASE_URL`), public Anon/Publishable key (`VITE_SUPABASE_ANON_KEY`), target region (`ap-south-1` / `ap-southeast-1`), and `supabase link` access.
2. **SMS Gateway Decision & Credentials:** Chosen Bangladeshi carrier API contract (endpoint URL, auth scheme, API key, approved `SMS_SENDER_ID`, webhook secret if any). *(Requires a small vendor adapter in [smsAdapter.ts](file:///home/abubakar/meramot/supabase/functions/_shared/smsAdapter.ts) only if the provider rejects the generic JSON POST contract.)*
3. **Production Domain & Hosting Provider:** Choice of Cloudflare Pages / Vercel / Netlify + production HTTPS origins for `ALLOWED_ORIGINS` and Supabase Auth Site/Redirect URLs.
4. **Generated Server Secrets:** High-entropy `OTP_PROOF_SECRET` (`openssl rand -hex 32`) set exclusively via `supabase secrets set`.

---

## 8. Final Recommendation

**Status:** **`READY WITH BLOCKERS`**

The ServiceBondhu codebase, schema (`0001`–`0012`), RLS/RBAC policies, Edge Functions, Bengali-first UI, and build artifacts are production-grade and verified locally with zero test failures. Proceed cleanly through [PRODUCTION_DEPLOYMENT_CHECKLIST.md](file:///home/abubakar/meramot/docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md) once the production Supabase project, domain, and live SMS gateway credentials are ready.
