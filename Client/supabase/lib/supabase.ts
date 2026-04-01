import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.types'
import { getRuntimePublicConfig } from '../../src/config/runtimeConfig'

const runtimeConfig = getRuntimePublicConfig()

const supabaseUrl =
  runtimeConfig?.supabaseUrl ||
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  ''

const supabaseAnonKey =
  runtimeConfig?.supabaseAnonKey ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  ''

const resolvedSupabaseUrl = supabaseUrl || 'https://placeholder.supabase.co'
const resolvedSupabaseAnonKey = supabaseAnonKey || 'placeholder-anon-key'

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('[supabase] Missing SUPABASE_URL or SUPABASE_ANON_KEY')
}

export const supabase = createClient<Database>(resolvedSupabaseUrl, resolvedSupabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

export async function connectivityCheck(): Promise<boolean> {
  if (!supabaseUrl || !supabaseAnonKey) {
    return false
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any).from('_introspection').select('*').limit(1)
    if (error) return true
    return true
  } catch {
    return false
  }
}