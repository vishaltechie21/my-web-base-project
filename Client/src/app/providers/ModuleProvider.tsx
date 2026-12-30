import { useState, useEffect, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { ModuleContext, type ModuleType } from './module-context'
import { usePermissions } from '@core/auth/permissions-context'
import { useFeatures } from '@shared/hooks/useFeatures'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { useAuth } from '@core/auth/auth-context'
import {
  canAccessCrmModule,
  canAccessHrmsModule,
  resolveCrmEntryRoute,
  resolveHomeRoute,
} from '@shared/utils/resolveHomeRoute'
import { hasRolePrefix, toCanonicalPath } from '@shared/utils/canonicalRoutes'

const PUBLIC_PATHS = new Set(['/login', '/hospital/login', '/privacy', '/terms', '/support'])

export function ModuleProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { can, isLoading: authLoading } = useAuthorizationAccess()

  const accessResolving =
    profileLoading || permissionsLoading || featuresLoading || authLoading

  const [activeModule, setActiveModuleState] = useState<ModuleType>('crm')

  const determineModuleFromRoute = useCallback((pathname: string): ModuleType => {
    if (
      pathname.startsWith('/hrms') ||
      pathname.startsWith('/hr') ||
      pathname.startsWith('/org/hr') ||
      pathname.startsWith('/feedback')
    ) {
      return 'hrms'
    }
    if (pathname.startsWith('/accounts')) {
      return 'accounts'
    }
    if (pathname.startsWith('/hospital')) {
      return 'hospital'
    }
    if (pathname.startsWith('/factory')) {
      return 'factory'
    }
    return 'crm'
  }, [])

  useEffect(() => {
    const pathname = location.pathname
    const fullPath = `${pathname}${location.search}`

    if (PUBLIC_PATHS.has(pathname) || /^\/(dr|lab-report)\//.test(pathname)) {
      return
    }

    if (!isAuthenticated || !profile) {
      return
    }

    if (accessResolving) {
      return
    }

    if (hasRolePrefix(pathname)) {
      const canonical = toCanonicalPath(fullPath, profile?.role)
      if (canonical !== fullPath) {
        navigate(canonical, { replace: true })
        return
      }
    }

    const module = determineModuleFromRoute(pathname)
    const crmAllowed = canAccessCrmModule(profile ?? null, hasPermission, hasFeature, can)
    const hrmsAllowed = canAccessHrmsModule(profile ?? null, hasPermission, hasFeature)
    const home = resolveHomeRoute(profile ?? null, hasPermission, hasFeature, can)

    // Profile and the shared WhatsApp screen belong to no single module, so
    // Hospital, HRMS, Accounts, and CRM users all stay inside their active module.
    if (pathname === '/profile' || pathname === '/whatsapp') {
      setActiveModuleState((current) =>
        current === 'crm' && !crmAllowed ? determineModuleFromRoute(home) : current
      )
      return
    }

    if (module === 'hrms' && !hrmsAllowed) {
      // Route-level HrmsModuleGuard handles denial — avoid competing redirects here.
      setActiveModuleState('crm')
      return
    }

    if (module === 'crm' && !crmAllowed) {
      const destination = home === '/no-access' || home === '/hrms' ? '/no-access' : home
      if (pathname !== destination && pathname !== '/no-access') {
        navigate(destination, { replace: true })
      }
      setActiveModuleState('crm')
      return
    }

    setActiveModuleState(module)
  }, [
    location.pathname,
    location.search,
    determineModuleFromRoute,
    navigate,
    isAuthenticated,
    profile,
    accessResolving,
    hasPermission,
    hasFeature,
    can,
  ])

  const setActiveModule = useCallback((module: ModuleType) => {
    setActiveModuleState(module)
  }, [])

  const switchToModule = useCallback(
    (module: ModuleType) => {
      if (module === 'hrms') {
        if (!canAccessHrmsModule(profile ?? null, hasPermission, hasFeature)) {
          return
        }
        navigate('/hrms')
        return
      }

      if (!canAccessCrmModule(profile ?? null, hasPermission, hasFeature, can)) {
        return
      }

      navigate(resolveCrmEntryRoute(profile ?? null, hasPermission, hasFeature, can))
    },
    [navigate, profile, hasPermission, hasFeature, can]
  )

  return (
    <ModuleContext.Provider
      value={{
        activeModule,
        setActiveModule,
        switchToModule,
      }}
    >
      {children}
    </ModuleContext.Provider>
  )
}
