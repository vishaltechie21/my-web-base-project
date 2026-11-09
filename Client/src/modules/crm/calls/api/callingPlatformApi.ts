import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

export type ActiveCallingPlatforms = {
  tata: boolean
  callerdesk: boolean
}

export async function fetchActiveCallingPlatforms(): Promise<ActiveCallingPlatforms> {
  const res = await fetch(`${API_BASE_URL}/api/calling/platforms`, {
    headers: getAuthHeaders()
  })
  const body = (await res.json()) as {
    success?: boolean
    platforms?: ActiveCallingPlatforms
    error?: string
  }
  if (!res.ok || !body.success) {
    throw new Error(body.error || 'Failed to load calling platforms')
  }
  return body.platforms ?? { tata: false, callerdesk: false }
}
