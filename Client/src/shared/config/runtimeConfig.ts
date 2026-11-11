import { API_BASE_URL } from '@core/http/api'

export type RuntimePublicConfig = {
  supabaseUrl?: string | null
  supabaseAnonKey?: string | null
  firebase?: {
    apiKey?: string | null
    authDomain?: string | null
    projectId?: string | null
    storageBucket?: string | null
    messagingSenderId?: string | null
    appId?: string | null
  }
}

declare global {
  interface Window {
    __VISHRAY_PUBLIC_CONFIG__?: RuntimePublicConfig
  }
}

export function getRuntimePublicConfig(): RuntimePublicConfig | undefined {
  if (typeof window === 'undefined') return undefined
  return window.__VISHRAY_PUBLIC_CONFIG__
}

export async function loadRuntimePublicConfig(): Promise<void> {
  if (typeof window === 'undefined') return
  if (window.__VISHRAY_PUBLIC_CONFIG__) return

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)

  try {
    const response = await fetch(`${API_BASE_URL}/api/public-config`, {
      signal: controller.signal,
    })
    if (!response.ok) {
      console.warn(`[runtimeConfig] Failed to fetch public config: HTTP ${response.status}`)
      applyFallbackConfig()
      return
    }

    const body = (await response.json()) as {
      success?: boolean
      data?: RuntimePublicConfig
    }

    if (body.success && body.data) {
      const supabaseUrl = body.data.supabaseUrl || (import.meta.env.VITE_SUPABASE_URL as string | undefined) || null
      const supabaseAnonKey = body.data.supabaseAnonKey || (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || null

      if (!supabaseUrl || !supabaseAnonKey) {
        console.warn('[runtimeConfig] Backend returned empty Supabase credentials; falling back to build-time env if present')
      }

      window.__VISHRAY_PUBLIC_CONFIG__ = {
        supabaseUrl,
        supabaseAnonKey,
        firebase: body.data.firebase,
      }
    } else {
      applyFallbackConfig()
    }
  } catch (err) {
    console.warn('[runtimeConfig] Error loading runtime config, using build-time fallback:', err)
    applyFallbackConfig()
  } finally {
    clearTimeout(timer)
  }
}

function applyFallbackConfig() {
  if (typeof window === 'undefined') return
  if (window.__VISHRAY_PUBLIC_CONFIG__) return

  const fallbackUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || null
  const fallbackKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || null

  if (!fallbackUrl || !fallbackKey) {
    console.warn('[runtimeConfig] No build-time VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY found in fallback')
  }

  window.__VISHRAY_PUBLIC_CONFIG__ = {
    supabaseUrl: fallbackUrl,
    supabaseAnonKey: fallbackKey,
  }
}
