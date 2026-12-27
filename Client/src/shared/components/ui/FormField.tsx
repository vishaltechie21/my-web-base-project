import React, { useContext, useId } from 'react'
import { FormErrorsContext } from './form-errors'
import { EntryField } from '@shared/components/workbench/entry/EntryField'
import { FIELD_GAP, useFormDensity } from './form-density'
import { useFormSurface } from './form-surface'
import { Input, Select, Textarea } from './Input'

const CONTROLS: unknown[] = [Input, Select, Textarea]

export interface FormFieldProps {
  label?: React.ReactNode
  htmlFor?: string
  required?: boolean
  error?: string | null
  hint?: React.ReactNode
  /** Label beside a control sized to its content, for toolbars. */
  inline?: boolean
  className?: string
  children: React.ReactNode
}

export function FormField({
  label,
  htmlFor: givenFor,
  required = false,
  error: givenError,
  hint,
  inline = false,
  className = '',
  children: givenChildren,
}: FormFieldProps) {
  // A lone control is tied to its label without the caller inventing an id.
  const autoId = useId()
  let htmlFor = givenFor
  let children = givenChildren
  if (!givenFor && React.isValidElement<{ id?: string }>(givenChildren) && CONTROLS.includes(givenChildren.type)) {
    htmlFor = givenChildren.props.id ?? autoId
    children = React.cloneElement(givenChildren, { id: htmlFor })
  }

  const formErrors = useContext(FormErrorsContext)
  const error = givenError ?? (htmlFor ? formErrors[htmlFor] : undefined)
  const density = useFormDensity()
  const surface = useFormSurface()

  if (inline) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <label htmlFor={htmlFor} className="shrink-0 text-xs font-medium text-neutral-600">
          {label}
        </label>
        <div className="min-w-0">{children}</div>
      </div>
    )
  }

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

      <div className={`relative ${error ? '[&_input]:!border-error [&_textarea]:!border-error [&_button[aria-haspopup]]:!border-error' : ''}`}>
        {children}
      </div>

      {error && (
        <p className="text-[11px] font-medium text-error flex items-center gap-1 mt-0.5" role="alert">
          <i className="fa-solid fa-circle-exclamation text-[10px]" aria-hidden />
          <span>{error}</span>
        </p>
      )}

      {!error && hint && (
        <div className="text-[11px] text-neutral-400 mt-0.5 leading-normal">
          {hint}
        </div>
      )}
    </div>
  )
}

export default FormField
