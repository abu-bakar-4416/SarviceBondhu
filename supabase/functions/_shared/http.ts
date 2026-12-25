export type ErrorCode =
  | 'METHOD_NOT_ALLOWED'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'OTP_INVALID'
  | 'OTP_EXPIRED'
  | 'OTP_LOCKED'
  | 'OTP_ALREADY_USED'
  | 'OTP_NOT_FOUND'
  | 'OTP_PROOF_INVALID'
  | 'INVITATION_NOT_FOUND'
  | 'INVITATION_INVALID'
  | 'INVITATION_EXPIRED'
  | 'SHOP_NOT_ACTIVE'
  | 'ACCOUNT_NOT_FOUND'
  | 'ACCOUNT_DISABLED'
  | 'UNAUTHORIZED'
  | 'CONFLICT'
  | 'SMS_DELIVERY_FAILED'
  | 'INTERNAL_ERROR';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function buildCorsHeaders(req: Request, allowedOrigins: string[]): Record<string, string> {
  const requestOrigin = req.headers.get('origin')?.trim() ?? '';
  const originHeader =
    requestOrigin && allowedOrigins.includes(requestOrigin)
      ? requestOrigin
      : allowedOrigins[0] ?? 'http://127.0.0.1:5173';

  return {
    'Access-Control-Allow-Origin': originHeader,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  allowedOrigins: string[],
  status: number,
  body: Record<string, unknown>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req, allowedOrigins),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Pragma': 'no-cache',
    },
  });
}

export function jsonError(
  req: Request,
  allowedOrigins: string[],
  status: number,
  code: ErrorCode,
  message: string,
  extra?: Record<string, unknown>
): Response {
  return jsonResponse(req, allowedOrigins, status, {
    success: false,
    error: {
      code,
      message,
      ...(extra ?? {}),
    },
  });
}

export async function parseJsonBody<T extends Record<string, unknown>>(
  req: Request
): Promise<T | null> {
  try {
    const text = await req.text();
    if (!text || text.length > 32768) {
      return null;
    }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization')?.trim() ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function getClientIp(req: Request): string | null {
  const candidates = [
    req.headers.get('cf-connecting-ip'),
    req.headers.get('x-real-ip'),
    req.headers.get('x-forwarded-for')?.split(',')[0],
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed && /^[0-9a-fA-F:.]{3,45}$/.test(trimmed)) {
      return trimmed;
    }
  }
  return null;
}
