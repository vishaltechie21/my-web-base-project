import { useState, useEffect, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import type { CrmRole } from '../../types/user'
import { ModuleContext, type ModuleType } from './module-context'

export function ModuleProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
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
    return 'crm'
  }, [])

  // Update module when route changes
  useEffect(() => {
    const module = determineModuleFromRoute(location.pathname)

    // HR and "other" role users should only access HRMS
    if ((storedRole === 'hr' || storedRole === 'other') && module === 'crm') {
      const hrmsHome = '/hrms'
      if (location.pathname !== hrmsHome) {
        navigate(hrmsHome, { replace: true })
      }
      setActiveModuleState('hrms')
      return
    }

    // Default "other" role users to HRMS on initial load
    if (storedRole === 'other' && location.pathname === '/dashboard') {
      navigate('/hrms', { replace: true })
      setActiveModuleState('hrms')
      return
    }

    setActiveModuleState(module)
  }, [location.pathname, determineModuleFromRoute, storedRole, navigate])

  const setActiveModule = useCallback((module: ModuleType) => {
    setActiveModuleState(module)
  }, [])

  const switchToModule = useCallback((module: ModuleType) => {
    if (module === 'hrms') {
      navigate('/hrms')
      return
    }

    // HR and "other" role users cannot switch to CRM
    if (storedRole === 'hr' || storedRole === 'other') {
      return
    }

    navigate(getRoleBasedRoute('/dashboard', profile?.role))
  }, [navigate, storedRole, profile?.role])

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

