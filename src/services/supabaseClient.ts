import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const supabaseUrl = metaEnv?.VITE_SUPABASE_URL?.trim() ?? '';
const supabasePublicKey =
  metaEnv?.VITE_SUPABASE_ANON_KEY?.trim() ||
  metaEnv?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  '';

/**
 * Indicates whether public Supabase browser environment variables are present.
 * Note: Only `VITE_SUPABASE_URL` and the public anon/publishable key may ever
 * be configured on the frontend. Never expose `service_role` keys here.
 */
export const isSupabaseConfigured: boolean = Boolean(
  supabaseUrl && supabasePublicKey
);

/**
 * Explicit public demo deployment switch. Set `VITE_DEMO_MODE=true` only for a
 * shareable demo link that must open the mock-data workspace without Supabase.
 * Real production deployments must leave this unset and configure Supabase.
 */
export const isDemoModeEnabled: boolean =
  metaEnv?.VITE_DEMO_MODE?.trim().toLowerCase() === 'true';

export const isProductionConfigMissing: boolean = Boolean(
  metaEnv?.PROD && !isSupabaseConfigured && !isDemoModeEnabled
);

/**
 * Singleton Supabase client initialized only when environment variables exist.
 * Remains `null` in mock-data preview mode without `.env.local` so the UI runs safely.
 */
export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabasePublicKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Returns the configured Supabase client or throws a clear configuration error
 * for future backend-connected services.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      'Supabase client is not configured. Copy .env.example to .env.local and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  return supabase;
}
