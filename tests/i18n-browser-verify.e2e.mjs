import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { bnMessages } from '../src/i18n/locales/bn.ts';
import { enMessages } from '../src/i18n/locales/en.ts';

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local');
const VITE_PORT = 5189;
const APP_URL = `http://127.0.0.1:${VITE_PORT}`;

async function waitForHttpReady(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startVitePreviewServer(port) {
  const viteBin = path.join(ROOT_DIR, 'node_modules/vite/bin/vite.js');
  const proc = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  proc.stderr.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.error('[vite stderr]', msg);
  });
  return proc;
}

// Allowlist of intentional English/Bengali tokens & mock fixture strings that are NOT UI translation bugs
const INTENTIONAL_MIXED_TOKENS = new Set([
  'ServiceBondhu',
  'B2B SaaS',
  'SaaS',
  'Demo',
  'OTP',
  'RLS',
  'Read-Only',
  'Read-only',
  'PostgreSQL',
  'Edge Function',
  'Row-Level Security',
  'bKash',
  'Nagad',
  'Rocket',
  'Cash',
  'Owner',
  'English',
  'English (EN)',
  'English (Default)',
  'বাংলা',
  'বাংলা (BN)',
  'বাংলা (ডিফল্ট)',
  'বাংলা (Default)',
  'AC',
  'IPS',
  'RO',
  'BDT',
  'CSV',
  'UI',
  'AM',
  'PM',
  'ID',
  'GST',
]);

// Known mock fixture proper nouns / brands / technical identifiers that stay raw
const MOCK_FIXTURE_ALLOW_PATTERNS = [
  /^#?(JOB|CUST|APP|TECH|PAY|USR|SUP)-/i,
  /^USR-\d+$/i,
  /^TECH-\d+$/i,
  /^SUP-\d+-\d+$/i,
  /^BK[0-9A-Z]+$/i,
  /^NGD[0-9A-Z]+$/i,
  /^RKT[0-9A-Z]+$/i,
  /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i,
  /^(Gree|General|Walton|Samsung|LG|Daikin|Whirlpool|Sharp|Singer|Pureit|Miyako|Kent|Unilever|Luminous|Rahimafrooz)\b/i,
  /^(Mahbubur Rahman|Faisal Mahmud|Tanvir Ahmed|Kamrul Hasan|Sajjad Hossain|Tariqul Islam|Nusrat Jahan|Rafiqul Islam|Shafiqur Rahman|Tasnim Akter|Mehedi Hasan|Rashedul Islam|ServiceBondhu Platform Support|Dhaka Cooling & Appliance Care)/i,
  /^(House|Road|Flat|Plot|Sector|Section|Shop|Floor|Block|Gulshan|Banani|Dhanmondi|Mirpur|Uttara|Mohammadpur|Badda|Bashundhara|Satmasjid|Dhaka)/i,
  /^(INV|SPLIT|WM|WP|REF|AC|FRZ|INV)-?[A-Z0-9-]+$/i,
  /^1\.5 Ton|^2\.0 Ton|^1\.0 Ton|^1650VA/i,
];

function isAllowlistedEnglishSegment(text) {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^[\d\s.,:/\-+৳%&()·•|#@*]+$/.test(trimmed)) return true;
  if (INTENTIONAL_MIXED_TOKENS.has(trimmed)) return true;
  return MOCK_FIXTURE_ALLOW_PATTERNS.some((re) => re.test(trimmed));
}

async function auditDom(page, { locale, contextLabel }) {
  const report = await page.evaluate(
    ({ expectedLang }) => {
      const htmlLang = document.documentElement.getAttribute('lang');
      const scrollWidth = document.documentElement.scrollWidth;
      const innerWidth = window.innerWidth;
      const overflowPx = Math.max(0, scrollWidth - innerWidth);
      const bodyFont = getComputedStyle(document.body).fontFamily;

      // Visible text segments
      const visibleTexts = [];
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        null
      );
      let node;
      while ((node = walker.nextNode())) {
        const val = node.nodeValue?.replace(/\s+/g, ' ').trim();
        if (!val) continue;
        const el = node.parentElement;
        if (!el) continue;
        const tag = el.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'noscript') continue;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        visibleTexts.push({ tag, text: val });
      }

      // Check tel: links
      const telLinks = Array.from(document.querySelectorAll('a[href^="tel:"]'))
        .filter((a) => {
          const r = a.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })
        .map((a) => ({
          href: a.getAttribute('href'),
          text: a.textContent?.trim() ?? '',
        }));

      // Check placeholders and aria-labels
      const attrs = [];
      document.querySelectorAll('input, textarea, select, button, a').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        const ph = el.getAttribute('placeholder');
        if (ph) attrs.push({ kind: 'placeholder', text: ph });
        const al = el.getAttribute('aria-label');
        if (al) attrs.push({ kind: 'aria-label', text: al });
      });

      // Clipped buttons / overflowing elements wider than viewport
      const wideElements = [];
      document.querySelectorAll('main *, [role="dialog"] *').forEach((el) => {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.right > innerWidth + 4) {
          // Ignore elements intentionally inside horizontal scroll containers (e.g., overflow-x-auto)
          let p = el.parentElement;
          let inScrollBox = false;
          while (p && p !== document.body) {
            const ps = getComputedStyle(p);
            if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') {
              inScrollBox = true;
              break;
            }
            p = p.parentElement;
          }
          if (!inScrollBox) {
            wideElements.push({
              tag: el.tagName.toLowerCase(),
              right: Math.round(rect.right),
              innerWidth,
              sample: (el.textContent || '').trim().slice(0, 40),
            });
          }
        }
      });

      return {
        htmlLang,
        expectedLang,
        overflowPx,
        bodyFont,
        visibleTexts,
        telLinks,
        attrs,
        wideElements: wideElements.slice(0, 5),
      };
    },
    { expectedLang: locale }
  );

  assert.equal(
    report.htmlLang,
    locale,
    `[${contextLabel}] Expected <html lang="${locale}">, got "${report.htmlLang}"`
  );
  assert.equal(
    report.overflowPx,
    0,
    `[${contextLabel}] Horizontal overflow detected (${report.overflowPx}px). Wide: ${JSON.stringify(report.wideElements)}`
  );

  // Verify tel: URIs always use ASCII digits
  for (const link of report.telLinks) {
    assert.match(
      link.href ?? '',
      /^tel:\+?[0-9]+$/,
      `[${contextLabel}] Non-ASCII tel: href found: ${link.href}`
    );
  }

  // Collect potential leaked-language items for inspection
  const findings = [];
  if (locale === 'en') {
    for (const item of [...report.visibleTexts, ...report.attrs]) {
      const val = item.text;
      // Exclude U+09F3 (৳ Taka symbol) which is intentionally used in EN currency displays
      if (/[\u0980-\u09F2\u09F4-\u09FF]/.test(val)) {
        if (
          val === 'বাংলা' ||
          val === 'বাংলা (BN)' ||
          val === 'বাংলা (Default)' ||
          val.includes('বাংলা')
        ) {
          continue;
        }
        findings.push(`[${contextLabel}] Bengali script leaked in EN: "${val}"`);
      }
    }
  } else {
    // bn mode: look for suspicious pure-English UI phrases (excluding allowed brand/fixture strings & route path badge)
    const suspectPhrases = new Set();
    for (const item of [...report.visibleTexts, ...report.attrs]) {
      const val = item.text;
      if (/[\u0980-\u09FF]/.test(val)) continue; // Mixed bn+term lines handled separately
      if (!/[A-Za-z]{3,}/.test(val)) continue;
      if (/^\/(dashboard|customers|appliances|jobs|technicians|billing|history|settings)$/.test(val)) continue;
      if (isAllowlistedEnglishSegment(val)) continue;
      // Ignore single capitalized code prefixes or model strings with digits
      if (/^[A-Z0-9\-/]+$/.test(val)) continue;
      suspectPhrases.add(val);
    }
    for (const p of suspectPhrases) {
      findings.push(`[${contextLabel}] Pure-ASCII text in BN: "${p}"`);
    }
  }

  return { report, findings };
}

async function navigateToRoute(page, { isMobile, label, openMenuLabel }) {
  if (isMobile) {
    await page.getByRole('button', { name: openMenuLabel }).click();
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: label, exact: true }).first().click();
  await page.waitForTimeout(150);
}

async function run() {
  let hadEnvLocal = false;
  try {
    await fs.access(ENV_LOCAL_PATH);
    hadEnvLocal = true;
  } catch {
    hadEnvLocal = false;
  }
  if (hadEnvLocal) {
    throw new Error('.env.local exists; aborting to keep environment untouched.');
  }

  const viteProc = startVitePreviewServer(VITE_PORT);
  let browser = null;

  const pageErrors = [];
  const consoleErrors = [];
  const consoleWarnings = [];
  const failedRequests = [];
  const badResponses = [];
  const allFindings = [];
  const passedChecks = [];

  try {
    await waitForHttpReady(APP_URL);
    browser = await chromium.launch({
      executablePath: '/opt/google/chrome/chrome',
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });
    page.on('requestfailed', (req) =>
      failedRequests.push(`${req.method()} ${req.url()}: ${req.failure()?.errorText}`)
    );
    page.on('response', (res) => {
      if (res.status() >= 400) {
        badResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    // =========================================================================
    // PART 1: Desktop (1280x800) - Default Bengali (bn) across ALL 8 Modules
    // =========================================================================
    await page.goto(APP_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);

    // 1. Dashboard (bn)
    assert.ok(
      await page.getByRole('heading', { name: bnMessages.nav.dashboard.label }).first().isVisible()
    );
    let res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-dashboard' });
    allFindings.push(...res.findings);
    passedChecks.push('Desktop BN: Dashboard rendered & audited');

    // Verify "+ New Job" quick modal from topbar in BN then close
    await page.getByRole('button', { name: bnMessages.topbar.newJobButton }).first().click();
    await page.waitForTimeout(100);
    assert.ok(await page.getByRole('dialog').isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-topbar-newjob-modal' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.cancel, exact: true }).first().click();
    await page.waitForTimeout(100);

    // 2. Customers (bn) + search + filter + drawer + modal
    await navigateToRoute(page, { isMobile: false, label: bnMessages.nav.customers.label });
    assert.ok(await page.getByRole('heading', { name: bnMessages.customers.header.title }).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-customers' });
    allFindings.push(...res.findings);

    const custSearch = page.getByPlaceholder(bnMessages.customers.filters.searchPlaceholder);
    await custSearch.fill('Tanvir');
    await page.waitForTimeout(100);
    await page.getByLabel(bnMessages.customers.filters.clearSearchAriaLabel).click();
    await page.locator('#customer-status-filter').selectOption('Active');
    await page.getByRole('button', { name: bnMessages.common.clearFilters }).first().click();

    await page.getByRole('button', { name: bnMessages.customers.list.detailsButton }).first().click();
    await page.waitForTimeout(120);
    assert.ok(await page.getByRole('dialog').isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-customer-drawer' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.close, exact: true }).first().click();
    await page.waitForTimeout(100);

    await page.getByRole('button', { name: bnMessages.customers.header.addCustomerButton }).first().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-customer-modal' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.cancel, exact: true }).first().click();
    await page.waitForTimeout(100);
    passedChecks.push('Desktop BN: Customers search, filter, drawer, and modal audited');

    // 3. Appliances (bn) + search + filter + drawer + modal
    await navigateToRoute(page, { isMobile: false, label: bnMessages.nav.appliances.label });
    assert.ok(await page.getByRole('heading', { name: bnMessages.appliancesModule.header.title }).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-appliances' });
    allFindings.push(...res.findings);

    const appSearch = page.getByPlaceholder(bnMessages.appliancesModule.filters.searchPlaceholder);
    await appSearch.fill('Gree');
    await page.waitForTimeout(100);
    await page.getByRole('button', { name: bnMessages.appliancesModule.filters.clearFilters }).first().click();

    await page.getByRole('button', { name: bnMessages.appliancesModule.list.detailsButton }).first().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-appliance-drawer' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.close, exact: true }).first().click();
    await page.waitForTimeout(100);

    await page.getByRole('button', { name: bnMessages.appliancesModule.header.addButton }).first().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-appliance-modal' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.cancel, exact: true }).first().click();
    await page.waitForTimeout(100);
    passedChecks.push('Desktop BN: Appliances search, filter, drawer, and modal audited');

    // 4. Service Jobs (bn) + search + filter + drawer + create modal
    await navigateToRoute(page, { isMobile: false, label: bnMessages.nav.jobs.label });
    assert.ok(await page.getByRole('heading', { name: bnMessages.serviceJobsModule.header.title }).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-jobs' });
    allFindings.push(...res.findings);

    const jobSearch = page.getByPlaceholder(bnMessages.serviceJobsModule.filters.searchPlaceholder);
    await jobSearch.fill('JOB-1042');
    await page.waitForTimeout(100);
    await page.getByRole('button', { name: bnMessages.serviceJobsModule.filters.clearFilters }).first().click();

    await page.getByRole('button', { name: bnMessages.serviceJobsModule.list.detailsButton }).first().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-job-drawer' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.close, exact: true }).first().click();
    await page.waitForTimeout(100);

    await page.getByRole('button', { name: bnMessages.serviceJobsModule.header.newJobButton }).last().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-job-create-modal' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.cancel, exact: true }).first().click();
    await page.waitForTimeout(100);
    passedChecks.push('Desktop BN: Service Jobs search, filter, drawer, and modal audited');

    // 5. Technicians (bn) + search + filter + drawer + add modal
    await navigateToRoute(page, { isMobile: false, label: bnMessages.nav.technicians.label });
    assert.ok(await page.getByRole('heading', { name: bnMessages.techniciansModule.header.title }).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-technicians' });
    allFindings.push(...res.findings);

    await page.locator('#tech-availability-filter').selectOption('Available');
    await page.waitForTimeout(100);
    await page.getByRole('button', { name: bnMessages.techniciansModule.filters.clearFilters }).first().click();

    await page.getByRole('button', { name: bnMessages.techniciansModule.list.detailsButton }).first().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-tech-drawer' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.close, exact: true }).first().click();
    await page.waitForTimeout(100);

    await page.getByRole('button', { name: bnMessages.techniciansModule.header.addButton }).first().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-tech-modal' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.cancel, exact: true }).first().click();
    await page.waitForTimeout(100);
    passedChecks.push('Desktop BN: Technicians search, filter, drawer, and modal audited');

    // 6. Billing & Payments (bn) + filter + details drawer + record payment modal (check methods & permission notice)
    await navigateToRoute(page, { isMobile: false, label: bnMessages.nav.billing.label });
    assert.ok(await page.getByRole('heading', { name: bnMessages.billingModule.header.title }).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-billing' });
    allFindings.push(...res.findings);

    await page.getByRole('button', { name: bnMessages.billingModule.list.detailsButton }).first().click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-payment-drawer' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.close, exact: true }).first().click();
    await page.waitForTimeout(100);

    await page.getByRole('button', { name: bnMessages.billingModule.header.recordPaymentButton }).first().click();
    await page.waitForTimeout(120);
    const dialog = page.getByRole('dialog');
    const optionTexts = await dialog.locator('select option').allTextContents();
    assert.ok(optionTexts.some((txt) => txt.includes(bnMessages.billingModule.methods.cash)));
    assert.ok(optionTexts.some((txt) => txt.includes(bnMessages.billingModule.methods.bankTransfer)));
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-record-payment-modal' });
    allFindings.push(...res.findings);
    await dialog.getByRole('button', { name: bnMessages.common.cancel, exact: true }).first().click();
    await page.waitForTimeout(100);
    passedChecks.push('Desktop BN: Billing filter, drawer, payment modal & method labels audited');

    // 7. Service History (bn) + search + filter + drawer + audit timeline + navigate to job
    await navigateToRoute(page, { isMobile: false, label: bnMessages.nav.history.label });
    assert.ok(await page.getByRole('heading', { name: bnMessages.serviceHistoryModule.header.title }).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-service-history' });
    allFindings.push(...res.findings);

    await page.locator('table tbody tr').first().click();
    await page.waitForTimeout(120);
    assert.ok(await page.getByRole('dialog').getByText(bnMessages.serviceHistoryModule.drawer.auditLogHeading).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-history-drawer' });
    allFindings.push(...res.findings);

    await page.getByRole('dialog').getByRole('button', { name: bnMessages.serviceHistoryModule.drawer.openServiceJobButton }).first().click();
    await page.waitForTimeout(150);
    assert.ok(await page.getByRole('heading', { name: bnMessages.serviceJobsModule.header.title }).first().isVisible());
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.common.close, exact: true }).first().click().catch(() => {});
    await page.waitForTimeout(100);
    passedChecks.push('Desktop BN: Service History drawer, audit timeline, and job navigation audited');

    // 8. Settings (bn) across all 4 tabs + drawers + modals + Owner protection + locked role
    await navigateToRoute(page, { isMobile: false, label: bnMessages.nav.settings.label });
    assert.ok(await page.getByRole('heading', { name: bnMessages.settings.title }).first().isVisible());
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-settings-business' });
    allFindings.push(...res.findings);

    await page.getByRole('tab', { name: new RegExp(bnMessages.settings.tabs.users.label) }).click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-settings-users' });
    allFindings.push(...res.findings);

    // Inspect Owner user drawer -> verify NO Suspend button + protection notice
    await page.getByRole('button', { name: bnMessages.settingsModule.userManagement.table.detailsButton }).first().click();
    await page.waitForTimeout(120);
    assert.ok(await page.getByRole('dialog').getByText(bnMessages.settingsModule.userDrawer.ownerProtectionNotice).isVisible());
    assert.equal(await page.getByRole('dialog').getByRole('button', { name: bnMessages.settingsModule.userDrawer.suspendButton }).count(), 0);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-settings-owner-drawer' });
    allFindings.push(...res.findings);
    await page.getByRole('dialog').getByRole('button', { name: bnMessages.settingsModule.userDrawer.closeButton, exact: true }).first().click();
    await page.waitForTimeout(100);

    // Inspect Roles & Permissions tab
    await page.getByRole('tab', { name: new RegExp(bnMessages.settings.tabs.roles.label) }).click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-settings-roles' });
    allFindings.push(...res.findings);

    // Inspect Support & Preferences tab
    await page.getByRole('tab', { name: new RegExp(bnMessages.settings.tabs.supportPreferences.label) }).click();
    await page.waitForTimeout(120);
    res = await auditDom(page, { locale: 'bn', contextLabel: 'desktop-bn-settings-support' });
    allFindings.push(...res.findings);
    passedChecks.push('Desktop BN: Settings 4 tabs & Owner/Role protections audited');

    // =========================================================================
    // PART 2: Language Switch bn -> en, Reload Persistence & Notice Check
    // =========================================================================
    await page.getByRole('radio', { name: new RegExp(bnMessages.settings.languageCard.options.en.label) }).click();
    await page.waitForTimeout(150);
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    // Demo notice in Settings must now be in English (no stale Bangla notice!)
    const statusNoticeText = await page.getByRole('status').first().textContent();
    assert.ok(statusNoticeText?.includes('English'));

    // Reload page and confirm persistence across reload + navigation
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(200);
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.ok(await page.getByRole('heading', { name: enMessages.nav.dashboard.label }).first().isVisible());
    passedChecks.push('Language switching (bn -> en) & reload persistence verified');

    // =========================================================================
    // PART 3: Desktop (1280x800) - English (en) across ALL 8 Modules
    // =========================================================================
    const enChecks = [
      { route: enMessages.nav.dashboard.label, heading: enMessages.nav.dashboard.label, key: 'desktop-en-dashboard' },
      { route: enMessages.nav.customers.label, heading: enMessages.customers.header.title, key: 'desktop-en-customers' },
      { route: enMessages.nav.appliances.label, heading: enMessages.appliancesModule.header.title, key: 'desktop-en-appliances' },
      { route: enMessages.nav.jobs.label, heading: enMessages.serviceJobsModule.header.title, key: 'desktop-en-jobs' },
      { route: enMessages.nav.technicians.label, heading: enMessages.techniciansModule.header.title, key: 'desktop-en-technicians' },
      { route: enMessages.nav.billing.label, heading: enMessages.billingModule.header.title, key: 'desktop-en-billing' },
      { route: enMessages.nav.history.label, heading: enMessages.serviceHistoryModule.header.title, key: 'desktop-en-history' },
      { route: enMessages.nav.settings.label, heading: enMessages.settings.title, key: 'desktop-en-settings' },
    ];

    for (const item of enChecks) {
      if (item.route !== enMessages.nav.dashboard.label) {
        await navigateToRoute(page, { isMobile: false, label: item.route });
      }
      assert.ok(await page.getByRole('heading', { name: item.heading }).first().isVisible());
      res = await auditDom(page, { locale: 'en', contextLabel: item.key });
      allFindings.push(...res.findings);
    }

    // Check remaining Settings tabs in EN too
    await page.getByRole('tab', { name: new RegExp(enMessages.settings.tabs.users.label) }).click();
    await page.waitForTimeout(100);
    allFindings.push(...(await auditDom(page, { locale: 'en', contextLabel: 'desktop-en-settings-users' })).findings);

    await page.getByRole('tab', { name: new RegExp(enMessages.settings.tabs.roles.label) }).click();
    await page.waitForTimeout(100);
    allFindings.push(...(await auditDom(page, { locale: 'en', contextLabel: 'desktop-en-settings-roles' })).findings);

    await page.getByRole('tab', { name: new RegExp(enMessages.settings.tabs.supportPreferences.label) }).click();
    await page.waitForTimeout(100);
    allFindings.push(...(await auditDom(page, { locale: 'en', contextLabel: 'desktop-en-settings-support' })).findings);
    passedChecks.push('Desktop EN: All 8 modules & Settings tabs audited');

    // =========================================================================
    // PART 4: Mobile (375x812) - Both EN and BN across ALL 8 Modules
    // =========================================================================
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);

    for (const item of enChecks) {
      await navigateToRoute(page, {
        isMobile: true,
        label: item.route,
        openMenuLabel: enMessages.nav.openMenuAriaLabel,
      });
      res = await auditDom(page, { locale: 'en', contextLabel: `mobile-${item.key}` });
      allFindings.push(...res.findings);
    }
    passedChecks.push('Mobile EN (375x812): All 8 modules verified with 0 horizontal overflow');

    // Switch back to Bengali via Settings quick toggle and verify persistence + Mobile BN across all 8 modules
    await page.getByRole('button', { name: enMessages.common.bengali }).first().click();
    await page.waitForTimeout(150);
    assert.equal(await page.getAttribute('html', 'lang'), 'bn');

    const bnMobileRoutes = [
      { route: bnMessages.nav.dashboard.label, key: 'mobile-bn-dashboard' },
      { route: bnMessages.nav.customers.label, key: 'mobile-bn-customers' },
      { route: bnMessages.nav.appliances.label, key: 'mobile-bn-appliances' },
      { route: bnMessages.nav.jobs.label, key: 'mobile-bn-jobs' },
      { route: bnMessages.nav.technicians.label, key: 'mobile-bn-technicians' },
      { route: bnMessages.nav.billing.label, key: 'mobile-bn-billing' },
      { route: bnMessages.nav.history.label, key: 'mobile-bn-history' },
      { route: bnMessages.nav.settings.label, key: 'mobile-bn-settings' },
    ];
    for (const item of bnMobileRoutes) {
      await navigateToRoute(page, {
        isMobile: true,
        label: item.route,
        openMenuLabel: bnMessages.nav.openMenuAriaLabel,
      });
      res = await auditDom(page, { locale: 'bn', contextLabel: item.key });
      allFindings.push(...res.findings);
    }
    passedChecks.push('Mobile BN (375x812): All 8 modules verified with 0 horizontal overflow');

    // Print comprehensive report
    console.log('\n=== CHECKS PASSED ===');
    for (const c of passedChecks) console.log(`  ✔ ${c}`);

    console.log('\n=== STATIC LANGUAGE FINDINGS ===');
    const uniqueFindings = Array.from(new Set(allFindings));
    if (uniqueFindings.length === 0) {
      console.log('  (none)');
    } else {
      for (const f of uniqueFindings) console.log(`  ! ${f}`);
    }

    console.log('\n=== RUNTIME DIAGNOSTICS ===');
    console.log(`  Page errors: ${pageErrors.length}`);
    for (const e of pageErrors) console.log(`    [pageerror] ${e}`);
    console.log(`  Console errors: ${consoleErrors.length}`);
    for (const e of consoleErrors) console.log(`    [console.error] ${e}`);
    console.log(`  Console warnings: ${consoleWarnings.length}`);
    for (const w of consoleWarnings) console.log(`    [console.warn] ${w}`);
    console.log(`  Failed requests: ${failedRequests.length}`);
    for (const r of failedRequests) console.log(`    [requestfailed] ${r}`);
    console.log(`  HTTP >=400 responses: ${badResponses.length}`);
    for (const r of badResponses) console.log(`    [http] ${r}`);

    assert.equal(pageErrors.length, 0, 'Zero page errors expected');
    assert.equal(consoleErrors.length, 0, 'Zero console errors expected');
    assert.equal(failedRequests.length, 0, 'Zero failed requests expected');
    assert.equal(badResponses.length, 0, 'Zero HTTP >= 400 responses expected');
    assert.ok(
      !uniqueFindings.some((f) => f.includes('"Close dialog"') || f.includes('Full English labels')),
      'No regressions on previously fixed Modal/Settings strings'
    );
  } finally {
    if (browser) await browser.close();
    viteProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
  }
}

run().catch((err) => {
  console.error('\n[BROWSER VERIFY FAILED]', err);
  process.exit(1);
});
