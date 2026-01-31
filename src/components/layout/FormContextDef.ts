import { createContext } from 'react'

export interface FormContextType {
  isFormActive: boolean
  setIsFormActive: (active: boolean) => void
  formType: 'create' | 'edit' | null
  setFormType: (type: 'create' | 'edit' | null) => void
  hasUserInteracted: boolean
  setHasUserInteracted: (interacted: boolean) => void
}

export const FormContext = createContext<FormContextType | undefined>(undefined)
