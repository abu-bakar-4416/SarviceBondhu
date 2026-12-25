import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const require = createRequire(new URL('../package.json', import.meta.url));
const { createClient } = require('@supabase/supabase-js');

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);
const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const DB_CONTAINER = 'supabase_db_meramot';
const VITE_PORT = 5182;
const APP_URL = `http://127.0.0.1:${VITE_PORT}`;

const TEST_PASSWORD = 'BrowserSet#2026!';
const TS = Date.now().toString().slice(-5);
const SHOP_ID = `aaaaaaaa-1111-4aaa-8aaa-0000000${TS}`;
const OWNER = { phone: `+880131${TS}11`, local: `0131${TS}11`, name: 'Browser Set Owner' };
const MANAGER = { phone: `+880132${TS}22`, local: `0132${TS}22`, name: 'Browser Set Manager' };
const TECH = { phone: `+880133${TS}33`, local: `0133${TS}33`, name: 'Browser Set Tech' };
const ADMIN = { phone: `+880134${TS}44`, local: `0134${TS}44`, name: 'Platform Admin Browser' };

const createdUserIds = [];

function psqlExec(sql) {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      DB_CONTAINER,
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-tA',
      '-U',
      'postgres',
      '-d',
      'postgres',
    ],
    { input: sql, encoding: 'utf8' }
  ).trim();
}

async function waitForHttpReady(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startViteWithEnv(port, extraEnv) {
  const viteBin = path.join(ROOT_DIR, 'node_modules/vite/bin/vite.js');
  return spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: ROOT_DIR,
      env: { ...process.env, ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
}

async function createSeedUser(admin, spec, isSuperAdmin = false) {
  const res = await admin.auth.admin.createUser({
    phone: spec.phone,
    password: TEST_PASSWORD,
    phone_confirm: true,
    user_metadata: { full_name: spec.name },
  });
  if (res.error || !res.data?.user) throw res.error;
  createdUserIds.push(res.data.user.id);

  psqlExec(`
    INSERT INTO public.users (id, mobile_number, full_name, status, password_set_at, is_platform_super_admin)
    VALUES ('${res.data.user.id}', '${spec.local}', '${spec.name}', 'active', now(), ${isSuperAdmin ? 'true' : 'false'});
  `);
  return res.data.user.id;
}

async function run() {
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let viteProc = null;
  let browser = null;

  try {
    const ownerUid = await createSeedUser(admin, OWNER);
    const managerUid = await createSeedUser(admin, MANAGER);
    const techUid = await createSeedUser(admin, TECH);
    await createSeedUser(admin, ADMIN, true);

    const mOwnerId = `11111111-1111-4aaa-8aaa-0000001${TS}`;
    const mManagerId = `22222222-1111-4aaa-8aaa-0000002${TS}`;
    const mTechId = `33333333-1111-4aaa-8aaa-0000003${TS}`;

    psqlExec(`
      INSERT INTO public.organizations (id, name, phone, area, address, invoice_footer_note, status, created_via, created_by_user_id)
      VALUES
        ('${SHOP_ID}', 'Old Dhaka Cooling Store', '${OWNER.local}', 'Dhanmondi', 'Road 3, Dhanmondi', 'Initial Note', 'active', 'self_registration', '${ownerUid}');

      INSERT INTO public.organization_counters (organization_id, last_job_sequence)
      VALUES ('${SHOP_ID}', 0);

      INSERT INTO public.organization_members (id, organization_id, user_id, role, status, can_collect_payment, display_name, specialization)
      VALUES
        ('${mOwnerId}', '${SHOP_ID}', '${ownerUid}', 'owner', 'active', false, '${OWNER.name}', NULL),
        ('${mManagerId}', '${SHOP_ID}', '${managerUid}', 'manager', 'active', false, '${MANAGER.name}', NULL),
        ('${mTechId}', '${SHOP_ID}', '${techUid}', 'technician', 'active', false, '${TECH.name}', ARRAY['AC']);
    `);

    // Seed pending Super Admin support request via real RPC
    const anon = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const saSignIn = await anon.auth.signInWithPassword({
      phone: ADMIN.phone,
      password: TEST_PASSWORD,
    });
    if (saSignIn.error || !saSignIn.data.session) throw saSignIn.error;
    const saClient = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${saSignIn.data.session.access_token}` } },
    });
    const { error: reqErr } = await saClient.rpc('rpc_request_support_access', {
      p_organization_id: SHOP_ID,
      p_reason: 'Inspect invoice rounding query',
    });
    if (reqErr) throw reqErr;

    viteProc = startViteWithEnv(VITE_PORT, {
      VITE_SUPABASE_URL: SUPABASE_URL,
      VITE_SUPABASE_ANON_KEY: ANON_KEY,
    });
    await waitForHttpReady(APP_URL);

    browser = await chromium.launch({
      executablePath: '/opt/google/chrome/google-chrome',
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const pageErrors = [];
    const consoleErrors = [];
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    // 1. Owner logs in (BN default) -> Settings -> Business Profile -> Save -> Reload -> Dashboard Header sync
    await page.goto(APP_URL, { waitUntil: 'networkidle' });
    await page.getByLabel(/মোবাইল নম্বর/).fill(OWNER.local);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    await page.getByRole('button', { name: 'সেটিংস' }).waitFor({ state: 'visible', timeout: 15000 });

    await page.getByRole('button', { name: 'সেটিংস' }).click();
    await page.getByText('লাইভ ডাটা', { exact: true }).first().waitFor({ state: 'visible' });
    assert.equal(await page.getByText('ডেমো ডেটা', { exact: true }).count(), 0);

    // Unsupported email & cityLabel omitted in Live Mode
    assert.equal(await page.getByLabel(/ইমেইল/).count(), 0);

    // Update Business Profile & save
    await page.getByLabel(/দোকান \/ প্রতিষ্ঠানের নাম/).fill('Gulshan Elite Cooling Care');
    await page.getByLabel(/ইনভয়েস ফুটার/).fill('Updated 2026 Service Warranty');
    await page.getByRole('button', { name: 'দোকানের তথ্য সেভ করুন' }).click();
    await page.getByText(/Gulshan Elite Cooling Care/).first().waitFor({ state: 'visible' });
    await page.getByRole('status').filter({ hasText: 'Gulshan Elite Cooling Care' }).waitFor({ state: 'visible' });

    // Reload page -> verify persisted Business Profile & Dashboard Header sync
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'ড্যাশবোর্ড' }).waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await page.getByText(/Gulshan Elite Cooling Care/).first().isVisible(), true);

    // 2. Owner checks User Management tab & toggles Technician payment permission
    await page.getByRole('button', { name: 'সেটিংস' }).click();
    await page.getByRole('tab', { name: /টিম ও ব্যবহারকারী/ }).click();
    await page.getByText(TECH.name).first().waitFor({ state: 'visible' });
    await page.getByRole('row').filter({ hasText: TECH.name }).getByRole('button', { name: /বিস্তারিত/ }).click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'সংগ্রহের অনুমতি দিন' }).click();
    await page.getByRole('button', { name: 'বন্ধ করুন' }).last().click();

    // 3. Owner checks Roles & Permissions tab
    await page.getByRole('tab', { name: /রোল ও অনুমতি/ }).click();
    await page.getByText(/লাইভ নিরাপত্তা সক্রিয়/).waitFor({ state: 'visible' });

    // 4. Owner checks Support & Preferences tab -> Approves 1-hr Support -> Revokes -> Tests EN + Mobile 375px
    await page.getByRole('tab', { name: /সাপোর্ট ও পছন্দসমূহ/ }).click();
    await page.getByText('Inspect invoice rounding query').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /সাপোর্ট অ্যাক্সেস অনুমোদন করুন/ }).click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'অনুমোদন নিশ্চিত করুন (১ ঘণ্টা)' }).click();
    await page.getByRole('button', { name: 'সাপোর্ট অ্যাক্সেস এখনই বন্ধ করুন' }).waitFor({ state: 'visible' });

    // Revoke immediately
    await page.getByRole('button', { name: 'সাপোর্ট অ্যাক্সেস এখনই বন্ধ করুন' }).click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'বন্ধ করা নিশ্চিত করুন' }).click();
    await page.getByText('বন্ধ করা হয়েছে').first().waitFor({ state: 'visible' });

    // Switch BN -> EN & test Mobile (375x812) 0 overflow
    await page.getByRole('button', { name: 'English' }).first().click();
    await page.getByRole('heading', { name: 'Settings' }).first().waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);

    // 5. Manager Login -> verifies restricted Business Profile, Staff, and Support tabs
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Sign Out' }).first().click();
    await page.getByRole('heading', { name: 'Sign in to ServiceBondhu' }).waitFor({ state: 'visible' });
    await page.getByLabel(/Mobile Number/).fill(MANAGER.local);
    await page.getByRole('textbox', { name: 'Password' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByRole('button', { name: 'Settings' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.getByRole('button', { name: 'Settings' }).click();

    await page.getByText('Read-Only View: Only the Shop Owner can modify business profile details.').waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Save Business Profile' }).count(), 0);

    await page.getByRole('tab', { name: /User Management/ }).click();
    assert.equal(await page.getByRole('button', { name: '+ Invite Staff' }).count(), 0);

    await page.getByRole('tab', { name: /Support & Preferences/ }).click();
    await page.getByText(/Super Admin support access requests can only be viewed, approved, or revoked by the Shop Owner/).waitFor({ state: 'visible' });

    // 6. Technician Login -> verifies restricted Settings access
    await page.getByRole('button', { name: 'Sign Out' }).first().click();
    await page.getByLabel(/Mobile Number/).fill(TECH.local);
    await page.getByRole('textbox', { name: 'Password' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByRole('button', { name: 'Settings' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('tab', { name: /User Management/ }).click();
    await page.getByText(/As a Technician, you can view only your own profile/).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: '+ Invite Staff' }).count(), 0);

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('[PASS] Real Chrome verification passed for Owner (profile persist + reload + Dashboard sync, staff, support approve/revoke, BN/EN, 1280px/375px), Manager, and Technician!');
    await context.close();
  } finally {
    if (browser) await browser.close();
    if (viteProc) viteProc.kill('SIGTERM');

    try {
      psqlExec(`
        BEGIN;
        ALTER TABLE public.support_access_sessions DISABLE TRIGGER trg_support_sessions_prevent_hard_delete;
        ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
        ALTER TABLE public.organization_counters DISABLE TRIGGER trg_organization_counters_prevent_hard_delete;
        ALTER TABLE public.organization_members DISABLE TRIGGER trg_organization_members_prevent_hard_delete;
        ALTER TABLE public.organizations DISABLE TRIGGER trg_organizations_prevent_hard_delete;
        ALTER TABLE public.users DISABLE TRIGGER trg_users_prevent_hard_delete;

        DELETE FROM public.audit_logs WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.support_access_sessions WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.organization_counters WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.organization_members WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.organizations WHERE id = '${SHOP_ID}';
        DELETE FROM public.users WHERE id IN (${createdUserIds.map((id) => `'${id}'`).join(', ') || "'00000000-0000-0000-0000-000000000000'"});

        ALTER TABLE public.support_access_sessions ENABLE TRIGGER trg_support_sessions_prevent_hard_delete;
        ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;
        ALTER TABLE public.organization_counters ENABLE TRIGGER trg_organization_counters_prevent_hard_delete;
        ALTER TABLE public.organization_members ENABLE TRIGGER trg_organization_members_prevent_hard_delete;
        ALTER TABLE public.organizations ENABLE TRIGGER trg_organizations_prevent_hard_delete;
        ALTER TABLE public.users ENABLE TRIGGER trg_users_prevent_hard_delete;
        COMMIT;
      `);
    } catch (cleanupErr) {
      console.error('Cleanup error:', cleanupErr);
    }

    for (const uid of createdUserIds) {
      try {
        await admin.auth.admin.deleteUser(uid);
      } catch (e) {
        console.error('Auth delete error:', e);
      }
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
