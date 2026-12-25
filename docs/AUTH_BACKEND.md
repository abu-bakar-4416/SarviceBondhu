# ServiceBondhu — Authentication Backend Architecture (Phase 2)

> **Edge Functions:** [supabase/functions/](file:///home/abubakar/meramot/supabase/functions)  
> **Database Auth & Staff RPCs:** [0008_auth_shop_and_staff_rpcs.sql](file:///home/abubakar/meramot/supabase/migrations/0008_auth_shop_and_staff_rpcs.sql)  
> **Schema & Auth Rules:** [0002_users_otp_organizations_and_members.sql](file:///home/abubakar/meramot/supabase/migrations/0002_users_otp_organizations_and_members.sql), [MVP_BUSINESS_RULES.md](file:///home/abubakar/meramot/docs/MVP_BUSINESS_RULES.md)

---

## 1. Overview & Security Boundary

ServiceBondhu combines **Supabase Auth** (`auth.users` phone + password sessions) with **Edge Functions** (`service_role` only) and **PostgreSQL RPCs** (`0008`) so database business rules, OTP rate limits, lockout resets, and audit logs live strictly in PostgreSQL while SMS dispatch and `auth.admin` provisioning happen safely server-side:

- **Zero DB Logic Duplication:** OTP hashing (`pgcrypto` bcrypt), 60-second cooldown, 3-per-10-minute throttling, max-5 attempt tracking, single-use OTP consumption (`rpc_consume_otp`), owner shop provisioning (`rpc_register_shop_owner`), password setup tracking (`rpc_record_password_setup`), and staff invitation acceptance (`rpc_accept_staff_invite`) execute inside existing PostgreSQL RPCs.
- **No `otp_id` Sequential Hijacking:** `verify-otp` issues a short-lived **HMAC-SHA256 verification proof token** (`verificationToken`) binding `otpId`, `mobileNumber`, `purpose`, optional `invitationId`, and `exp`. Step-3 functions (`complete-account-setup`, `accept-staff-invitation`) verify both the HMAC proof and single-use DB consumption (`rpc_consume_otp`).
- **Compensating Rollback:** If `rpc_register_shop_owner` or `rpc_accept_staff_invite` fails after `auth.admin.createUser(...)`, the Edge Function immediately calls `auth.admin.deleteUser(...)` so failed onboarding never leaves orphaned `auth.users` records.
- **Existing-Account Protection:** When a mobile number already exists in `public.users`, registering an additional shop or accepting an additional shop's invitation requires proving ownership of that existing account via either an active Bearer session JWT (`auth.getUser`) or valid existing account password (`signInWithPassword`), preventing transient SIM access alone from silently attaching shops without verifying the existing account.
- **Strict `service_role` Isolation:** `SUPABASE_SERVICE_ROLE_KEY`, `OTP_PROOF_SECRET`, and `SMS_*` gateway secrets live strictly inside Edge Function environment secrets—never in `src/`, `.env.local`, or `VITE_*` browser variables.

---

## 2. Edge Functions Implemented

| Function | Endpoint (`POST`) | Purpose | Backing PostgreSQL RPCs |
|---|---|---|---|
| [request-otp](file:///home/abubakar/meramot/supabase/functions/request-otp/index.ts) | `/functions/v1/request-otp` | Validates mobile, purpose (`owner_registration`, `staff_invitation`, `password_reset`), account/invite eligibility, stores bcrypt-hashed 6-digit OTP, dispatches SMS | `rpc_request_otp` |
| [verify-otp](file:///home/abubakar/meramot/supabase/functions/verify-otp/index.ts) | `/functions/v1/verify-otp` | Verifies OTP code via DB row lock (`FOR UPDATE`), tracks failed attempts, returns signed `verificationToken`, `accountExists`, and `requiresPasswordSetup` | `rpc_verify_otp` |
| [complete-account-setup](file:///home/abubakar/meramot/supabase/functions/complete-account-setup/index.ts) | `/functions/v1/complete-account-setup` | Handles `owner_registration` (new user creation or verified existing user) and `password_reset` (Forgot Password + Super-Admin initial password setup) | `rpc_register_shop_owner`, `rpc_record_password_setup` |
| [accept-staff-invitation](file:///home/abubakar/meramot/supabase/functions/accept-staff-invitation/index.ts) | `/functions/v1/accept-staff-invitation` | Validates pending unexpired `staff_invitations`, verifies proof token, provisions auth user or verifies existing user, assigns shop role & `can_collect_payment` | `rpc_accept_staff_invite`, `rpc_record_password_setup` |

### Phone Login & GoTrue Configuration Note
- GoTrue (`supabase/config.jsonc`) enables `auth.sms.enabled = true`, `auth.sms.enable_confirmations = true`, and `auth.minimum_password_length = 8` so `signInWithPassword({ phone: "+8801XXXXXXXXX", password })` works while unverified direct `auth.signUp({ phone })` calls cannot obtain an active verified session.
- **Local GoTrue caveat:** Supabase CLI `3.8.0` disables phone login (`WARN: no SMS provider is enabled`) unless a provider block is toggled under `auth.sms`. Local `config.jsonc` sets `auth.sms.twilio.enabled = true` with dummy `local_unused` strings solely to keep GoTrue's phone+password sign-in route enabled without configuring any paid SMS service; all ServiceBondhu OTPs are generated and delivered through our custom Edge Functions + `smsAdapter.ts`.

---

## 3. Provider-Independent SMS Delivery Adapter

Implemented in [smsAdapter.ts](file:///home/abubakar/meramot/supabase/functions/_shared/smsAdapter.ts):

- **Adapter Interface (`SmsProviderAdapter`):** Accepts `{ toLocalMobile, toE164, otpCode, purpose, ttlMinutes, correlationId }` and returns `{ delivered, provider, messageId }`.
- **`SMS_PROVIDER=console` (Default Local Mode):**
  - Simulates SMS delivery without calling any external provider.
  - Logs only masked phone (`017****0101`), `correlationId`, `purpose`, and `ttlMinutes` — **never logs raw OTP codes** and **never returns OTP values in HTTP responses**.
  - Fails closed (`SmsDeliveryError`) if `DENO_DEPLOYMENT_ID` or `APP_ENV=production` is detected.
- **`SMS_PROVIDER=webhook` / `SMS_PROVIDER=generic_http`:**
  - Sends an HTTP POST JSON payload (`correlationId`, `senderId`, `to`, `localMobile`, `purpose`, `ttlMinutes`, `message`) to `SMS_GATEWAY_URL` with configurable header (`SMS_GATEWAY_AUTH_HEADER`, `SMS_GATEWAY_AUTH_SCHEME`, `SMS_GATEWAY_API_KEY`, `SMS_WEBHOOK_SECRET`, `SMS_TIMEOUT_MS`).
  - Allows plugging in any Bangladeshi or global SMS aggregator (or a thin relay/Edge adapter if an aggregator requires custom query params/form encoding) without rewriting authentication flows.

### Safe Local Testing Strategy
1. For smoke requests without OTP verification, keep default `SMS_PROVIDER=console` (safe masked logging).
2. For end-to-end OTP verification testing, run `npm run test:auth-e2e` against `supabase functions serve --no-verify-jwt --env-file ...` with `SMS_PROVIDER=webhook` pointing to an ephemeral in-process test sink (`http://10.0.3.1:54399/sms`). The HTTP response from `request-otp` never contains the OTP; the test sink receives the SMS text just like a user handset and feeds the code into `verify-otp`.

---

## 4. Missing Decisions / Production Prerequisites (Documented, Not Guessed)

1. **Production SMS Aggregator Selection:** An official Bangladeshi/international SMS provider (e.g., SSLWireless, Infobip, Twilio, etc.) and its exact HTTP payload contract/sender ID approval must be selected before deploying `request-otp` to production. If the chosen provider requires non-JSON form/query params, wrap it in a thin HTTP relay or extend `smsAdapter.ts`.
2. **Production Secrets (`supabase secrets set`):** Configure `OTP_PROOF_SECRET` (>= 32 random chars), `SMS_PROVIDER=generic_http`, `SMS_GATEWAY_URL`, `SMS_GATEWAY_API_KEY`, `SMS_SENDER_ID`, and production `ALLOWED_ORIGINS` before deploying Edge Functions.
3. **Auth Login Lockout Hook / Edge Wrapper:** `public.users` defines `failed_login_attempts` and `locked_until` columns (cleared by `rpc_record_password_setup`), while direct `signInWithPassword` relies on Supabase Auth rate limits unless a future password-login Edge proxy or GoTrue hook increments `failed_login_attempts`.
4. **Frontend Auth UI & Safe Demo Transition (Phase 3B):**
   - Implemented under [src/features/auth/](file:///home/abubakar/meramot/src/features/auth) and [authApi.ts](file:///home/abubakar/meramot/src/services/authApi.ts) supporting Bengali (`bn`, default) and English (`en`) UI screens:
     - `/login` (`LoginForm`), `/register` (`RegisterShopFlow`), `/forgot-password` / `?setup=initial` (`ForgotPasswordFlow`), `/accept-invite` (`AcceptInviteFlow`), and `ShopSelectorScreen` (`rpc_get_my_shops()`).
   - **Token & Credential Hygiene:** Passwords, OTP codes, and short-lived HMAC `verificationToken` proofs live strictly in React memory (`useState`) and are never written to `localStorage` or `sessionStorage`. Supabase session management and `signOut()` are delegated to `@supabase/supabase-js` using only public env vars.
   - **Safe Workspace Transition:** When `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are not configured, the app opens the existing mock-data Demo Workspace safely by default while exposing an explicit **Sign In / Account** switch (and `/login`, `/register`, `/forgot-password`, `/accept-invite` routes). When live Supabase env vars are configured, unauthenticated visits open the Auth screens first and enforce `rpc_get_my_shops()` membership resolution after sign-in.
