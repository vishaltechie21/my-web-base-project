import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { FormSurfaceContext } from '@shared/components/ui/form-surface'
import { NEW_ENTRY, type EntrySearchState } from '@shared/hooks/useEntrySearch'
import { RecordWorkbench } from './RecordWorkbench'

/**
 * Entry | Search around forms and lists that already exist.
 *
 * `entry` takes the page's ordinary form components (the ones built on
 * `Modal`); inside this they render in place instead of as popups. `children`
 * is the list.
 */
export interface EntrySearchProps<T> {
  state: EntrySearchState<T>
  /** Label of the button that starts a blank form. */
  newLabel: string
  entry: ReactNode
  children: ReactNode
  /** False for someone who may only look: no Entry tab and no blank form. */
  canCreate?: boolean
}

export function EntrySearch<T>({
  state,
  newLabel,
  entry,
  children,
  canCreate = true,
}: EntrySearchProps<T>) {
  const { entryKey, setMode, openNew } = state
  const isBlank = state.record === null && state.kind === NEW_ENTRY
  const isOpen = state.isOpen && (canCreate || !isBlank)
  const mode = isOpen || canCreate ? state.mode : 'search'

  // One node for both tabs, with the inactive half hidden rather than removed:
  // a half-typed form survives a look at the list, and the list keeps its
  // page and filters while a form is open.
  const panes = (
    <>
      <div hidden={mode !== 'entry'}>
        {isOpen && (
          <FormSurfaceContext.Provider value="inline">
            <Fragment key={entryKey}>{entry}</Fragment>
          </FormSurfaceContext.Provider>
        )}
      </div>
      <div hidden={mode !== 'search'} className="space-y-3">
        <FormSurfaceContext.Provider value="search">{children}</FormSurfaceContext.Provider>
      </div>
    </>
  )

  return (
    <RecordWorkbench
      mode={mode}
      onModeChange={setMode}
      modes={isOpen || canCreate ? ['entry', 'search'] : ['search']}
      actions={
        mode === 'search' && canCreate
          ? [
              {
                key: 'new',
                label: newLabel,
                icon: 'fa-solid fa-plus',
                variant: 'primary',
                onClick: openNew,
              },
            ]
          : []
      }
      entry={panes}
      search={panes}
      // The page scrolls, not the pane, so dropdowns are never cut off by it.
      className="border-neutral-200 sm:rounded-lg sm:border sm:bg-white [&>div:last-child]:overflow-visible"
    />
  )
}

/**
 * A form opened from a record's own page, shown in the page instead of over
 * it. Place it under the page header; it scrolls itself into view on opening.
 */
export function EntryPanel({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [open])

  return (
    <div ref={ref} className={open ? 'mb-4' : undefined}>
      <FormSurfaceContext.Provider value="inline">{children}</FormSurfaceContext.Provider>
    </div>
  )
}

export default EntrySearch
