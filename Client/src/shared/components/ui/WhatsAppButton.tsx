import { openWhatsApp } from '@shared/utils/whatsapp'
import { Button, type ButtonProps } from './Button'

export interface WhatsAppButtonProps {
  phone?: string | null
  /** Built on the click, so a table does not write every row's message. */
  message: () => string
  label?: string
  size?: ButtonProps['size']
  /** Just the icon, for table rows. */
  iconOnly?: boolean
}

/** Opens WhatsApp with a ready message. Nothing is sent until the person presses Send there. */
export function WhatsAppButton({ phone, message, label = 'WhatsApp', size = 'sm', iconOnly = false }: WhatsAppButtonProps) {
  return (
    <Button
      variant="secondary"
      size={size}
      iconOnly={iconOnly}
      icon="fab fa-whatsapp text-emerald-600"
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      onClick={(event) => {
        event.stopPropagation()
        openWhatsApp(phone, message())
      }}
    >
      {iconOnly ? undefined : label}
    </Button>
  )
}

export default WhatsAppButton
