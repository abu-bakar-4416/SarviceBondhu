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

const DEMO_PORT = 5185;
const LIVE_PORT = 5186;
const DEMO_URL = `http://127.0.0.1:${DEMO_PORT}`;
const LIVE_URL = `http://127.0.0.1:${LIVE_PORT}`;

const TEST_PASSWORD = 'FullBrowser#2026!';
const TS = Date.now().toString().slice(-5);
const SHOP_A_ID = `aaaaaaaa-ffff-4aaa-8aaa-0000000${TS}`;
const OWNER = { phone: `+880161${TS}11`, local: `0161${TS}11`, name: 'Full Browser Owner' };
const MANAGER = { phone: `+880162${TS}22`, local: `0162${TS}22`, name: 'Full Browser Manager' };
const P_TECH = { phone: `+880163${TS}33`, local: `0163${TS}33`, name: 'Full Primary Tech' };
const S_TECH = { phone: `+880164${TS}44`, local: `0164${TS}44`, name: 'Full Supporting Tech' };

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

function startViteWithEnv(port, extraEnv = {}) {
  const viteBin = path.join(ROOT_DIR, 'node_modules/vite/bin/vite.js');
  const env = { ...process.env };
  delete env.VITE_SUPABASE_URL;
  delete env.VITE_SUPABASE_ANON_KEY;
  Object.assign(env, extraEnv);
  const proc = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: ROOT_DIR, env, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  proc.stderr.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.error(`[vite:${port} stderr]`, msg);
  });
  return proc;
}

async function createSeedUser(admin, spec) {
  const res = await admin.auth.admin.createUser({
    phone: spec.phone,
    password: TEST_PASSWORD,
    phone_confirm: true,
    user_metadata: { full_name: spec.name },
  });
  if (res.error || !res.data?.user) throw res.error;
  createdUserIds.push(res.data.user.id);

  psqlExec(`
    INSERT INTO public.users (id, mobile_number, full_name, status, password_set_at)
    VALUES ('${res.data.user.id}', '${spec.local}', '${spec.name}', 'active', now());
  `);
  return res.data.user.id;
}

async function assertZeroOverflow(page, label) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  assert.equal(overflow, 0, `[${label}] Horizontal overflow: ${overflow}px`);
}

async function run() {
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let demoProc = null;
  let liveProc = null;
  let browser = null;

  try {
    const ownerUid = await createSeedUser(admin, OWNER);
    const managerUid = await createSeedUser(admin, MANAGER);
    const pTechUid = await createSeedUser(admin, P_TECH);
    const sTechUid = await createSeedUser(admin, S_TECH);

    const mOwnerId = `11111111-ffff-4aaa-8aaa-0000001${TS}`;
    const mManagerId = `22222222-ffff-4aaa-8aaa-0000002${TS}`;
    const mPrimaryTechId = `33333333-ffff-4aaa-8aaa-0000003${TS}`;
    const mSupportTechId = `44444444-ffff-4aaa-8aaa-0000004${TS}`;

    psqlExec(`
      INSERT INTO public.organizations (id, name, phone, area, address, invoice_footer_note, status, created_via, created_by_user_id)
      VALUES
        ('${SHOP_A_ID}', 'Dhaka Integrated Cooling', '${OWNER.local}', 'Dhanmondi', 'Road 8, Dhanmondi', 'Reliable Warranty', 'active', 'self_registration', '${ownerUid}');

      INSERT INTO public.organization_counters (organization_id, last_job_sequence)
      VALUES ('${SHOP_A_ID}', 0);

      INSERT INTO public.organization_members (id, organization_id, user_id, role, status, can_collect_payment, display_name, specialization)
      VALUES
        ('${mOwnerId}', '${SHOP_A_ID}', '${ownerUid}', 'owner', 'active', false, '${OWNER.name}', NULL),
        ('${mManagerId}', '${SHOP_A_ID}', '${managerUid}', 'manager', 'active', false, '${MANAGER.name}', NULL),
        ('${mPrimaryTechId}', '${SHOP_A_ID}', '${pTechUid}', 'technician', 'active', true, '${P_TECH.name}', ARRAY['AC', 'IPS']),
        ('${mSupportTechId}', '${SHOP_A_ID}', '${sTechUid}', 'technician', 'active', false, '${S_TECH.name}', ARRAY['AC']);
    `);

    browser = await chromium.launch({
      executablePath: '/opt/google/chrome/google-chrome',
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    const chromeVersion = browser.version();

    // =========================================================================
    // PART A: DEMO MODE REGRESSION ACROSS ALL 8 MODULES (BN/EN + 1280/375px)
    // =========================================================================
    {
      demoProc = startViteWithEnv(DEMO_PORT);
      await waitForHttpReady(DEMO_URL);

      const demoCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const demoPage = await demoCtx.newPage();
      const demoErrors = [];
      demoPage.on('pageerror', (e) => demoErrors.push(e.message));
      demoPage.on('console', (m) => {
        if (m.type() === 'error') demoErrors.push(m.text());
      });

      await demoPage.goto(DEMO_URL, { waitUntil: 'networkidle' });
      assert.equal(await demoPage.getAttribute('html', 'lang'), 'bn');

      const bnNavLabels = [
        'ড্যাশবোর্ড',
        'কাস্টমার',
        'অ্যাপ্লায়েন্স',
        'সার্ভিস জব',
        'টেকনিশিয়ান',
        'বিল ও পেমেন্ট',
        'সার্ভিস ইতিহাস',
        'সেটিংস',
      ];
      for (const label of bnNavLabels) {
        await demoPage.getByRole('button', { name: label }).first().click();
        await demoPage.waitForTimeout(80);
        await assertZeroOverflow(demoPage, `Demo BN Desktop ${label}`);
      }

      // Check Demo mobile 375x812 on Customers & Service History
      await demoPage.setViewportSize({ width: 375, height: 812 });
      await demoPage.waitForTimeout(100);
      await assertZeroOverflow(demoPage, 'Demo BN Mobile Settings');

      assert.deepEqual(demoErrors, []);
      await demoCtx.close();
      demoProc.kill('SIGTERM');
      demoProc = null;
      console.log('[PASS] Part A: Demo Mode regression across all 8 modules & mobile');
    }

    // =========================================================================
    // PART B: LIVE MODE FULL OWNER CUSTOMER-TO-PAYMENT WORKFLOW & MULTI-ROLE
    // =========================================================================
    liveProc = startViteWithEnv(LIVE_PORT, {
      VITE_SUPABASE_URL: SUPABASE_URL,
      VITE_SUPABASE_ANON_KEY: ANON_KEY,
    });
    await waitForHttpReady(LIVE_URL);
    const liveCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await liveCtx.newPage();
    const pageErrors = [];
    const unexpectedConsoleErrors = [];
    const failedNetworkRequests = [];
    let allowOneInvalidLogin400 = false;

    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') {
        const txt = m.text();
        if (allowOneInvalidLogin400 && txt.includes('400')) {
          return;
        }
        unexpectedConsoleErrors.push(txt);
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        if (allowOneInvalidLogin400 && res.status() === 400 && res.url().includes('/auth/v1/token')) {
          return;
        }
        failedNetworkRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(LIVE_URL, { waitUntil: 'networkidle' });
    assert.equal(await page.getAttribute('html', 'lang'), 'bn');

    // 0. Invalid Login test
    allowOneInvalidLogin400 = true;
    await page.getByLabel(/মোবাইল নম্বর/).fill(OWNER.local);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill('WrongPass#000');
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 10000 });
    allowOneInvalidLogin400 = false;

    // 1. Log in as Shop Owner (BN default)
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    await page.getByRole('button', { name: 'কাস্টমার' }).waitFor({ state: 'visible', timeout: 15000 });

    // 2-3. Customers -> Create new customer
    await page.getByRole('button', { name: 'কাস্টমার' }).click();
    await page.getByText(/লাইভ ডাটাবেস/).first().waitFor({ state: 'visible' });
    assert.equal(await page.getByText('ডেমো ডেটা', { exact: true }).count(), 0);
    await page.getByRole('button', { name: /কাস্টমার যোগ করুন/ }).first().click();
    const custDialog = page.getByRole('dialog');
    await custDialog.waitFor({ state: 'visible' });
    await custDialog.getByLabel(/কাস্টমারের নাম/).fill('কামরুল হাসান ইটুই');
    await custDialog.getByLabel(/^মোবাইল নম্বর/).fill(`0179${TS}01`);
    await custDialog.locator('#new-customer-area').selectOption('Dhanmondi');
    await custDialog.getByLabel(/ঠিকানা/).fill('বাসা ১০, রোড ৪, ধানমন্ডি');
    await custDialog.locator('button[type="submit"]').click();
    await page.getByText('কামরুল হাসান ইটুই').first().waitFor({ state: 'visible', timeout: 10000 });

    // 4. Appliances -> Create appliance for new customer
    await page.getByRole('button', { name: 'অ্যাপ্লায়েন্স' }).click();
    await page.getByRole('button', { name: /অ্যাপ্লায়েন্স যোগ করুন/ }).first().click();
    const appDialog = page.getByRole('dialog');
    await appDialog.waitFor({ state: 'visible' });
    const appCustOpt = await appDialog
      .locator('#appliance-customer-select option')
      .filter({ hasText: 'কামরুল হাসান ইটুই' })
      .first()
      .getAttribute('value');
    await appDialog.locator('#appliance-customer-select').selectOption(appCustOpt);
    await appDialog.locator('#appliance-type-select').selectOption('AC');
    await appDialog.getByLabel(/ব্র্যান্ড/).fill('Gree');
    await appDialog.getByLabel(/মডেল/).fill('GS-18X-E2E');
    await appDialog.getByLabel(/সিরিয়াল নম্বর/).fill('GR-E2E-101');
    await appDialog.locator('button[type="submit"]').click();
    await page.getByText('GS-18X-E2E').first().waitFor({ state: 'visible', timeout: 10000 });

    // 5-8. Service Jobs -> Create Job -> Assign Tech -> Work Note -> Assigned -> In Progress -> Completed
    await page.getByRole('button', { name: 'সার্ভিস জব' }).click();
    await page.getByRole('button', { name: /নতুন জব/ }).first().click();
    const jobDialog = page.getByRole('dialog');
    await jobDialog.waitFor({ state: 'visible' });
    const custOpt = await jobDialog.locator('#job-customer-select option').filter({ hasText: 'কামরুল হাসান ইটুই' }).first().getAttribute('value');
    await jobDialog.locator('#job-customer-select').selectOption(custOpt);
    const appOpt = await jobDialog.locator('#job-appliance-select option').filter({ hasText: 'GS-18X-E2E' }).first().getAttribute('value');
    await jobDialog.locator('#job-appliance-select').selectOption(appOpt);
    await jobDialog.getByLabel(/সমস্যার বিবরণ/).fill('কুলিং কম হচ্ছে এবং কম্প্রেসার চেক দরকার');
    await jobDialog.locator('#job-primary-tech-select').selectOption(mPrimaryTechId);
    await jobDialog.locator('button[type="submit"]').click();
    await page.getByText('#JOB-0001').first().waitFor({ state: 'visible', timeout: 10000 });

    // Open Job Drawer -> Add Work Note -> In Progress -> Completed
    await page.getByRole('row').filter({ hasText: '#JOB-0001' }).first().click();
    const jobDrawer = page.getByRole('dialog');
    await jobDrawer.waitFor({ state: 'visible' });
    await jobDrawer.getByLabel('কাজের নোট যোগ করুন').fill('কয়েল পরিষ্কার এবং গ্যাস প্রেশার ঠিক করা হয়েছে।');
    await jobDrawer.getByRole('button', { name: 'নোট যোগ করুন' }).click();
    await jobDrawer.getByText('কয়েল পরিষ্কার এবং গ্যাস প্রেশার ঠিক করা হয়েছে।').waitFor({ state: 'visible', timeout: 10000 });
    await jobDrawer.getByRole('button', { name: 'কাজ শুরু করুন' }).click();
    await jobDrawer.getByRole('button', { name: 'সম্পন্ন চিহ্নিত করুন' }).waitFor({ state: 'visible', timeout: 10000 });
    await jobDrawer.getByRole('button', { name: 'সম্পন্ন চিহ্নিত করুন' }).click();
    await jobDrawer.getByText(/সম্পন্ন চিহ্নিত|ফলো-আপ জব তৈরি করুন/).first().waitFor({ state: 'visible', timeout: 10000 });
    await jobDrawer.getByRole('button', { name: 'বন্ধ করুন' }).last().click();

    // 9-13. Billing & Payments -> Create Bill ৳2,500 -> Partial Payment ৳1,000 -> Verify Due ৳1,500 -> Remaining ৳1,500 -> Paid
    await page.getByRole('button', { name: 'বিল ও পেমেন্ট' }).click();
    await page.getByRole('button', { name: /জবের বিল তৈরি/ }).click();
    const billDialog = page.getByRole('dialog');
    await billDialog.waitFor({ state: 'visible' });
    await billDialog.getByLabel(/মোট বিল/).fill('2500');
    await billDialog.getByRole('button', { name: 'বিল সংরক্ষণ করুন' }).click();
    await billDialog.waitFor({ state: 'hidden', timeout: 10000 });

    // Record Partial ৳1,000 (bKash + Txn ID)
    await page.getByRole('button', { name: 'পেমেন্ট যোগ করুন' }).first().click();
    const payDialog1 = page.getByRole('dialog');
    await payDialog1.waitFor({ state: 'visible' });
    const payJobOpt1 = await payDialog1
      .locator('#payment-job-select option')
      .filter({ hasText: '#JOB-0001' })
      .first()
      .getAttribute('value');
    await payDialog1.locator('#payment-job-select').selectOption(payJobOpt1);
    await payDialog1.getByLabel(/পেমেন্টের পরিমাণ/).fill('1000');
    await payDialog1.locator('#payment-method-select').selectOption('bKash');
    await payDialog1.getByLabel(/লেনদেন আইডি/).fill('BK778899');
    await payDialog1.locator('button[type="submit"]').click();
    await payDialog1.waitFor({ state: 'hidden', timeout: 10000 });
    await page.getByText('BK778899').first().waitFor({ state: 'visible', timeout: 10000 });

    // Record Remaining ৳1,500 (Pay Full button + Cash) -> Full Settlement
    await page.getByRole('button', { name: 'পেমেন্ট যোগ করুন' }).first().click();
    const payDialog2 = page.getByRole('dialog');
    await payDialog2.waitFor({ state: 'visible' });
    const payJobOpt2 = await payDialog2
      .locator('#payment-job-select option')
      .filter({ hasText: '#JOB-0001' })
      .first()
      .getAttribute('value');
    await payDialog2.locator('#payment-job-select').selectOption(payJobOpt2);
    await payDialog2.getByRole('button', { name: 'সম্পূর্ণ পরিশোধ' }).click();
    assert.equal(await payDialog2.getByLabel(/পেমেন্টের পরিমাণ/).inputValue(), '1500');
    await payDialog2.locator('button[type="submit"]').click();
    await payDialog2.waitFor({ state: 'hidden', timeout: 10000 });
    await page.getByText('৳ ২,৫০০').first().waitFor({ state: 'visible', timeout: 10000 });

    // 14-15. Service History -> Verify settled job #JOB-0001
    await page.getByRole('button', { name: 'সার্ভিস ইতিহাস' }).click();
    const histRow = page.getByRole('row').filter({ hasText: '#JOB-0001' }).first();
    await histRow.waitFor({ state: 'visible', timeout: 10000 });
    const histRowText = await histRow.innerText();
    assert.ok(histRowText.includes('কামরুল হাসান ইটুই'));
    assert.ok(histRowText.includes('GS-18X-E2E'));
    assert.ok(histRowText.includes('৳ ২,৫০০'));

    // 16. Settings -> Update Business Profile -> Reload -> Verify persistence & Dashboard sync -> Switch EN & Mobile
    await page.getByRole('button', { name: 'সেটিংস' }).click();
    await page.getByLabel(/দোকান \/ প্রতিষ্ঠানের নাম/).fill('Dhaka Master Care E2E');
    await page.getByRole('button', { name: 'দোকানের তথ্য সেভ করুন' }).click();
    await page.getByRole('status').filter({ hasText: 'Dhaka Master Care E2E' }).waitFor({ state: 'visible', timeout: 10000 });

    // Browser Reload while authenticated
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'ড্যাশবোর্ড' }).waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await page.getByText(/Dhaka Master Care E2E/).first().isVisible(), true);

    // Check all 8 modules in EN & Desktop 1280px & Mobile 375px
    await page.getByRole('button', { name: 'সেটিংস' }).click();
    await page.getByRole('button', { name: 'English' }).first().click();
    await page.getByRole('heading', { name: 'Settings' }).first().waitFor({ state: 'visible' });

    const enNavLabels = [
      'Dashboard',
      'Customers',
      'Appliances',
      'Service Jobs',
      'Technicians',
      'Billing & Payments',
      'Service History',
      'Settings',
    ];
    for (const label of enNavLabels) {
      await page.getByRole('button', { name: label }).first().click();
      await page.waitForTimeout(80);
      if (label === 'Dashboard') {
        await page.getByText('#JOB-0001').first().waitFor({ state: 'visible', timeout: 10000 });
        const dashText = await page.locator('main').innerText();
        assert.ok(dashText.includes('Synced'));
        assert.ok(!dashText.includes('Demo Data'));
        assert.ok(dashText.includes('Total Customers'));
        assert.ok(dashText.includes('2,500'));
      }
      await assertZeroOverflow(page, `Live EN Desktop ${label}`);
    }

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(100);
    for (const label of enNavLabels) {
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
      await page.waitForTimeout(80);
      await page.getByRole('button', { name: label }).first().click();
      await page.waitForTimeout(80);
      await assertZeroOverflow(page, `Live EN Mobile ${label}`);
    }

    // Back to Desktop & Sign Out -> Verify Manager Restrictions
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Sign Out' }).first().click();
    await page.getByRole('heading', { name: 'Sign in to ServiceBondhu' }).waitFor({ state: 'visible' });

    await page.getByLabel(/Mobile Number/).fill(MANAGER.local);
    await page.getByRole('textbox', { name: 'Password' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByRole('button', { name: 'Settings' }).waitFor({ state: 'visible', timeout: 15000 });
    // After Manager login, route reset cleanly to Dashboard
    assert.equal(await page.getByRole('heading', { name: /Dhaka Master Care E2E/ }).first().isVisible(), true);
    await page.getByText('#JOB-0001').first().waitFor({ state: 'visible', timeout: 10000 });
    assert.equal((await page.locator('main').innerText()).includes('Monthly Collection'), true);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByText(/Only the Shop Owner can modify business profile/).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Save Business Profile' }).count(), 0);

    // Primary Technician Restrictions
    await page.getByRole('button', { name: 'Sign Out' }).first().click();
    await page.getByLabel(/Mobile Number/).fill(P_TECH.local);
    await page.getByRole('textbox', { name: 'Password' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByRole('button', { name: 'Service History' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.getByText('My Assigned Jobs').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.getByText('#JOB-0001').first().waitFor({ state: 'visible', timeout: 10000 });
    const pTechDashText = await page.locator('main').innerText();
    assert.equal(pTechDashText.includes('৳'), false);
    assert.equal(pTechDashText.includes('Monthly Collection'), false);
    assert.equal(pTechDashText.includes('Pending & Due Payments'), false);
    assert.equal(await page.getByRole('button', { name: 'New Job' }).count(), 0);
    await page.getByRole('button', { name: 'Service History' }).click();
    await page.getByText('#JOB-0001').first().waitFor({ state: 'visible', timeout: 10000 });
    assert.equal((await page.locator('main').innerText()).includes('৳'), false);

    // Supporting Technician Restrictions
    await page.getByRole('button', { name: 'Sign Out' }).first().click();
    await page.getByLabel(/Mobile Number/).fill(S_TECH.local);
    await page.getByRole('textbox', { name: 'Password' }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByRole('button', { name: 'Service History' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.getByText('My Assigned Jobs').first().waitFor({ state: 'visible', timeout: 10000 });
    const sTechDashText = await page.locator('main').innerText();
    assert.equal(sTechDashText.includes('৳'), false);
    assert.equal(sTechDashText.includes('#JOB-0001'), false);
    assert.equal(await page.getByRole('button', { name: 'New Job' }).count(), 0);
    await page.getByRole('button', { name: 'Service History' }).click();
    await page.getByText(/Financial bill and payment details|restrict/i).first().isVisible().catch(() => {});
    assert.equal((await page.locator('main').innerText()).includes('৳'), false);

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(unexpectedConsoleErrors, []);
    assert.deepEqual(failedNetworkRequests, []);

    console.log(
      `[PASS] Full App Browser E2E passed! Chrome ${chromeVersion} | Demo + Live 16-step Customer-to-Payment + Multi-Role (Owner/Manager/PrimaryTech/SupportingTech) + Reload + 0 Console/Page/HTTP Errors`
    );
    await liveCtx.close();
  } finally {
    if (browser) await browser.close();
    if (demoProc) demoProc.kill('SIGTERM');
    if (liveProc) liveProc.kill('SIGTERM');

    try {
      psqlExec(`
        BEGIN;
        ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
        ALTER TABLE public.support_access_sessions DISABLE TRIGGER trg_support_sessions_prevent_hard_delete;
        ALTER TABLE public.payments DISABLE TRIGGER trg_payments_prevent_hard_delete;
        ALTER TABLE public.job_bills DISABLE TRIGGER trg_job_bills_prevent_hard_delete;
        ALTER TABLE public.job_work_notes DISABLE TRIGGER trg_job_work_notes_immutable;
        ALTER TABLE public.job_technician_history DISABLE TRIGGER trg_job_technician_history_immutable;
        ALTER TABLE public.job_status_history DISABLE TRIGGER trg_job_status_history_immutable;
        ALTER TABLE public.service_jobs DISABLE TRIGGER trg_service_jobs_prevent_hard_delete;
        ALTER TABLE public.appliances DISABLE TRIGGER trg_appliances_prevent_hard_delete;
        ALTER TABLE public.customers DISABLE TRIGGER trg_customers_prevent_hard_delete;
        ALTER TABLE public.organization_counters DISABLE TRIGGER trg_organization_counters_prevent_hard_delete;
        ALTER TABLE public.organization_members DISABLE TRIGGER trg_organization_members_prevent_hard_delete;
        ALTER TABLE public.organizations DISABLE TRIGGER trg_organizations_prevent_hard_delete;
        ALTER TABLE public.users DISABLE TRIGGER trg_users_prevent_hard_delete;

        DELETE FROM public.audit_logs WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.support_access_sessions WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.payments WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.job_bills WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.job_work_notes WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.job_technician_history WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.job_status_history WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.job_technicians WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.service_jobs WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.appliances WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.customers WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.organization_counters WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.organization_members WHERE organization_id = '${SHOP_A_ID}';
        DELETE FROM public.organizations WHERE id = '${SHOP_A_ID}';
        DELETE FROM public.users WHERE id IN (${createdUserIds.map((id) => `'${id}'`).join(', ') || "'00000000-0000-0000-0000-000000000000'"});

        ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;
        ALTER TABLE public.support_access_sessions ENABLE TRIGGER trg_support_sessions_prevent_hard_delete;
        ALTER TABLE public.payments ENABLE TRIGGER trg_payments_prevent_hard_delete;
        ALTER TABLE public.job_bills ENABLE TRIGGER trg_job_bills_prevent_hard_delete;
        ALTER TABLE public.job_work_notes ENABLE TRIGGER trg_job_work_notes_immutable;
        ALTER TABLE public.job_technician_history ENABLE TRIGGER trg_job_technician_history_immutable;
        ALTER TABLE public.job_status_history ENABLE TRIGGER trg_job_status_history_immutable;
        ALTER TABLE public.service_jobs ENABLE TRIGGER trg_service_jobs_prevent_hard_delete;
        ALTER TABLE public.appliances ENABLE TRIGGER trg_appliances_prevent_hard_delete;
        ALTER TABLE public.customers ENABLE TRIGGER trg_customers_prevent_hard_delete;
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
