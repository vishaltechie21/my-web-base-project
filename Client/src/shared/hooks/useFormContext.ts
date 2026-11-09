import { useContext } from 'react'
import { FormContext } from '../../components/layout/FormContextDef'

export function useFormContext() {
  const context = useContext(FormContext)
  if (context === undefined) {
    throw new Error('useFormContext must be used within a FormProvider')
  }
  return context
}
