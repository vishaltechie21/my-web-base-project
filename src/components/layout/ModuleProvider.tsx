import { useState, useEffect, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { CrmRole } from '../../types/user'
import { ModuleContext, type ModuleType } from './module-context'

export function ModuleProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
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
    if (pathname.startsWith('/hrms') || pathname.startsWith('/hr') || pathname.startsWith('/org/hr')) {
      return 'hrms'
    }
    return 'crm'
  }, [])

  // Update module when route changes
  useEffect(() => {
    const module = determineModuleFromRoute(location.pathname)

    if (storedRole === 'hr' && module === 'crm') {
      const hrHome = '/hrms'
      if (location.pathname !== hrHome) {
        navigate(hrHome, { replace: true })
      }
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
      navigate(storedRole === 'hr' ? '/hrms' : '/hrms')
      return
    }

    if (storedRole === 'hr') {
      return
    }

    navigate('/dashboard')
  }, [navigate, storedRole])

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

