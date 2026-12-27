import { useInAppWhatsApp } from '@shared/hooks/useInAppWhatsApp'
import type { WhatsAppDraft } from '@shared/utils/whatsapp'
import { Button, type ButtonProps } from './Button'

export interface WhatsAppButtonProps {
  phone?: string | null
  name?: string | null
  source?: WhatsAppDraft['source']
  /** Built on the click, so a table does not write every row's message. */
  message: () => string
  label?: string
  size?: ButtonProps['size']
  /** Just the icon, for table rows. */
  iconOnly?: boolean
}

/**
 * Shared WhatsApp action used across Hospital, HRMS, and CRM.
 * - CRM users with WhatsApp access open the in-app WhatsApp view with the message pre-filled.
 * - All other users see the "Sign in to CRM to send WhatsApp" modal (no new tab to WhatsApp Web).
 */
export function WhatsAppButton({
  phone,
  name,
  source,
  message,
  label = 'WhatsApp',
  size = 'sm',
  iconOnly = false,
}: WhatsAppButtonProps) {
  const { openInAppWhatsApp, gateModal } = useInAppWhatsApp()

  return (
    <>
      <Button
        variant="secondary"
        size={size}
        iconOnly={iconOnly}
        icon="fab fa-whatsapp text-emerald-600"
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        onClick={(event) => {
          event.stopPropagation()
          openInAppWhatsApp({
            phone,
            name: name ?? null,
            message: message(),
            source,
            label,
          })
        }}
      >
        {iconOnly ? undefined : label}
      </Button>
      {gateModal}
    </>
  )
}

export default WhatsAppButton
