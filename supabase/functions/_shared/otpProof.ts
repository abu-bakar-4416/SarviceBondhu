export type OtpPurpose = 'owner_registration' | 'staff_invitation' | 'password_reset';

export const ALLOWED_OTP_PURPOSES: readonly OtpPurpose[] = [
  'owner_registration',
  'staff_invitation',
  'password_reset',
];

export interface OtpVerificationProofPayload {
  otpId: number;
  mobileNumber: string;
  purpose: OtpPurpose;
  invitationId?: string;
  iat: number;
  exp: number;
  jti: string;
}

/**
 * Generates an unbiased cryptographic numeric OTP string using rejection sampling.
 */
export function generateSecureOtpCode(length = 6): string {
  if (length < 4 || length > 8) {
    throw new Error('OTP length must be between 4 and 8 digits.');
  }
  const mod = 10 ** length;
  const maxUnbiased = Math.floor(0x100000000 / mod) * mod;
  const buf = new Uint32Array(1);

  while (true) {
    crypto.getRandomValues(buf);
    const val = buf[0];
    if (val < maxUnbiased) {
      return String(val % mod).padStart(length, '0');
    }
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/')
      + '='.repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string, usages: KeyUsage[]): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usages
  );
}

/**
 * Signs a short-lived HMAC-SHA256 verification proof token binding otp_id,
 * mobile number, purpose, and optional invitationId after OTP verification.
 */
export async function signOtpProof(
  secret: string,
  input: Omit<OtpVerificationProofPayload, 'iat' | 'jti'>
): Promise<string> {
  const payload: OtpVerificationProofPayload = {
    ...input,
    iat: Math.floor(Date.now() / 1000),
    jti: crypto.randomUUID(),
  };

  const payloadEncoded = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret, ['sign']);
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payloadEncoded)
  );
  const sigEncoded = toBase64Url(new Uint8Array(signature));
  return `${payloadEncoded}.${sigEncoded}`;
}

/**
 * Verifies HMAC signature, expiration, purpose, mobileNumber, and optional invitationId.
 */
export async function verifyOtpProof(
  secret: string,
  token: string,
  expected: {
    mobileNumber: string;
    purpose: OtpPurpose;
    invitationId?: string;
  }
): Promise<OtpVerificationProofPayload | null> {
  if (typeof token !== 'string' || !token.includes('.')) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [payloadEncoded, sigEncoded] = parts;
  const sigBytes = fromBase64Url(sigEncoded);
  if (!sigBytes) {
    return null;
  }

  const key = await importHmacKey(secret, ['verify']);
  const isValidSig = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    new TextEncoder().encode(payloadEncoded)
  );
  if (!isValidSig) {
    return null;
  }

  const payloadBytes = fromBase64Url(payloadEncoded);
  if (!payloadBytes) {
    return null;
  }

  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as OtpVerificationProofPayload;
    const nowSec = Math.floor(Date.now() / 1000);

    if (
      typeof parsed.otpId !== 'number' ||
      !Number.isInteger(parsed.otpId) ||
      parsed.otpId <= 0 ||
      parsed.mobileNumber !== expected.mobileNumber ||
      parsed.purpose !== expected.purpose ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }

    if (
      parsed.invitationId &&
      expected.invitationId &&
      parsed.invitationId !== expected.invitationId
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}
