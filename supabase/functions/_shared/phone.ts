const BD_MOBILE_REGEX = /^01[3-9][0-9]{8}$/;

/**
 * Mirrors PostgreSQL private.normalize_bd_mobile() into 11-digit 01XXXXXXXXX format.
 */
export function normalizeBdMobile(input: unknown): string | null {
  if (typeof input !== 'string') {
    return null;
  }

  let clean = input.trim().replace(/[\s\-()]/g, '');
  if (clean.startsWith('+88')) {
    clean = clean.slice(3);
  } else if (clean.startsWith('88') && clean.length === 13) {
    clean = clean.slice(2);
  }

  return BD_MOBILE_REGEX.test(clean) ? clean : null;
}

/**
 * Converts normalized 01XXXXXXXXX number to E.164 +8801XXXXXXXXX for Supabase Auth.
 */
export function toE164BdMobile(localMobile: string): string {
  const normalized = normalizeBdMobile(localMobile);
  if (!normalized) {
    throw new Error('Cannot convert invalid Bangladeshi mobile number to E.164.');
  }
  return `+88${normalized}`;
}

/**
 * Masks mobile numbers for logs and client acknowledgments (e.g., 017****0101).
 */
export function maskMobile(localMobile: string): string {
  const normalized = normalizeBdMobile(localMobile);
  if (!normalized) {
    return '***';
  }
  return `${normalized.slice(0, 3)}****${normalized.slice(-4)}`;
}
