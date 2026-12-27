import { normalizePhone } from './phoneUtils'

export const WHATSAPP_VIEW_PATH = '/integrations/whatsapp/conversations'
const DRAFT_STORAGE_KEY = 'pending_whatsapp_draft'

export interface WhatsAppDraft {
  phone?: string | null
  name?: string | null
  message: string
  source?: 'hospital' | 'crm' | 'hrms' | 'other'
  label?: string
  returnTo?: string
  createdAt?: number
}

/** WhatsApp's number format, or null when this cannot be an Indian or full international number. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const digits = normalizePhone(phone).replace(/^0+/, '')
  if (digits.length === 10) return `91${digits}`
  return digits.length > 10 && digits.length <= 15 ? digits : null
}

/** Opens external WhatsApp Web with the message typed in. Used only for public patient-facing links. */
export function openWhatsApp(phone: string | null | undefined, message: string) {
  window.open(`https://wa.me/${whatsappNumber(phone) ?? ''}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
}

export function saveWhatsAppDraft(draft: WhatsAppDraft): void {
  try {
    sessionStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ ...draft, createdAt: Date.now() }),
    )
  } catch {
    // sessionStorage unavailable (private browsing quota etc.)
  }
}

export function readWhatsAppDraft(): WhatsAppDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as WhatsAppDraft
    if (!parsed || typeof parsed.message !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

export function clearWhatsAppDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // ignore
  }
}

export function buildWhatsAppViewUrl(draft: Pick<WhatsAppDraft, 'phone' | 'name' | 'source'>): string {
  const params = new URLSearchParams()
  const normalized = whatsappNumber(draft.phone)
  if (normalized) params.set('phone', normalized)
  if (draft.name?.trim()) params.set('name', draft.name.trim())
  if (draft.source) params.set('source', draft.source)
  const qs = params.toString()
  return qs ? `${WHATSAPP_VIEW_PATH}?${qs}` : WHATSAPP_VIEW_PATH
}
