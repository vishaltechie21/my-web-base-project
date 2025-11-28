import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

type ModuleType = 'crm' | 'hrms'

interface ModuleContextType {
  activeModule: ModuleType
  setActiveModule: (module: ModuleType) => void
  switchToModule: (module: ModuleType) => void
}

const ModuleContext = createContext<ModuleContextType | undefined>(undefined)

export function ModuleProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [activeModule, setActiveModuleState] = useState<ModuleType>('crm')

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
    setActiveModuleState(module)
  }, [location.pathname, determineModuleFromRoute])

  const setActiveModule = useCallback((module: ModuleType) => {
    setActiveModuleState(module)
  }, [])

  const switchToModule = useCallback((module: ModuleType) => {
    if (module === 'hrms') {
      navigate('/hrms')
    } else {
      navigate('/dashboard')
    }
  }, [navigate])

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

export function useModule() {
  const context = useContext(ModuleContext)
  if (context === undefined) {
    throw new Error('useModule must be used within a ModuleProvider')
  }
  return context
}

