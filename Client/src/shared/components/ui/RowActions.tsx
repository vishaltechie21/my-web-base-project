import type { ReactNode } from 'react'
import { Button } from './Button'

export interface RowActionsProps {
  /** What the row is, for screen readers: "Edit Morning shift". */
  label: string
  onEdit?: () => void
  onDelete?: () => void
  /** More buttons, placed before Edit. */
  children?: ReactNode
}

/** The buttons at the end of a table row. Leave a handler out to hide its button. */
export function RowActions({ label, onEdit, onDelete, children }: RowActionsProps) {
  return (
    <div
      className="flex items-center gap-1.5 sm:justify-end"
      onClick={(event) => event.stopPropagation()}
    >
      {children}
      {onEdit && (
        <Button variant="secondary" size="xs" icon="fa-solid fa-pen" aria-label={`Edit ${label}`} onClick={onEdit}>
          Edit
        </Button>
      )}
      {onDelete && (
        <Button
          variant="danger-soft"
          size="xs"
          iconOnly
          icon="fa-solid fa-trash"
          aria-label={`Delete ${label}`}
          onClick={onDelete}
        />
      )}
    </div>
  )
}

export default RowActions
