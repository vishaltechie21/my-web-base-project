import { normalizePhone } from './phoneUtils'

/** WhatsApp's number format, or null when this cannot be an Indian or full international number. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const digits = normalizePhone(phone).replace(/^0+/, '')
  if (digits.length === 10) return `91${digits}`
  return digits.length > 10 && digits.length <= 15 ? digits : null
}

/** Opens WhatsApp with the message typed in. The person still presses Send. */
export function openWhatsApp(phone: string | null | undefined, message: string) {
  // Without a number, WhatsApp asks which contact to send it to.
  window.open(`https://wa.me/${whatsappNumber(phone) ?? ''}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
}
