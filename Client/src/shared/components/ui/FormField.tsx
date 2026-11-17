import React from 'react'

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
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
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
