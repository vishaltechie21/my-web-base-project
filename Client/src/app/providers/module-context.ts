import { createContext, useContext } from 'react'

export type ModuleType = 'crm' | 'hrms' | 'accounts' | 'hospital' | 'factory'

export interface ModuleContextType {
  activeModule: ModuleType
  setActiveModule: (module: ModuleType) => void
  switchToModule: (module: ModuleType) => void
}

export const ModuleContext = createContext<ModuleContextType | undefined>(undefined)

export function useModule() {
  const context = useContext(ModuleContext)
  if (context === undefined) {
    throw new Error('useModule must be used within a ModuleProvider')
  }
  return context
}

