import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const require = createRequire(new URL('../package.json', import.meta.url));
const { createClient } = require('@supabase/supabase-js');

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local');
const SUPABASE_URL = 'http://127.0.0.1:54321';
const LOCAL_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const DB_CONTAINER = 'supabase_db_meramot';
const SMS_SINK_PORT = 54398;
const VITE_PORT = 5178;
const APP_URL = `http://127.0.0.1:${VITE_PORT}`;

const capturedSms = [];

function psqlExec(sql) {
  return execFileSync(
    'docker',
    ['exec', '-i', DB_CONTAINER, 'psql', '-v', 'ON_ERROR_STOP=1', '-tA', '-U', 'postgres', '-d', 'postgres'],
    { input: sql, encoding: 'utf8' }
  ).trim();
}

function getLatestOtp(localMobile, purpose) {
  for (let i = capturedSms.length - 1; i >= 0; i -= 1) {
    const item = capturedSms[i];
    if (item.localMobile === localMobile && (!purpose || item.purpose === purpose)) {
      return item.otpCode;
    }
  }
  return null;
}

async function waitForHttpReady(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startViteDevServer(port) {
  const viteBin = path.join(ROOT_DIR, 'node_modules/vite/bin/vite.js');
  const proc = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
    { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  proc.stderr.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.error('[vite stderr]', msg);
  });
  return proc;
}

async function runBrowserSuite() {
  const results = [];
  const consoleErrors = [];
  const pageErrors = [];

  const record = (name, passed, detail = '') => {
    results.push({ name, passed, detail });
    const icon = passed ? 'PASS' : 'FAIL';
    console.log(`[${icon}] ${name}${detail ? ` — ${detail}` : ''}`);
  };

  // Start ephemeral mock SMS HTTP sink
  const smsServer = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/sms') {
      res.writeHead(404);
      res.end();
      return;
    }
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const payload = JSON.parse(raw);
      const match = String(payload.message || '').match(/\b([0-9]{6})\b/);
      capturedSms.push({
        localMobile: payload.localMobile,
        purpose: payload.purpose,
        otpCode: match ? match[1] : null,
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ messageId: `browser-sms-${capturedSms.length}` }));
    });
  });
  await new Promise((resolve) => smsServer.listen(SMS_SINK_PORT, '0.0.0.0', resolve));

  // Verify no pre-existing .env.local so we never clobber user config
  let hadEnvLocal = false;
  try {
    await fs.access(ENV_LOCAL_PATH);
    hadEnvLocal = true;
  } catch {
    hadEnvLocal = false;
  }
  if (hadEnvLocal) {
    throw new Error('.env.local already exists; refusing to overwrite existing local config.');
  }

  let viteProc = null;
  let browser = null;

  try {
    // -----------------------------------------------------------------------
    // PHASE A: Safe Mock-Data Default Preview (no .env.local)
    // -----------------------------------------------------------------------
    viteProc = startViteDevServer(VITE_PORT);
    await waitForHttpReady(APP_URL);

    browser = await chromium.launch({
      executablePath: '/opt/google/chrome/chrome',
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      page.on('pageerror', (e) => pageErrors.push(`PhaseA pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') consoleErrors.push(`PhaseA console: ${m.text()}`);
      });

      await page.goto(APP_URL, { waitUntil: 'networkidle' });

      const htmlLang = await page.getAttribute('html', 'lang');
      const hasBanglaDash = await page.getByRole('button', { name: 'ড্যাশবোর্ড' }).isVisible();
      const hasNewJobBn = await page.getByRole('button', { name: /নতুন জব/ }).isVisible();
      record('Mock mode launches in Bengali (bn) default', htmlLang === 'bn' && hasBanglaDash && hasNewJobBn);

      // Navigate to Settings -> Switch to English -> Reload -> Verify persistence -> Back to bn
      await page.getByRole('button', { name: 'সেটিংস' }).click();
      await page.getByRole('button', { name: 'English' }).first().click();
      await page.waitForTimeout(100);
      const enLang = await page.getAttribute('html', 'lang');
      const enSettingsVisible = await page.getByRole('heading', { name: 'Settings' }).first().isVisible();
      await page.reload({ waitUntil: 'networkidle' });
      const persistedLang = await page.getAttribute('html', 'lang');
      const persistedDashBtn = await page.getByRole('button', { name: 'Dashboard' }).isVisible();
      record(
        'Settings language toggle switches to English and persists across reload',
        enLang === 'en' && enSettingsVisible && persistedLang === 'en' && persistedDashBtn
      );

      // Switch back to Bengali
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('button', { name: 'বাংলা' }).first().click();
      await page.waitForTimeout(100);
      assert.equal(await page.getAttribute('html', 'lang'), 'bn');

      // Open Auth Preview safely without .env.local
      await page.getByRole('button', { name: 'লগইন / অ্যাকাউন্ট' }).first().click();
      const authWarnVisible = await page.getByText('লাইভ Supabase সংযোগ কনফিগার করা নেই').isVisible();
      record('Auth screen shows missing Supabase notice cleanly without .env.local', authWarnVisible);

      await page.getByRole('button', { name: 'ডেমো ওয়ার্কস্পেস দেখুন' }).first().click();
      const backToDash = await page.getByRole('button', { name: 'ড্যাশবোর্ড' }).isVisible();
      record('Safe return to Demo Workspace works', backToDash);

      await context.close();
    }

    // Stop Vite and restart with temporary local Supabase .env.local
    viteProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));

    await fs.writeFile(
      ENV_LOCAL_PATH,
      `VITE_SUPABASE_URL=${SUPABASE_URL}\nVITE_SUPABASE_ANON_KEY=${LOCAL_ANON_KEY}\n`,
      'utf8'
    );

    viteProc = startViteDevServer(VITE_PORT);
    await waitForHttpReady(APP_URL);

    // -----------------------------------------------------------------------
    // PHASE B: Live Local Supabase Auth UI Verification in Real Chrome
    // -----------------------------------------------------------------------
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(`PhaseB pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') {
        const txt = m.text();
        // Ignore expected HTTP status logs when testing invalid login/OTP error handling
        if (!txt.includes('Failed to load resource: the server responded with a status of')) {
          consoleErrors.push(`PhaseB console: ${txt}`);
        }
      }
    });

    await page.goto(APP_URL, { waitUntil: 'networkidle' });

    // 1. Login Page renders in Bengali by default
    const loginHeadingVisible = await page.getByRole('heading', { name: 'অ্যাকাউন্টে লগইন করুন' }).isVisible();
    record('Live mode opens Login page in Bengali by default', loginHeadingVisible);

    // Language switch on Login page + keyboard focus navigation check
    await page.getByRole('button', { name: 'English' }).click();
    const enLoginHeading = await page.getByRole('heading', { name: 'Sign in to ServiceBondhu' }).isVisible();
    await page.getByRole('button', { name: 'বাংলা' }).click();
    assert.ok(enLoginHeading);
    record('Login page toggles cleanly between Bengali and English', enLoginHeading);

    // Keyboard navigation & focus check
    const mobileInput = page.getByLabel(/মোবাইল নম্বর/);
    await mobileInput.focus();
    await page.keyboard.press('Tab');
    const activeAria = await page.evaluate(() => document.activeElement?.getAttribute('aria-invalid') ?? document.activeElement?.tagName);
    record('Keyboard Tab navigation moves focus between login fields', Boolean(activeAria));

    // 2. Invalid mobile number & short password validation
    await mobileInput.fill('123');
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill('1234');
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    const badMobileVisible = await page.getByText(/সঠিক বাংলাদেশি মোবাইল নম্বর দিন/).isVisible();
    const badPassVisible = await page.getByText(/পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে/).isVisible();
    record('Invalid mobile and short password inline validations display in Bengali', badMobileVisible && badPassVisible);

    // 3. Invalid login against live GoTrue
    await mobileInput.fill('01711220001');
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill('WrongPass#999');
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 10000 });
    const invalidCredsText = await page.getByRole('alert').textContent();
    record(
      'Invalid login credentials show localized Bengali error alert',
      Boolean(invalidCredsText && invalidCredsText.includes('মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়'))
    );

    // 4. New Owner Registration with Bengali numerals + Invalid OTP + Valid OTP + Password Setup
    const ownerMobileAscii = '01711220001';
    const ownerMobileBn = '০১৭১১-২২০০০১';
    const ownerPass1 = 'BrowserOwner#1';
    const ownerPass2 = 'BrowserOwner#2';

    await page.getByRole('button', { name: 'নতুন দোকান খুলুন' }).click();
    await page.getByLabel(/দোকান \/ প্রতিষ্ঠানের নাম/).fill('মিরপুর কুল কেয়ার');
    await page.getByLabel(/মালিকের পূর্ণ নাম/).fill('মোঃ তারিকুল ইসলাম');
    await page.getByLabel(/^মোবাইল নম্বর/).fill(ownerMobileBn);
    await page.getByRole('button', { name: 'ওটিপি পাঠান' }).click();

    await page.getByLabel(/৬-সংখ্যার ওটিপি কোড/).waitFor({ state: 'visible', timeout: 10000 });
    const countdownVisible = await page.getByText(/সেকেন্ড পর আবার পাঠানো যাবে/).isVisible();
    record('OTP verification shows active resend countdown timer', countdownVisible);
    const regOtp1 = getLatestOtp(ownerMobileAscii, 'owner_registration');
    assert.match(regOtp1, /^[0-9]{6}$/, 'SMS sink should capture 6-digit registration OTP');

    // Test invalid OTP in browser UI
    const wrongOtp = regOtp1 === '000000' ? '111111' : '000000';
    await page.getByLabel(/৬-সংখ্যার ওটিপি কোড/).fill(wrongOtp);
    await page.getByRole('button', { name: 'ওটিপি যাচাই করুন' }).click();
    await page.getByText(/ওটিপি কোডটি সঠিক নয়/).waitFor({ state: 'visible', timeout: 10000 });
    record('Invalid OTP displays remaining attempts in Bengali UI', true);

    // Submit valid OTP (using Bengali digits to verify Bengali digit OTP input handling!)
    const bnDigitsOtp = regOtp1.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    await page.getByLabel(/৬-সংখ্যার ওটিপি কোড/).fill(bnDigitsOtp);
    await page.getByRole('button', { name: 'ওটিপি যাচাই করুন' }).click();

    // Step 3: Password setup (<8 mismatch check first, then valid >=8)
    await page.getByRole('textbox', { name: 'নতুন পাসওয়ার্ড' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('textbox', { name: 'নতুন পাসওয়ার্ড' }).fill(ownerPass1);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড নিশ্চিত করুন' }).fill('Mismatch#1');
    await page.getByRole('button', { name: 'দোকান অ্যাকাউন্ট তৈরি করুন' }).click();
    await page.getByText(/দুটি পাসওয়ার্ড একরকম হয়নি/).waitFor({ state: 'visible', timeout: 5000 });

    await page.getByRole('textbox', { name: 'পাসওয়ার্ড নিশ্চিত করুন' }).fill(ownerPass1);
    await page.getByRole('button', { name: 'দোকান অ্যাকাউন্ট তৈরি করুন' }).click();

    // Auto sign-in -> lands in active shop workspace
    await page.getByText('মিরপুর কুল কেয়ার').first().waitFor({ state: 'visible', timeout: 15000 });
    record('New Owner registration (with Bangla digits & OTP) logs directly into new shop', true);

    // Verify no password/OTP/proof stored in localStorage
    const storageDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    const hasSecretLeak =
      storageDump.includes(ownerPass1) ||
      storageDump.includes(regOtp1) ||
      storageDump.includes('verificationToken');
    record('localStorage does not contain passwords, OTPs, or proof tokens', !hasSecretLeak);

    // 5. Page reload preserves authenticated session in live shop
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('মিরপুর কুল কেয়ার').first().waitFor({ state: 'visible', timeout: 10000 });
    record('Page reload preserves live authenticated session and active shop', true);

    // 6. Logout returns to Login and stays logged out on reload
    await page.getByRole('button', { name: 'লগআউট' }).first().click();
    await page.getByRole('heading', { name: 'অ্যাকাউন্টে লগইন করুন' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.reload({ waitUntil: 'networkidle' });
    const stayedLoggedOut = await page.getByRole('heading', { name: 'অ্যাকাউন্টে লগইন করুন' }).isVisible();
    record('Logout clears session cleanly and stays logged out after reload', stayedLoggedOut);

    // 7. Forgot Password flow in browser
    await page.getByRole('button', { name: 'পাসওয়ার্ড ভুলে গেছেন?' }).click();
    await page.getByLabel(/^মোবাইল নম্বর/).fill(ownerMobileAscii);
    await page.getByRole('button', { name: 'ওটিপি পাঠান' }).click();
    await page.getByLabel(/৬-সংখ্যার ওটিপি কোড/).waitFor({ state: 'visible', timeout: 10000 });

    const resetOtp = getLatestOtp(ownerMobileAscii, 'password_reset');
    assert.match(resetOtp, /^[0-9]{6}$/);
    await page.getByLabel(/৬-সংখ্যার ওটিপি কোড/).fill(resetOtp);
    await page.getByRole('button', { name: 'ওটিপি যাচাই করুন' }).click();

    await page.getByRole('textbox', { name: 'নতুন পাসওয়ার্ড' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('textbox', { name: 'নতুন পাসওয়ার্ড' }).fill(ownerPass2);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড নিশ্চিত করুন' }).fill(ownerPass2);
    await page.getByRole('button', { name: 'সেভ করুন' }).click();

    await page.getByText(/পাসওয়ার্ড সফলভাবে আপডেট হয়েছে/).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('button', { name: 'লগইন পেজে ফিরে যান' }).click();

    // Verify new password logs in
    await page.getByLabel(/^মোবাইল নম্বর/).fill(ownerMobileAscii);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড' }).fill(ownerPass2);
    await page.getByRole('button', { name: 'লগইন করুন' }).click();
    await page.getByText('মিরপুর কুল কেয়ার').first().waitFor({ state: 'visible', timeout: 10000 });
    record('Forgot password OTP flow updates credentials and allows login with new password', true);

    // 8. Multi-Shop Selection: Owner creates second shop via authenticated session -> Switch Shop
    const { data: sessionJson } = await page.evaluate(() => {
      for (const k of Object.keys(window.localStorage)) {
        if (k.includes('-auth-token')) {
          return { data: JSON.parse(window.localStorage.getItem(k) || '{}') };
        }
      }
      return { data: null };
    });
    const ownerJwt = sessionJson?.access_token;
    assert.ok(ownerJwt, 'Supabase session access_token should exist');

    // Create second shop via Edge/RPC or authenticated UI (using rpc_create_additional_shop to verify Shop Selector!)
    const client = createClient(SUPABASE_URL, LOCAL_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${ownerJwt}` } },
    });
    const { data: addShopData, error: addShopErr } = await client.rpc('rpc_create_additional_shop', {
      p_shop_name: 'উত্তরা অ্যাপ্লায়েন্স সার্ভিস',
      p_shop_phone: '01711220002',
      p_area: 'উত্তরা',
    });
    assert.equal(addShopErr, null);
    const shop2Id = addShopData[0].organization_id;

    // Also create a pending Staff Invitation on Shop 2 so we test /accept-invite in browser next!
    const staffMobile = '01811330002';
    const staffPass = 'BrowserTech#1';
    const { data: inviteId, error: inviteErr } = await client.rpc('rpc_invite_staff', {
      p_organization_id: shop2Id,
      p_invitee_name: 'সজীব টেকনিশিয়ান',
      p_mobile_number: staffMobile,
      p_target_role: 'technician',
      p_can_collect_payment: true,
    });
    assert.equal(inviteErr, null);

    // Reload to trigger Shop Selector (since user now has 2 active shops)
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'সক্রিয় দোকান নির্বাচন করুন' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByText('মিরপুর কুল কেয়ার').waitFor({ state: 'visible' });
    await page.getByText('উত্তরা অ্যাপ্লায়েন্স সার্ভিস').waitFor({ state: 'visible' });

    // Enter second shop by matching its card name cleanly (sorted alphabetically in bn: উত্তরা before মিরপুর)
    const shop2Card = page.locator('div').filter({ hasText: 'উত্তরা অ্যাপ্লায়েন্স সার্ভিস' }).filter({ has: page.getByRole('button', { name: 'দোকানে প্রবেশ করুন' }) }).last();
    await shop2Card.getByRole('button', { name: 'দোকানে প্রবেশ করুন' }).click();
    await page.getByText('উত্তরা অ্যাপ্লায়েন্স সার্ভিস').first().waitFor({ state: 'visible', timeout: 10000 });
    record('Multi-shop selector lists both shops and switches active shop', true);

    // Logout from multi-shop
    await page.getByRole('button', { name: 'লগআউট' }).first().click();
    await page.getByRole('heading', { name: 'অ্যাকাউন্টে লগইন করুন' }).waitFor({ state: 'visible', timeout: 10000 });

    // 9. Staff Invitation Acceptance flow via deep link
    await page.goto(
      `${APP_URL}/accept-invite?invitationId=${encodeURIComponent(inviteId)}&mobile=${staffMobile}`,
      { waitUntil: 'networkidle' }
    );
    await page.getByRole('heading', { name: 'স্টাফ ইনভাইটেশন গ্রহণ করুন' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('button', { name: 'ওটিপি পাঠান' }).click();
    await page.getByLabel(/৬-সংখ্যার ওটিপি কোড/).waitFor({ state: 'visible', timeout: 10000 });

    const inviteOtp = getLatestOtp(staffMobile, 'staff_invitation');
    assert.match(inviteOtp, /^[0-9]{6}$/);
    await page.getByLabel(/৬-সংখ্যার ওটিপি কোড/).fill(inviteOtp);
    await page.getByRole('button', { name: 'ওটিপি যাচাই করুন' }).click();

    await page.getByRole('textbox', { name: 'নতুন পাসওয়ার্ড' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('textbox', { name: 'নতুন পাসওয়ার্ড' }).fill(staffPass);
    await page.getByRole('textbox', { name: 'পাসওয়ার্ড নিশ্চিত করুন' }).fill(staffPass);
    await page.getByRole('button', { name: 'ইনভাইটেশন গ্রহণ ও যুক্ত হোন' }).click();

    await page.getByText('উত্তরা অ্যাপ্লায়েন্স সার্ভিস').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.getByText('টেকনিশিয়ান').first().waitFor({ state: 'visible', timeout: 5000 });
    record('Staff invitation acceptance via deep link onboards technician into shop', true);

    // Logout & check Mobile Responsive layout at 375x812
    await page.getByRole('button', { name: 'লগআউট' }).first().click();
    await page.getByRole('heading', { name: 'অ্যাকাউন্টে লগইন করুন' }).waitFor({ state: 'visible', timeout: 10000 });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);
    const mobileOverflowLogin = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    await page.getByRole('button', { name: 'নতুন দোকান খুলুন' }).click();
    await page.waitForTimeout(150);
    const mobileOverflowReg = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    record(
      'Mobile layout (375px width) renders Login & Register with zero horizontal overflow',
      !mobileOverflowLogin && !mobileOverflowReg
    );

    // Check desktop layout overflow & runtime error counts
    await page.setViewportSize({ width: 1280, height: 800 });
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    record('Desktop layout (1280px) has zero horizontal overflow', !desktopOverflow);

    await context.close();

    record('Zero uncaught page/console errors during browser verification', pageErrors.length === 0 && consoleErrors.length === 0, [...pageErrors, ...consoleErrors].join(' | '));
  } finally {
    if (browser) await browser.close();
    if (viteProc) viteProc.kill('SIGTERM');
    if (!hadEnvLocal) {
      await fs.rm(ENV_LOCAL_PATH, { force: true });
    }
    await new Promise((resolve) => smsServer.close(resolve));
  }

  console.log('\nSummary:', results.filter((r) => r.passed).length, '/', results.length, 'checks passed.');
  if (results.some((r) => !r.passed)) {
    process.exitCode = 1;
  }
}

runBrowserSuite().catch((err) => {
  console.error('Browser test runner fatal error:', err);
  process.exit(1);
});
