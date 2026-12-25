import { createContext, useContext } from 'react'

/**
 * Where a form is being shown.
 *
 * The same form component is used as a popup and as the Entry tab of a record
 * page. Rather than write each one twice, `Modal`, `FormField` and `DataTable`
 * read this and pick their shape:
 *
 * - `dialog`  the default: Modal is a popup, labels sit above their controls.
 * - `inline`  Modal renders in place, as a section of the page.
 * - `entry`   inside such a section: labels go to the left. A Modal opened
 *             from here is a popup again, not a section within a section.
 * - `search`  the Search tab: tables take the dark workbench header.
 */
export type FormSurface = 'dialog' | 'inline' | 'entry' | 'search'

export const FormSurfaceContext = createContext<FormSurface>('dialog')

export function useFormSurface(): FormSurface {
  return useContext(FormSurfaceContext)
}
