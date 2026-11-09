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

  try {
    const response = await fetch(`${API_BASE_URL}/api/public-config`)
    if (!response.ok) {
      return
    }

    const body = (await response.json()) as {
      success?: boolean
      data?: RuntimePublicConfig
    }

    if (body.success && body.data) {
      window.__VISHRAY_PUBLIC_CONFIG__ = {
        supabaseUrl: body.data.supabaseUrl,
        supabaseAnonKey: body.data.supabaseAnonKey,
        firebase: body.data.firebase
      }
    }
  } catch {
    // Ignore runtime config fetch errors and fall back to Vite env when present.
  }
}
