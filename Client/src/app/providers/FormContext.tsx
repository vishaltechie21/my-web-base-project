import { useState } from 'react'
import type { ReactNode } from 'react'
import { FormContext } from '@shared/hooks/FormContextDef'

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
