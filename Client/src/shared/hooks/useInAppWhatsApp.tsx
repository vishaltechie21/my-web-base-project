import { useCallback, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@core/auth/auth-context'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { useProfile } from '@shared/hooks/useProfile'
import { useFeatures } from '@shared/hooks/useFeatures'
import { canAccessCrmModule } from '@shared/utils/resolveHomeRoute'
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
 * Shared hook to open the project's in-app WhatsApp view from any module
 * (Hospital, HRMS, CRM, Accounts) without opening external WhatsApp Web tabs.
 * Users without CRM WhatsApp access see the "Sign in to CRM" modal.
 */
export function useInAppWhatsApp() {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated } = useAuth()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const { hasFeature } = useFeatures()
  const { can } = useAuthorizationAccess()

  const [gateDraft, setGateDraft] = useState<WhatsAppDraft | null>(null)

  const openInAppWhatsApp = useCallback(
    (input: Omit<WhatsAppDraft, 'returnTo'>) => {
      const draft: WhatsAppDraft = {
        ...input,
        source: input.source ?? inferSource(location.pathname),
        returnTo: `${location.pathname}${location.search}`,
      }

      const crmAllowed =
        isAuthenticated &&
        canAccessCrmModule(profile ?? null, hasPermission, hasFeature, can)
      const hasWhatsAppAccess =
        crmAllowed &&
        hasFeature('integrations') &&
        (profile?.role === 'organization' ||
          profile?.role === 'administrator' ||
          hasPermission('access_whatsapp'))

      if (hasWhatsAppAccess) {
        saveWhatsAppDraft(draft)
        navigate(buildWhatsAppViewUrl(draft))
        return
      }

      setGateDraft(draft)
    },
    [can, hasFeature, hasPermission, isAuthenticated, location.pathname, location.search, navigate, profile],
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
