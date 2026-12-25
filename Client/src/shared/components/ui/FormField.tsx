import React from 'react'
import { EntryField } from '@shared/components/workbench/entry/EntryField'
import { FIELD_GAP, useFormDensity } from './form-density'
import { useFormSurface } from './form-surface'

export interface FormFieldProps {
  label?: string
  htmlFor?: string
  required?: boolean
  error?: string | null
  hint?: string
  className?: string
  children: React.ReactNode
}

export function FormField({
  label,
  htmlFor,
  required = false,
  error,
  hint,
  className = '',
  children,
}: FormFieldProps) {
  // Outside a <Form> this resolves to 'comfortable', i.e. the gap-1.5 this
  // component has always used, so existing screens are untouched.
  const density = useFormDensity()
  const surface = useFormSurface()

  // On an Entry tab the label goes to the left, as on every record screen.
  if (surface === 'entry' && label) {
    return (
      <EntryField
        label={label}
        htmlFor={htmlFor}
        required={required}
        error={error ?? undefined}
        hint={hint}
        className={className}
      >
        {children}
      </EntryField>
    )
  }

  return (
    <div className={`flex flex-col ${FIELD_GAP[density]} ${className}`}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="text-xs font-semibold text-neutral-700 flex items-center gap-1"
        >
          <span>{label}</span>
          {required && <span className="text-error font-bold text-xs" aria-hidden>*</span>}
        </label>
      )}

      <div className="relative">
        {children}
      </div>

      {error && (
        <p className="text-[11px] font-medium text-error flex items-center gap-1 mt-0.5" role="alert">
          <i className="fa-solid fa-circle-exclamation text-[10px]" aria-hidden />
          <span>{error}</span>
        </p>
      )}

      {!error && hint && (
        <p className="text-[11px] text-neutral-400 mt-0.5 leading-normal">
          {hint}
        </p>
      )}
    </div>
  )
}

export default FormField
