import type { ComponentProps, KeyboardEvent } from 'react'
import { cn } from '@shared/utils/cn'
import { handleErpKeyDown } from './erpKeyboard'
import { FormSurfaceContext } from './form-surface'

/**
 * A full-page entry form, laid out like Register Patient: labels to the left of
 * their controls, compact rows, and the keyboard shortcuts (Enter for the next
 * field, Ctrl+S to save, Escape to leave).
 */
export interface EntryFormProps extends ComponentProps<'form'> {
  /** What Escape does. */
  onCancel?: () => void
}

export function EntryForm({ onCancel, onKeyDown, className, children, ...rest }: EntryFormProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    onKeyDown?.(event)
    if (!event.defaultPrevented) handleErpKeyDown(event, { onCancel })
  }

  return (
    <FormSurfaceContext.Provider value="entry">
      <form {...rest} data-entry-form onKeyDown={handleKeyDown} className={cn('space-y-2', className)}>
        {children}
      </form>
    </FormSurfaceContext.Provider>
  )
}

export default EntryForm
