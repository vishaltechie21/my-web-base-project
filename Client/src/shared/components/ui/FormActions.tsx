import type { ReactNode } from 'react'
import { Button } from './Button'
import { ModalActions } from './Modal'

/** The Cancel / Save row every form ends with, plus an optional running total. */
export interface FormActionsProps {
  /** `id` of the <form> the save button submits. */
  formId: string
  submitLabel: string
  onCancel: () => void
  saving?: boolean
  disabled?: boolean
  /** FontAwesome class for the save button. */
  icon?: string
  /** Left-hand slot, e.g. a running total. */
  summary?: ReactNode
}

export function FormActions({
  formId,
  submitLabel,
  onCancel,
  saving = false,
  disabled = false,
  icon = 'fa-solid fa-floppy-disk',
  summary,
}: FormActionsProps) {
  return (
    <ModalActions>
      {summary && <div className="w-full text-xs text-neutral-600 sm:mr-auto sm:w-auto">{summary}</div>}
      <Button variant="secondary" size="sm" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button
        variant="primary"
        size="sm"
        type="submit"
        form={formId}
        icon={icon}
        loading={saving}
        disabled={disabled}
      >
        {submitLabel}
      </Button>
    </ModalActions>
  )
}

export default FormActions
