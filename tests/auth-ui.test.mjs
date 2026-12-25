import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

import { bnMessages } from '../src/i18n/locales/bn.ts';
import { enMessages } from '../src/i18n/locales/en.ts';
import { resolveTranslation } from '../src/i18n/translator.ts';
import {
  AuthApiError,
  acceptStaffInvitation,
  completeAccountSetup,
  requestOtp,
  resolveAuthErrorMessage,
  toBdE164Phone,
  verifyOtp,
} from '../src/services/authApi.ts';
import {
  getAuthRouteFromPathname,
  getInviteQueryPrefill,
} from '../src/features/auth/types/auth.types.ts';

const MOCK_ENV = {
  supabaseUrl: 'http://127.0.0.1:54321',
  supabaseAnonKey: 'test-anon-key',
};

test('Auth route and invitation query helpers parse URLs safely', () => {
  assert.equal(getAuthRouteFromPathname('/login'), 'login');
  assert.equal(getAuthRouteFromPathname('/register/'), 'register');
  assert.equal(getAuthRouteFromPathname('/forgot-password'), 'forgot-password');
  assert.equal(getAuthRouteFromPathname('/accept-invite'), 'accept-invite');
  assert.equal(getAuthRouteFromPathname('/'), null);

  const prefill = getInviteQueryPrefill(
    '?invitationId=01a2a765-1111-4222-8333-444444444444&mobile=01811000202&setup=initial'
  );
  assert.equal(prefill.invitationId, '01a2a765-1111-4222-8333-444444444444');
  assert.equal(prefill.mobileNumber, '01811000202');
  assert.equal(prefill.isInitialSetup, true);
});

test('Auth API client handles successful OTP, setup, invite, invalid OTP, and expired OTP', async () => {
  assert.equal(toBdE164Phone('০১৭১১-০০০১০১'), '+8801711000101');
  assert.throws(() => toBdE164Phone('12345'), AuthApiError);

  const calls = [];
  const mockFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body, headers: init.headers });

    if (url.endsWith('/request-otp')) {
      return new Response(
        JSON.stringify({
          success: true,
          purpose: body.purpose,
          maskedMobile: '017****0101',
          expiresAt: '2026-12-24T12:00:00Z',
          ttlMinutes: 5,
          cooldownSeconds: 60,
          correlationId: 'corr-1',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.endsWith('/verify-otp')) {
      if (body.otpCode === '000000') {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'OTP_INVALID',
              message: 'Invalid OTP code.',
              attemptsRemaining: 4,
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (body.otpCode === '999999') {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'OTP_EXPIRED', message: 'OTP has expired.' },
          }),
          { status: 410, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          verified: true,
          otpId: 12,
          verificationToken: 'proof.sig',
          purpose: body.purpose,
          maskedMobile: '017****0101',
          accountExists: false,
          requiresPasswordSetup: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.endsWith('/complete-account-setup')) {
      return new Response(
        JSON.stringify({
          success: true,
          mode: body.mode,
          userId: 'user-1',
          organizationId: 'org-1',
          memberId: 'mem-1',
          role: 'owner',
          isNewAccount: true,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        userId: 'user-2',
        organizationId: 'org-1',
        memberId: 'mem-2',
        assignedRole: 'technician',
        isNewAccount: true,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  // Request OTP normalizes Bengali digits cleanly
  const reqRes = await requestOtp(
    { mobileNumber: '০১৭১১-০০০১০১', purpose: 'owner_registration' },
    { fetchImpl: mockFetch, envConfig: MOCK_ENV }
  );
  assert.equal(reqRes.maskedMobile, '017****0101');
  assert.equal(calls[0].body.mobileNumber, '01711000101');

  // Invalid OTP maps attemptsRemaining
  await assert.rejects(
    () =>
      verifyOtp(
        { mobileNumber: '01711000101', purpose: 'owner_registration', otpCode: '000000' },
        { fetchImpl: mockFetch, envConfig: MOCK_ENV }
      ),
    (err) => err instanceof AuthApiError && err.code === 'OTP_INVALID' && err.attemptsRemaining === 4
  );

  // Expired OTP maps OTP_EXPIRED
  await assert.rejects(
    () =>
      verifyOtp(
        { mobileNumber: '01711000101', purpose: 'owner_registration', otpCode: '999999' },
        { fetchImpl: mockFetch, envConfig: MOCK_ENV }
      ),
    (err) => err instanceof AuthApiError && err.code === 'OTP_EXPIRED'
  );

  // Successful OTP verify -> complete setup -> accept invite
  const verRes = await verifyOtp(
    { mobileNumber: '01711000101', purpose: 'owner_registration', otpCode: '123456' },
    { fetchImpl: mockFetch, envConfig: MOCK_ENV }
  );
  assert.equal(verRes.verificationToken, 'proof.sig');

  const regRes = await completeAccountSetup(
    {
      mode: 'owner_registration',
      mobileNumber: '01711000101',
      verificationToken: verRes.verificationToken,
      fullName: 'Karim',
      shopName: 'Dhaka Care',
      password: 'Password#123',
    },
    { fetchImpl: mockFetch, envConfig: MOCK_ENV }
  );
  assert.equal(regRes.organizationId, 'org-1');

  const invRes = await acceptStaffInvitation(
    {
      invitationId: '01a2a765-1111-4222-8333-444444444444',
      mobileNumber: '01811000202',
      verificationToken: 'proof.sig',
      password: 'TechPass#123',
    },
    { fetchImpl: mockFetch, envConfig: MOCK_ENV }
  );
  assert.equal(invRes.assignedRole, 'technician');
});

test('Auth error codes localize cleanly in Bengali and English', () => {
  const bnT = (k, p) => resolveTranslation('bn', k, p);
  const enT = (k, p) => resolveTranslation('en', k, p);

  const invalidLogin = new AuthApiError('INVALID_CREDENTIALS', 'Invalid login credentials', 401);
  assert.equal(resolveAuthErrorMessage(invalidLogin, bnT), bnMessages.auth.errors.invalidCredentials);
  assert.equal(resolveAuthErrorMessage(invalidLogin, enT), enMessages.auth.errors.invalidCredentials);

  const invalidOtp = new AuthApiError('OTP_INVALID', 'Bad code', 400, { attemptsRemaining: 3 });
  assert.ok(resolveAuthErrorMessage(invalidOtp, bnT).includes('3'));
  assert.ok(resolveAuthErrorMessage(invalidOtp, enT).includes('3'));

  const expiredOtp = new AuthApiError('OTP_EXPIRED', 'Expired', 410);
  assert.equal(resolveAuthErrorMessage(expiredOtp, bnT), bnMessages.auth.errors.otpExpired);
  assert.equal(resolveAuthErrorMessage(expiredOtp, enT), enMessages.auth.errors.otpExpired);
});

test('Authentication UI components render Login, Register, Forgot Password, and Accept Invite in Bengali and English', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { AuthProvider } = await vite.ssrLoadModule('/src/features/auth/context/AuthContext.tsx');
    const { LoginForm } = await vite.ssrLoadModule('/src/features/auth/components/LoginForm.tsx');
    const { RegisterShopFlow } = await vite.ssrLoadModule('/src/features/auth/components/RegisterShopFlow.tsx');
    const { ForgotPasswordFlow } = await vite.ssrLoadModule('/src/features/auth/components/ForgotPasswordFlow.tsx');
    const { AcceptInviteFlow } = await vite.ssrLoadModule('/src/features/auth/components/AcceptInviteFlow.tsx');

    const renderWithProviders = (locale, Component) =>
      renderToStaticMarkup(
        React.createElement(
          I18nProvider,
          { initialLocale: locale },
          React.createElement(AuthProvider, null, React.createElement(Component))
        )
      );

    // Bengali default rendering
    const bnLoginHtml = renderWithProviders('bn', LoginForm);
    assert.ok(bnLoginHtml.includes(bnMessages.auth.signInTitle));
    assert.ok(bnLoginHtml.includes(bnMessages.auth.signInButton));
    assert.ok(bnLoginHtml.includes(bnMessages.auth.forgotPassword));
    assert.ok(bnLoginHtml.includes('+88'));

    // English rendering
    const enLoginHtml = renderWithProviders('en', LoginForm);
    assert.ok(enLoginHtml.includes(enMessages.auth.signInTitle));
    assert.ok(enLoginHtml.includes(enMessages.auth.signInButton));
    assert.ok(enLoginHtml.includes(enMessages.auth.forgotPassword));

    // Register, Forgot Password, and Accept Invite in Bengali & English
    assert.ok(renderWithProviders('bn', RegisterShopFlow).includes(bnMessages.auth.registerTitle));
    assert.ok(renderWithProviders('en', RegisterShopFlow).includes(enMessages.auth.registerTitle));
    assert.ok(renderWithProviders('bn', ForgotPasswordFlow).includes(bnMessages.auth.forgotPasswordTitle));
    assert.ok(renderWithProviders('en', ForgotPasswordFlow).includes(enMessages.auth.forgotPasswordTitle));
    assert.ok(renderWithProviders('bn', AcceptInviteFlow).includes(bnMessages.auth.acceptInviteTitle));
    assert.ok(renderWithProviders('en', AcceptInviteFlow).includes(enMessages.auth.acceptInviteTitle));
  } finally {
    await vite.close();
  }
});
