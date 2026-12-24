import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = (import.meta as { env?: Record<string, string | undefined> }).env;
const url = env?.VITE_SUPABASE_URL?.trim() || '';
const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const configured = Boolean(url && anonKey);

/**
 * When VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are present (.env.local),
 * this connects directly to the production Supabase backend.
 * When absent (e.g. preview sandbox), the app seamlessly runs in local demo mode.
 */
export const supabase: SupabaseClient = createClient(
  configured ? url : 'https://placeholder.local.invalid',
  configured ? anonKey : 'public-demo-anon-key',
  {
    auth: {
      persistSession: configured,
      autoRefreshToken: configured,
      detectSessionInUrl: configured
    }
  }
);
