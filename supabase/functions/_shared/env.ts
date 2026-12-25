import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ServerAuthConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  otpProofSecret: string;
  smsProvider: string;
  smsGatewayUrl: string;
  smsGatewayApiKey: string;
  smsGatewayAuthHeader: string;
  smsGatewayAuthScheme: string;
  smsSenderId: string;
  smsWebhookSecret: string;
  smsTimeoutMs: number;
  allowedOrigins: string[];
  isProduction: boolean;
}

const DEFAULT_ALLOWED_ORIGINS = [
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://localhost:3000',
];

function requireEnv(name: string): string {
  const value = Deno.env.get(name)?.trim() ?? '';
  if (!value) {
    throw new Error(`Missing required server environment variable: ${name}`);
  }
  return value;
}

async function deriveSubkey(masterSecret: string, label: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(masterSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(label));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getServerConfig(): Promise<ServerAuthConfig> {
  const supabaseUrl = requireEnv('SUPABASE_URL');
  const supabaseAnonKey = requireEnv('SUPABASE_ANON_KEY');
  const supabaseServiceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');

  const isProduction =
    Boolean(Deno.env.get('DENO_DEPLOYMENT_ID')) ||
    Deno.env.get('APP_ENV')?.trim().toLowerCase() === 'production';

  const explicitProofSecret = Deno.env.get('OTP_PROOF_SECRET')?.trim() ?? '';
  if (isProduction && explicitProofSecret.length < 32) {
    throw new Error('OTP_PROOF_SECRET (min 32 chars) must be set in production.');
  }

  const otpProofSecret =
    explicitProofSecret.length >= 32
      ? explicitProofSecret
      : await deriveSubkey(supabaseServiceRoleKey, 'servicebondhu:otp-verification-proof:v1');

  const rawTimeout = Number.parseInt(Deno.env.get('SMS_TIMEOUT_MS') ?? '8000', 10);
  const smsTimeoutMs = Number.isFinite(rawTimeout) && rawTimeout >= 1000 && rawTimeout <= 30000
    ? rawTimeout
    : 8000;

  const rawOrigins = Deno.env.get('ALLOWED_ORIGINS')?.trim() ?? '';
  const allowedOrigins = rawOrigins
    ? rawOrigins.split(',').map((item) => item.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS;

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    otpProofSecret,
    smsProvider: (Deno.env.get('SMS_PROVIDER')?.trim() || 'console').toLowerCase(),
    smsGatewayUrl: Deno.env.get('SMS_GATEWAY_URL')?.trim() ?? Deno.env.get('SMS_WEBHOOK_URL')?.trim() ?? '',
    smsGatewayApiKey: Deno.env.get('SMS_GATEWAY_API_KEY')?.trim() ?? '',
    smsGatewayAuthHeader: Deno.env.get('SMS_GATEWAY_AUTH_HEADER')?.trim() || 'Authorization',
    smsGatewayAuthScheme: Deno.env.get('SMS_GATEWAY_AUTH_SCHEME')?.trim() || 'Bearer',
    smsSenderId: Deno.env.get('SMS_SENDER_ID')?.trim() || 'ServiceBondhu',
    smsWebhookSecret: Deno.env.get('SMS_WEBHOOK_SECRET')?.trim() ?? '',
    smsTimeoutMs,
    allowedOrigins,
    isProduction,
  };
}

/**
 * Creates a strictly server-side Supabase client with service_role privileges.
 * Never expose this client or its key to browser code.
 */
export function createAdminClient(config: ServerAuthConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Creates a stateless anon Supabase client for validating existing user credentials
 * (signInWithPassword / getUser) without leaking session state across requests.
 */
export function createStatelessAnonClient(config: ServerAuthConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
