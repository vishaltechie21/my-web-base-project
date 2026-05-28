import { useState, useEffect, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import type { CrmRole } from '../../types/user'
import { ModuleContext, type ModuleType } from './module-context'
import { usePermissions } from './permissions-context'
import { useFeatures } from '../../hooks/useFeatures'
import { canUserViewLeads } from '../../utils/crmAccess'

export function ModuleProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const { hasFeature } = useFeatures()
  const getRoleFromStorage = () => {
    if (typeof window === 'undefined') {
      return null
    }
    const savedSession = localStorage.getItem('user_session')
    if (!savedSession) {
      return null
    }
    try {
      const parsed = JSON.parse(savedSession) as { role?: CrmRole }
      return parsed.role ?? null
    } catch {
      return null
    }
  }

  const [activeModule, setActiveModuleState] = useState<ModuleType>('crm')
  const [storedRole, setStoredRole] = useState<CrmRole | null>(() => getRoleFromStorage())

  useEffect(() => {
    const handleSessionChange = () => {
      setStoredRole(getRoleFromStorage())
    }

    window.addEventListener('sessionUpdated', handleSessionChange as EventListener)
    window.addEventListener('storage', handleSessionChange)
    return () => {
      window.removeEventListener('sessionUpdated', handleSessionChange as EventListener)
      window.removeEventListener('storage', handleSessionChange)
    }
  }, [])

  // Determine module based on current route
  const determineModuleFromRoute = useCallback((pathname: string): ModuleType => {
    if (pathname.startsWith('/hrms') || pathname.startsWith('/hr') || pathname.startsWith('/org/hr') || pathname.startsWith('/feedback')) {
      return 'hrms'
    }
    if (pathname.startsWith('/leads') || pathname.startsWith('/activities')) {
      return 'crm'
    }
    return 'crm'
  }, [])

  // Update module when route changes
  useEffect(() => {
    const module = determineModuleFromRoute(location.pathname)

    // HR and "other" role users should only access HRMS unless they have lead permissions
    if (storedRole === 'hr' && module === 'crm') {
      const hrmsHome = '/hrms'
      if (location.pathname !== hrmsHome) {
        navigate(hrmsHome, { replace: true })
      }
      setActiveModuleState('hrms')
      return
    }

    // Manager role needs specific HRMS permission to access HRMS module
    if (storedRole === 'manager' && module === 'hrms') {
      const hasHrmsAccess = !hasPermission('module_access_hrms')
      if (!hasHrmsAccess) {
        const crmHome = getRoleBasedRoute('/dashboard', profile?.role)
        if (location.pathname !== crmHome) {
          navigate(crmHome, { replace: true })
        }
        setActiveModuleState('crm')
        return
      }
    }

    if (storedRole === 'other' && module === 'crm') {
      const hasLeadAccess = canUserViewLeads(profile, hasPermission, hasFeature)
      if (!hasLeadAccess) {
        const hrmsHome = '/hrms'
        if (location.pathname !== hrmsHome) {
          navigate(hrmsHome, { replace: true })
        }
        setActiveModuleState('hrms')
        return
      }
    }

    // Default "other" role users to HRMS on initial load if no lead access
    if (storedRole === 'other' && location.pathname === '/dashboard') {
      const hasLeadAccess = canUserViewLeads(profile, hasPermission, hasFeature)
      if (!hasLeadAccess) {
        navigate('/hrms', { replace: true })
        setActiveModuleState('hrms')
        return
      }
    }

    setActiveModuleState(module)
  }, [location.pathname, determineModuleFromRoute, storedRole, navigate, profile, hasPermission, hasFeature])

  const setActiveModule = useCallback((module: ModuleType) => {
    setActiveModuleState(module)
  }, [])

  const switchToModule = useCallback((module: ModuleType) => {
    if (module === 'hrms') {
      if (storedRole === 'manager') {
        const hasHrmsAccess = !hasPermission('module_access_hrms')
        if (!hasHrmsAccess) return
      }
      navigate('/hrms')
      return
    }

    // HR users cannot switch to CRM. "other" role can switch if they have lead access.
    if (storedRole === 'hr') {
      return
    }

    if (storedRole === 'other') {
      const hasLeadAccess = canUserViewLeads(profile, hasPermission, hasFeature)
      if (!hasLeadAccess) return
    }

    navigate(getRoleBasedRoute('/dashboard', profile?.role))
  }, [navigate, storedRole, profile, hasPermission, hasFeature])

  return (
    <ModuleContext.Provider
      value={{
        activeModule,
        setActiveModule,
        switchToModule
      }}
    >
      {children}
    </ModuleContext.Provider>
  )
}

