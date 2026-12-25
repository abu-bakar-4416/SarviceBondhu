# ServiceBondhu — Supabase Setup Guide

> **Client Configuration:** [supabaseClient.ts](file:///home/abubakar/meramot/src/services/supabaseClient.ts)  
> **TypeScript Types:** [database.types.ts](file:///home/abubakar/meramot/src/types/database.types.ts)  
> **Environment Template:** [.env.example](file:///home/abubakar/meramot/.env.example)  
> **Production Deployment Guide:** [DEPLOYMENT_GUIDE.md](file:///home/abubakar/meramot/docs/DEPLOYMENT_GUIDE.md) for production secrets, Edge Function deployment, hosting, backups, and smoke verification.

---

## 1. Prerequisites

- **Node.js** `20+` / `22+` and **npm**
- **Supabase CLI** (for local Postgres/Studio or linking a remote project): https://supabase.com/docs/guides/cli
- **Docker** (required if running local `supabase start`)

---

## 2. Environment Variables Configuration

1. Copy the example environment template in the project root:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in your Supabase project values in `.env.local`:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
   ```
3. **Security Rules:**
   - `.env.local` is excluded from Git via [.gitignore](file:///home/abubakar/meramot/.gitignore). Never commit real keys.
   - **Never** place `SUPABASE_SERVICE_ROLE_KEY` or any secret key in `.env.local` or any `VITE_*` variable; Vite bundles all `VITE_*` variables into public browser assets.
   - Leave `.env.local` unconfigured if you only want to run the existing mock-data frontend preview (`isSupabaseConfigured` evaluates to `false` safely).

---

## 3. Running SQL Migrations (`supabase/migrations/`)

The repository contains 12 ordered migrations (`0001` through `0012`) in `supabase/migrations/`:

### Option A: Local Supabase Development
```bash
npx supabase init    # Only if supabase/config.toml / supabase/config.jsonc has not been initialized yet
npx supabase start   # Starts local Postgres, Auth, and PostgREST (or add --exclude to skip unused containers)
npx supabase db reset --yes  # Applies migrations 0001..0012 cleanly from scratch
```

> **Installed CLI in this repo:** `supabase` CLI (`3.8.0`) is installed as a project devDependency (`./node_modules/.bin/supabase`) and initialized with [supabase/config.jsonc](file:///home/abubakar/meramot/supabase/config.jsonc) targeting PostgreSQL `17`. When Docker is active and `/var/run/docker.sock` is accessible, the core local stack (including `edge-runtime`) can be started via:
> ```bash
> ./node_modules/.bin/supabase start --exclude logflare,vector,imgproxy,realtime,storage-api,mailpit,studio,postgres-meta,supavisor
> ```

### Option B: Remote Supabase Project
```bash
supabase link --project-ref <your-project-ref>
supabase db push     # Pushes migrations 0001..0012 to the linked project
```

### Post-Migration Checklist
1. Confirm all 21 tables and `v_job_financial_summary` exist in `public`.
2. Verify `private` schema is **not** added to PostgREST `db_schemas` (only `public` and `graphql_public` should be exposed).
3. Regenerate strict TypeScript types against your live schema if you extend any tables later:
   ```bash
   supabase gen types typescript --local > src/types/database.types.ts
   ```

---

## 4. Verifying Frontend Integration

Run the standard TypeScript and Vite production checks:
```bash
npm run typecheck
npm run build
npm run dev
```

In code, import from [src/services/index.ts](file:///home/abubakar/meramot/src/services/index.ts):
- `isSupabaseConfigured` — safely checks whether public Supabase env vars are set.
- `supabase` — `SupabaseClient<Database> | null` (typed with [database.types.ts](file:///home/abubakar/meramot/src/types/database.types.ts)).
- `getSupabaseClient()` — throws an explicit setup message if called before `.env.local` is configured.

---

## 5. Authentication Edge Functions & Backend Tests (Phase 2)

Server-only Edge Functions live under [supabase/functions/](file:///home/abubakar/meramot/supabase/functions) (`request-otp`, `verify-otp`, `complete-account-setup`, `accept-staff-invitation`):

1. Configure server-only Edge secrets using [supabase/functions/.env.example](file:///home/abubakar/meramot/supabase/functions/.env.example) as reference (`supabase secrets set ...` in production, or `--env-file` locally; never place `SUPABASE_SERVICE_ROLE_KEY`, `OTP_PROOF_SECRET`, or `SMS_*` in `.env.local` or `VITE_*`).
2. Run unit, i18n, and Auth UI tests:
   ```bash
   npm run test:i18n
   npm run test:auth-ui
   npm run test:auth-unit
   ```
3. Run end-to-end tests against local Supabase (`127.0.0.1:54321`) served with an ephemeral webhook SMS sink (`SMS_PROVIDER=webhook` pointing to `http://10.0.3.1:54399/sms`):
   ```bash
   npx supabase functions serve --no-verify-jwt --env-file <local-test-env>
   npm run test:auth-e2e
   ```
4. See [AUTH_BACKEND.md](file:///home/abubakar/meramot/docs/AUTH_BACKEND.md) for endpoint payloads, HMAC OTP proof verification, Auth UI workspace transition, and SMS gateway adapter details.
