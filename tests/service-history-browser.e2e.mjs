import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const require = createRequire(new URL('../package.json', import.meta.url));
const { createClient } = require('@supabase/supabase-js');

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);
const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const DB_CONTAINER = 'supabase_db_meramot';
const VITE_PORT = 5181;
const APP_URL = `http://127.0.0.1:${VITE_PORT}`;

const TEST_PASSWORD = 'BrowserHist#2026!';
const TS = Date.now().toString().slice(-5);
const SHOP_ID = `aaaaaaaa-3333-4aaa-8aaa-0000000${TS}`;
const OWNER = { phone: `+880197${TS}11`, local: `0197${TS}11`, name: 'Browser Hist Owner' };
const TECH = { phone: `+880198${TS}22`, local: `0198${TS}22`, name: 'Browser Hist Tech' };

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

async function run() {
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let viteProc = null;
  let browser = null;

  try {
    const ownerRes = await admin.auth.admin.createUser({
      phone: OWNER.phone,
      password: TEST_PASSWORD,
      phone_confirm: true,
      user_metadata: { full_name: OWNER.name },
    });
    if (ownerRes.error || !ownerRes.data?.user) throw ownerRes.error;
    createdUserIds.push(ownerRes.data.user.id);

    const techRes = await admin.auth.admin.createUser({
      phone: TECH.phone,
      password: TEST_PASSWORD,
      phone_confirm: true,
      user_metadata: { full_name: TECH.name },
    });
    if (techRes.error || !techRes.data?.user) throw techRes.error;
    createdUserIds.push(techRes.data.user.id);

    const ownerUserId = ownerRes.data.user.id;
    const techUserId = techRes.data.user.id;
    const memberOwnerId = `11111111-3333-4aaa-8aaa-0000001${TS}`;
    const memberTechId = `22222222-3333-4aaa-8aaa-0000002${TS}`;

    psqlExec(`
      INSERT INTO public.users (id, mobile_number, full_name, status, password_set_at)
      VALUES
        ('${ownerUserId}', '${OWNER.local}', '${OWNER.name}', 'active', now()),
        ('${techUserId}', '${TECH.local}', '${TECH.name}', 'active', now());

      INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
      VALUES
        ('${SHOP_ID}', 'Dhaka Browser Hist Shop', '${OWNER.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerUserId}');

      INSERT INTO public.organization_counters (organization_id, last_job_sequence)
      VALUES ('${SHOP_ID}', 0);

      INSERT INTO public.organization_members (id, organization_id, user_id, role, status, can_collect_payment, display_name, specialization)
      VALUES
        ('${memberOwnerId}', '${SHOP_ID}', '${ownerUserId}', 'owner', 'active', false, '${OWNER.name}', NULL),
        ('${memberTechId}', '${SHOP_ID}', '${techUserId}', 'technician', 'active', false, '${TECH.name}', ARRAY['AC']);
    `);

    const anon = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const ownerAuth = await anon.auth.signInWithPassword({
      phone: OWNER.phone,
      password: TEST_PASSWORD,
    });
    if (ownerAuth.error || !ownerAuth.data.session) throw ownerAuth.error;
    const ownerClient = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${ownerAuth.data.session.access_token}` } },
    });

    // Seed Customer, Appliance & Jobs through verified API modules
    const ssrVite = await createServer({
      server: { middlewareMode: true, watch: null },
      appType: 'custom',
      logLevel: 'silent',
    });
    try {
      const { createShopCustomer } = await ssrVite.ssrLoadModule(
        '/src/features/customers/services/customersApi.ts'
      );
      const { createShopAppliance } = await ssrVite.ssrLoadModule(
        '/src/features/appliances/services/appliancesApi.ts'
      );
      const { createShopServiceJob } = await ssrVite.ssrLoadModule(
        '/src/features/service-jobs/services/serviceJobsApi.ts'
      );
      const { upsertShopJobBill } = await ssrVite.ssrLoadModule(
        '/src/features/billing/services/billingApi.ts'
      );

      const cust = await createShopCustomer(
        SHOP_ID,
        {
          name: 'Karim Browser Customer',
          phone: `0188${TS}01`,
          alternativePhone: '',
          address: 'Road 5, Dhanmondi',
          area: 'Dhanmondi',
          notes: '',
        },
        ownerClient
      );
      const appId = await createShopAppliance(
        SHOP_ID,
        {
          customerId: cust.customerId,
          applianceType: 'AC',
          brand: 'Gree',
          model: 'GS-BRW-1',
          serialNumber: 'SER-BRW-1',
          purchaseDate: '2025-05-01',
          installationDate: '2025-05-02',
          warrantyStartDate: '2025-05-02',
          warrantyExpiryDate: '2027-05-02',
          installationAddress: 'Dhanmondi',
          notes: '',
        },
        ownerClient
      );

      const job1 = await createShopServiceJob(
        SHOP_ID,
        {
          customerId: cust.customerId,
          applianceId: appId,
          serviceType: 'Repair',
          issueSummary: 'Browser Owner Only Job',
          priority: 'Normal',
          scheduledDate: '2026-12-10',
          scheduledTime: '10:00',
          primaryTechnicianId: '',
          supportingTechnicianIds: [],
          estimatedCharge: '',
          notes: '',
        },
        ownerClient
      );
      await upsertShopJobBill(
        SHOP_ID,
        { jobId: job1.jobId, billType: 'simple', totalAmount: 2200 },
        ownerClient
      );

      await createShopServiceJob(
        SHOP_ID,
        {
          customerId: cust.customerId,
          applianceId: appId,
          serviceType: 'Checkup',
          issueSummary: 'Browser Assigned Tech Checkup',
          priority: 'Urgent',
          scheduledDate: '2026-12-22',
          scheduledTime: '15:00',
          primaryTechnicianId: memberTechId,
          supportingTechnicianIds: [],
          estimatedCharge: '',
          notes: 'Check cooling coil pressure.',
        },
        ownerClient
      );
    } finally {
      await ssrVite.close();
    }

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

    // 1. Owner Login (BN default) -> Service History -> filters -> Drawer -> Navigation -> EN toggle -> Mobile
    await page.goto(APP_URL, { waitUntil: 'networkidle' });
    await page.getByLabel(/মোবাইল নম্বর/).fill(OWNER.local);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    await page.getByRole('button', { name: 'সার্ভিস ইতিহাস' }).waitFor({ state: 'visible', timeout: 15000 });

    await page.getByRole('button', { name: 'সার্ভিস ইতিহাস' }).click();
    await page.getByText('Browser Assigned Tech Checkup').first().waitFor({ state: 'visible', timeout: 10000 });

    assert.equal(await page.getByText('লাইভ ডাটা', { exact: true }).first().isVisible(), true);
    assert.equal(await page.getByText(/Dhaka Browser Hist Shop/).first().isVisible(), true);
    assert.equal(await page.getByText('ডেমো ডেটা', { exact: true }).count(), 0);
    const bodyTextBn = await page.locator('main').innerText();
    assert.ok(bodyTextBn.indexOf('Browser Assigned Tech Checkup') < bodyTextBn.indexOf('Browser Owner Only Job'));

    // Filter + Clear filters
    await page.getByPlaceholder(/জব নম্বর/).fill('Browser Owner Only Job');
    assert.equal(await page.getByText('Browser Owner Only Job').first().isVisible(), true);
    assert.equal(await page.getByText('Browser Assigned Tech Checkup').count(), 0);
    await page.getByRole('button', { name: 'ফিল্টার মুছুন' }).click();
    assert.equal(await page.getByText('Browser Assigned Tech Checkup').first().isVisible(), true);

    // Drawer + Navigation to Service Job
    await page.getByRole('button', { name: /অডিট ইতিহাস দেখুন/ }).first().click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    assert.equal(await page.getByText('অবস্থা ও অ্যাসাইনমেন্ট অডিট তালিকা').isVisible(), true);
    assert.equal(await page.getByText('আর্থিক সারসংক্ষেপ').isVisible(), true);
    await page.getByRole('button', { name: 'সার্ভিস জব খুলুন' }).click();
    await page.getByRole('heading', { name: 'সার্ভিস জব' }).first().waitFor({ state: 'visible' });
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'বন্ধ করুন' }).last().click();

    // Switch BN -> EN & Mobile viewport (375x812)
    await page.getByRole('button', { name: 'সেটিংস' }).click();
    await page.getByRole('button', { name: 'English' }).first().click();
    await page.getByRole('button', { name: 'Service History' }).click();
    await page.getByText('Synced', { exact: true }).first().waitFor({ state: 'visible' });
    assert.equal(await page.getByText('Karim Browser Customer').first().isVisible(), true);

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    assert.equal(desktopOverflow, 0);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    assert.equal(mobileOverflow, 0);
    assert.equal(await page.getByRole('button', { name: 'Audit Timeline' }).first().isVisible(), true);

    // 2. Sign Out -> Log in as Technician -> verify Technician scoping & financial hiding
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Sign Out' }).first().click();
    await page.getByRole('heading', { name: 'Sign in to ServiceBondhu' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'বাংলা' }).click();

    await page.getByLabel(/মোবাইল নম্বর/).fill(TECH.local);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    await page.getByRole('button', { name: 'সার্ভিস ইতিহাস' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.getByRole('button', { name: 'সার্ভিস ইতিহাস' }).click();

    await page.getByText('Browser Assigned Tech Checkup').first().waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.getByText('Browser Owner Only Job').count(), 0);
    const techMainText = await page.locator('main').innerText();
    assert.equal(techMainText.includes('৳'), false);
    assert.ok(techMainText.includes('শুধুমাত্র আপনার নির্ধারিত জবগুলোর ইতিহাস'));

    await page.getByRole('button', { name: /অডিট ইতিহাস দেখুন/ }).first().click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    const techDrawerText = await page.getByRole('dialog').innerText();
    assert.ok(techDrawerText.includes('টেকনিশিয়ানদের জন্য বিল ও পেমেন্ট তথ্য সীমাবদ্ধ'));
    assert.ok(techDrawerText.includes('টেকনিশিয়ান অ্যাসাইনমেন্ট পরিবর্তন ইতিহাস শুধুমাত্র মালিক ও ম্যানেজারের জন্য সীমাবদ্ধ'));
    assert.equal(techDrawerText.includes('৳'), false);

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    console.log('[PASS] Real Chrome browser verification passed for Owner (BN/EN, Desktop/Mobile) & Technician RLS in Live Mode!');
    await context.close();
  } finally {
    if (browser) await browser.close();
    if (viteProc) viteProc.kill('SIGTERM');

    try {
      psqlExec(`
        BEGIN;
        ALTER TABLE public.payments DISABLE TRIGGER trg_payments_prevent_hard_delete;
        ALTER TABLE public.job_bills DISABLE TRIGGER trg_job_bills_prevent_hard_delete;
        ALTER TABLE public.service_jobs DISABLE TRIGGER trg_service_jobs_prevent_hard_delete;
        ALTER TABLE public.appliances DISABLE TRIGGER trg_appliances_prevent_hard_delete;
        ALTER TABLE public.customers DISABLE TRIGGER trg_customers_prevent_hard_delete;
        ALTER TABLE public.job_technician_history DISABLE TRIGGER trg_job_technician_history_immutable;
        ALTER TABLE public.job_status_history DISABLE TRIGGER trg_job_status_history_immutable;
        ALTER TABLE public.job_work_notes DISABLE TRIGGER trg_job_work_notes_immutable;
        ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
        ALTER TABLE public.organization_counters DISABLE TRIGGER trg_organization_counters_prevent_hard_delete;
        ALTER TABLE public.organization_members DISABLE TRIGGER trg_organization_members_prevent_hard_delete;
        ALTER TABLE public.organizations DISABLE TRIGGER trg_organizations_prevent_hard_delete;
        ALTER TABLE public.users DISABLE TRIGGER trg_users_prevent_hard_delete;

        DELETE FROM public.payments WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.job_bills WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.job_work_notes WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.job_technician_history WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.job_status_history WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.job_technicians WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.service_jobs WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.appliances WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.customers WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.audit_logs WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.organization_counters WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.organization_members WHERE organization_id = '${SHOP_ID}';
        DELETE FROM public.organizations WHERE id = '${SHOP_ID}';
        DELETE FROM public.users WHERE id IN (${createdUserIds.map((id) => `'${id}'`).join(', ') || "'00000000-0000-0000-0000-000000000000'"});

        ALTER TABLE public.payments ENABLE TRIGGER trg_payments_prevent_hard_delete;
        ALTER TABLE public.job_bills ENABLE TRIGGER trg_job_bills_prevent_hard_delete;
        ALTER TABLE public.service_jobs ENABLE TRIGGER trg_service_jobs_prevent_hard_delete;
        ALTER TABLE public.appliances ENABLE TRIGGER trg_appliances_prevent_hard_delete;
        ALTER TABLE public.customers ENABLE TRIGGER trg_customers_prevent_hard_delete;
        ALTER TABLE public.job_technician_history ENABLE TRIGGER trg_job_technician_history_immutable;
        ALTER TABLE public.job_status_history ENABLE TRIGGER trg_job_status_history_immutable;
        ALTER TABLE public.job_work_notes ENABLE TRIGGER trg_job_work_notes_immutable;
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
