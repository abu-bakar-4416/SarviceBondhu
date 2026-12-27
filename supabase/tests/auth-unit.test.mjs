import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import {
  normalizeBdMobile,
  toE164BdMobile,
  maskMobile,
} from '../functions/_shared/phone.ts';
import {
  generateSecureOtpCode,
  signOtpProof,
  verifyOtpProof,
} from '../functions/_shared/otpProof.ts';
import {
  createSmsAdapter,
  SmsDeliveryError,
} from '../functions/_shared/smsAdapter.ts';
import { isValidUuid, getClientIp } from '../functions/_shared/http.ts';

const TEST_PROOF_SECRET = 'servicebondhu-unit-test-hmac-secret-32-bytes-minimum';

test('BD mobile normalization, E.164 conversion, and masking', () => {
  assert.equal(normalizeBdMobile('01711-000101'), '01711000101');
  assert.equal(normalizeBdMobile('+880 1811 000202'), '01811000202');
  assert.equal(normalizeBdMobile('8801911000303'), '01911000303');
  assert.equal(normalizeBdMobile('(016) 1100-0404'), '01611000404');

  // Invalid formats
  assert.equal(normalizeBdMobile('01211000101'), null);
  assert.equal(normalizeBdMobile('0171100010'), null);
  assert.equal(normalizeBdMobile('017110001012'), null);
  assert.equal(normalizeBdMobile('+447911123456'), null);
  assert.equal(normalizeBdMobile(null), null);

  assert.equal(toE164BdMobile('01711000101'), '+8801711000101');
  assert.throws(() => toE164BdMobile('invalid'));
  assert.equal(maskMobile('01711000101'), '017****0101');
});

test('Cryptographic OTP generation produces 6-digit codes', () => {
  for (let i = 0; i < 25; i += 1) {
    const code = generateSecureOtpCode(6);
    assert.match(code, /^[0-9]{6}$/);
  }
});

test('HMAC OTP verification proof binds otpId, mobileNumber, purpose, invitationId, and exp', async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const invitationId = '11111111-1111-4111-8111-111111111111';

  const token = await signOtpProof(TEST_PROOF_SECRET, {
    otpId: 42,
    mobileNumber: '01711000101',
    purpose: 'staff_invitation',
    invitationId,
    exp: nowSec + 300,
  });

  // Valid proof passes
  const valid = await verifyOtpProof(TEST_PROOF_SECRET, token, {
    mobileNumber: '01711000101',
    purpose: 'staff_invitation',
    invitationId,
  });
  assert.ok(valid);
  assert.equal(valid.otpId, 42);

  // Tampered payload rejected
  const [payloadPart, sigPart] = token.split('.');
  const tamperedPayload = Buffer.from(
    JSON.stringify({
      otpId: 43,
      mobileNumber: '01711000101',
      purpose: 'staff_invitation',
      invitationId,
      exp: nowSec + 300,
    })
  ).toString('base64url');
  assert.equal(
    await verifyOtpProof(TEST_PROOF_SECRET, `${tamperedPayload}.${sigPart}`, {
      mobileNumber: '01711000101',
      purpose: 'staff_invitation',
      invitationId,
    }),
    null
  );

  // Tampered signature rejected
  assert.equal(
    await verifyOtpProof(TEST_PROOF_SECRET, `${payloadPart}.tampered`, {
      mobileNumber: '01711000101',
      purpose: 'staff_invitation',
      invitationId,
    }),
    null
  );

  // Mismatched mobile, purpose, or invitationId rejected
  assert.equal(
    await verifyOtpProof(TEST_PROOF_SECRET, token, {
      mobileNumber: '01811000202',
      purpose: 'staff_invitation',
      invitationId,
    }),
    null
  );
  assert.equal(
    await verifyOtpProof(TEST_PROOF_SECRET, token, {
      mobileNumber: '01711000101',
      purpose: 'owner_registration',
    }),
    null
  );
  assert.equal(
    await verifyOtpProof(TEST_PROOF_SECRET, token, {
      mobileNumber: '01711000101',
      purpose: 'staff_invitation',
      invitationId: '22222222-2222-4222-8222-222222222222',
    }),
    null
  );

  // Expired proof rejected
  const expiredToken = await signOtpProof(TEST_PROOF_SECRET, {
    otpId: 42,
    mobileNumber: '01711000101',
    purpose: 'password_reset',
    exp: nowSec - 1,
  });
  assert.equal(
    await verifyOtpProof(TEST_PROOF_SECRET, expiredToken, {
      mobileNumber: '01711000101',
      purpose: 'password_reset',
    }),
    null
  );
});

test('Console SMS adapter never logs raw OTP and refuses execution in production', async () => {
  const loggedLines = [];
  const origInfo = console.info;
  console.info = (...args) => {
    loggedLines.push(args.map(String).join(' '));
  };

  try {
    const devConfig = {
      supabaseUrl: 'http://127.0.0.1:54321',
      supabaseAnonKey: 'anon',
      supabaseServiceRoleKey: 'service',
      otpProofSecret: TEST_PROOF_SECRET,
      smsProvider: 'console',
      smsGatewayUrl: '',
      smsGatewayApiKey: '',
      smsGatewayAuthHeader: 'Authorization',
      smsGatewayAuthScheme: 'Bearer',
      smsSenderId: 'ServiceBondhu',
      smsWebhookSecret: '',
      smsTimeoutMs: 5000,
      allowedOrigins: ['http://127.0.0.1:5173'],
      isProduction: false,
    };

    const secretOtp = '739204';
    const adapter = createSmsAdapter(devConfig);
    const result = await adapter.sendOtpSms({
      toLocalMobile: '01711000101',
      toE164: '+8801711000101',
      otpCode: secretOtp,
      purpose: 'owner_registration',
      ttlMinutes: 5,
      correlationId: 'corr-123',
    });

    assert.equal(result.delivered, true);
    assert.equal(result.provider, 'console');
    assert.equal(loggedLines.length, 1);
    assert.ok(loggedLines[0].includes('017****0101'));
    assert.equal(loggedLines[0].includes(secretOtp), false);
    assert.equal(loggedLines[0].includes('01711000101'), false);

    // Production guard
    const prodAdapter = createSmsAdapter({ ...devConfig, isProduction: true });
    await assert.rejects(
      () =>
        prodAdapter.sendOtpSms({
          toLocalMobile: '01711000101',
          toE164: '+8801711000101',
          otpCode: secretOtp,
          purpose: 'owner_registration',
          ttlMinutes: 5,
          correlationId: 'corr-prod',
        }),
      (err) => err instanceof SmsDeliveryError && err.message.includes('prohibited in production')
    );
  } finally {
    console.info = origInfo;
  }
});

test('Generic HTTP / webhook SMS adapter posts expected payload and handles failures', async () => {
  const received = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (req.url === '/fail') {
        res.writeHead(503, { 'Content-Type': 'text/plain' });
        res.end('Upstream busy');
        return;
      }
      received.push({ headers: req.headers, body: JSON.parse(raw) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ messageId: 'gw-msg-1' }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const adapter = createSmsAdapter({
      supabaseUrl: 'http://127.0.0.1:54321',
      supabaseAnonKey: 'anon',
      supabaseServiceRoleKey: 'service',
      otpProofSecret: TEST_PROOF_SECRET,
      smsProvider: 'generic_http',
      smsGatewayUrl: `${baseUrl}/send`,
      smsGatewayApiKey: 'test-gw-key',
      smsGatewayAuthHeader: 'Authorization',
      smsGatewayAuthScheme: 'Bearer',
      smsSenderId: 'ServiceBondhu',
      smsWebhookSecret: 'hook-sec-1',
      smsTimeoutMs: 3000,
      allowedOrigins: ['http://127.0.0.1:5173'],
      isProduction: false,
    });

    const res = await adapter.sendOtpSms({
      toLocalMobile: '01811000202',
      toE164: '+8801811000202',
      otpCode: '482910',
      purpose: 'password_reset',
      ttlMinutes: 5,
      correlationId: 'corr-gw-1',
    });

    assert.equal(res.delivered, true);
    assert.equal(res.messageId, 'gw-msg-1');
    assert.equal(received.length, 1);
    assert.equal(received[0].headers.authorization, 'Bearer test-gw-key');
    assert.equal(received[0].headers['x-sms-webhook-secret'], 'hook-sec-1');
    assert.equal(received[0].body.to, '+8801811000202');
    assert.ok(received[0].body.message.includes('482910'));

    const failingAdapter = createSmsAdapter({
      supabaseUrl: 'http://127.0.0.1:54321',
      supabaseAnonKey: 'anon',
      supabaseServiceRoleKey: 'service',
      otpProofSecret: TEST_PROOF_SECRET,
      smsProvider: 'webhook',
      smsGatewayUrl: `${baseUrl}/fail`,
      smsGatewayApiKey: '',
      smsGatewayAuthHeader: 'Authorization',
      smsGatewayAuthScheme: 'Bearer',
      smsSenderId: 'ServiceBondhu',
      smsWebhookSecret: '',
      smsTimeoutMs: 3000,
      allowedOrigins: ['http://127.0.0.1:5173'],
      isProduction: false,
    });

    await assert.rejects(
      () =>
        failingAdapter.sendOtpSms({
          toLocalMobile: '01811000202',
          toE164: '+8801811000202',
          otpCode: '482910',
          purpose: 'password_reset',
          ttlMinutes: 5,
          correlationId: 'corr-fail',
        }),
      (err) => err instanceof SmsDeliveryError && err.message.includes('HTTP 503')
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('UUID and client IP parsing helpers validate strict formats', () => {
  assert.equal(isValidUuid('11111111-1111-4111-8111-111111111111'), true);
  assert.equal(isValidUuid('not-a-uuid'), false);

  const req = new Request('https://example.test', {
    headers: { 'x-forwarded-for': '103.112.54.10, 10.0.0.1' },
  });
  assert.equal(getClientIp(req), '103.112.54.10');

  const badIpReq = new Request('https://example.test', {
    headers: { 'x-forwarded-for': 'not an ip!' },
  });
  assert.equal(getClientIp(badIpReq), null);
});
