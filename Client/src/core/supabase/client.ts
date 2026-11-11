
import { createClient } from '@supabase/supabase-js';
import { getRuntimePublicConfig } from '@shared/config/runtimeConfig';

const runtimeConfig = getRuntimePublicConfig();
const supabaseUrl =
  runtimeConfig?.supabaseUrl ||
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  '';
const supabaseAnonKey =
  runtimeConfig?.supabaseAnonKey ||
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  '';
const resolvedSupabaseUrl = supabaseUrl || 'https://placeholder.supabase.co';
const resolvedSupabaseAnonKey = supabaseAnonKey || 'placeholder-anon-key';

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('[supabase] Missing SUPABASE_URL or SUPABASE_ANON_KEY. Supabase client initialized with placeholder credentials. Requests requiring database/auth will fail.');
}

export const supabase = createClient(resolvedSupabaseUrl, resolvedSupabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
