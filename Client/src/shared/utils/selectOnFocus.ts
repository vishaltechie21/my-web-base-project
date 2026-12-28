import type { FocusEvent } from 'react'

/**
 * Selects what is in a box as it gains focus, so typing replaces it. Waits a
 * moment, because a mouse click would otherwise clear the selection again, and
 * so would a value filled in on focus.
 */
export function selectOnFocus(event: FocusEvent<HTMLInputElement>) {
  const input = event.currentTarget
  input.select()
  setTimeout(() => document.activeElement === input && input.select(), 150)
}
