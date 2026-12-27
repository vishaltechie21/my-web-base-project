import { useCallback, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@core/auth/auth-context'
import {
  buildWhatsAppViewUrl,
  saveWhatsAppDraft,
  type WhatsAppDraft,
} from '@shared/utils/whatsapp'
import { WhatsAppCrmGateModal } from '@shared/components/ui/WhatsAppCrmGateModal'

function inferSource(pathname: string): WhatsAppDraft['source'] {
  if (pathname.startsWith('/hospital')) return 'hospital'
  if (pathname.startsWith('/hrms') || pathname.startsWith('/hr') || pathname.startsWith('/org/hr')) {
    return 'hrms'
  }
  if (pathname.startsWith('/integrations') || pathname.startsWith('/leads') || pathname.startsWith('/deals')) {
    return 'crm'
  }
  return 'other'
}

/**
 * Shared hook to open the project's in-app WhatsApp view (/whatsapp) from ANY module
 * (Hospital, HRMS, Accounts, CRM) without requiring full CRM access and without
 * opening external WhatsApp Web tabs.
 */
export function useInAppWhatsApp() {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated } = useAuth()

  const [gateDraft, setGateDraft] = useState<WhatsAppDraft | null>(null)

  const openInAppWhatsApp = useCallback(
    (input: Omit<WhatsAppDraft, 'returnTo'>) => {
      const draft: WhatsAppDraft = {
        ...input,
        source: input.source ?? inferSource(location.pathname),
        returnTo: `${location.pathname}${location.search}`,
      }

      if (isAuthenticated) {
        saveWhatsAppDraft(draft)
        navigate(buildWhatsAppViewUrl(draft))
        return
      }

      setGateDraft(draft)
    },
    [isAuthenticated, location.pathname, location.search, navigate],
  )

  const gateModal = (
    <WhatsAppCrmGateModal
      open={gateDraft !== null}
      draft={gateDraft}
      onClose={() => setGateDraft(null)}
    />
  )

  return { openInAppWhatsApp, gateModal }
}
