import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'

interface FormContextType {
  isFormActive: boolean
  setIsFormActive: (active: boolean) => void
  formType: 'create' | 'edit' | null
  setFormType: (type: 'create' | 'edit' | null) => void
  hasUserInteracted: boolean
  setHasUserInteracted: (interacted: boolean) => void
}

const FormContext = createContext<FormContextType | undefined>(undefined)

export function FormProvider({ children }: { children: ReactNode }) {
  const [isFormActive, setIsFormActive] = useState(false)
  const [formType, setFormType] = useState<'create' | 'edit' | null>(null)
  const [hasUserInteracted, setHasUserInteracted] = useState(false)

  return (
    <FormContext.Provider
      value={{
        isFormActive,
        setIsFormActive,
        formType,
        setFormType,
        hasUserInteracted,
        setHasUserInteracted
      }}
    >
      {children}
    </FormContext.Provider>
  )
}

export function useFormContext() {
  const context = useContext(FormContext)
  if (context === undefined) {
    throw new Error('useFormContext must be used within a FormProvider')
  }
  return context
}

