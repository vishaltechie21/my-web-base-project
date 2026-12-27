import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import {
  buildWhatsAppViewUrl,
  saveWhatsAppDraft,
  whatsappNumber,
  type WhatsAppDraft,
} from '@shared/utils/whatsapp'
import { Modal } from './Modal'
import { Button } from './Button'

export interface WhatsAppCrmGateModalProps {
  open: boolean
  draft: WhatsAppDraft | null
  onClose: () => void
}

/**
 * Shown whenever a user without CRM WhatsApp access (e.g., Hospital-only or HRMS user)
 * clicks WhatsApp. Keeps everything inside the project instead of opening WhatsApp Web.
 */
export function WhatsAppCrmGateModal({ open, draft, onClose }: WhatsAppCrmGateModalProps) {
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)

  if (!open || !draft) return null

  const formattedPhone = whatsappNumber(draft.phone) ?? (draft.phone?.trim() || '')
  const targetUrl = buildWhatsAppViewUrl(draft)

  const handleSignInToCrm = () => {
    saveWhatsAppDraft(draft)
    onClose()
    navigate(`/login?new=1&redirect=${encodeURIComponent(targetUrl)}`)
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft.message)
      setCopied(true)
      toast.success('Message copied to clipboard')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = draft.message
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      setCopied(true)
      toast.success('Message copied to clipboard')
      window.setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="Sign in to CRM to send WhatsApp"
      subtitle="Messages are sent inside the project's CRM WhatsApp view"
      icon="fa-brands fa-whatsapp"
      size="md"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={copied ? 'fa-solid fa-check text-emerald-600' : 'fa-regular fa-copy'}
            onClick={() => void handleCopy()}
          >
            {copied ? 'Copied' : 'Copy message'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon="fa-solid fa-right-to-bracket"
            onClick={handleSignInToCrm}
          >
            Sign in to CRM
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
          <i className="fa-solid fa-circle-info mt-0.5 text-amber-600" aria-hidden="true" />
          <p className="leading-relaxed">
            Your current account does not have access to the <strong>CRM WhatsApp view</strong>.
            Sign in to a CRM account with WhatsApp access to open the chat inside this app and send
            the message directly.
          </p>
        </div>

        {(draft.name || formattedPhone) && (
          <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <i className="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-neutral-900">
                {draft.name || 'WhatsApp recipient'}
              </p>
              <p className="truncate font-mono text-xs text-neutral-500">
                {formattedPhone ? `+${formattedPhone.replace(/^\+/, '')}` : 'Choose recipient inside CRM'}
              </p>
            </div>
          </div>
        )}

        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
            Ready message
          </p>
          <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-neutral-800">
            {draft.message || '—'}
          </div>
        </div>
      </div>
    </Modal>
  )
}

export default WhatsAppCrmGateModal
