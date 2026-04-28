
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../supabase/types/database.types';
import { getRuntimePublicConfig } from '../config/runtimeConfig';

const runtimeConfig = getRuntimePublicConfig();
const supabaseUrl = runtimeConfig?.supabaseUrl || '';
const supabaseAnonKey = runtimeConfig?.supabaseAnonKey || '';
const resolvedSupabaseUrl = supabaseUrl || 'https://placeholder.supabase.co';
const resolvedSupabaseAnonKey = supabaseAnonKey || 'placeholder-anon-key';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('[supabase] Missing SUPABASE_URL or SUPABASE_ANON_KEY');
}

export const supabase = createClient<Database>(resolvedSupabaseUrl, resolvedSupabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
