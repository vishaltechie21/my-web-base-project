import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { WorkbenchMode } from '@shared/components/workbench/workbench-modes'

interface OpenEntry<T> {
  record: T | null
  kind: string
}

export interface EntrySearchState<T> {
  mode: WorkbenchMode
  /** True while a form is open, including while its tab is hidden. */
  isOpen: boolean
  record: T | null
  kind: string
  /** Changes with every form opened, so a new one never inherits old input. */
  entryKey: number
  setMode: (mode: WorkbenchMode) => void
  /** A blank form. Returns to the one in progress if there is one. */
  openNew: () => void
  open: (record: T | null, kind?: string) => void
  /** Saved or cancelled: drop the form and go back to the list. */
  close: () => void
}

/** The `kind` of a blank form. */
export const NEW_ENTRY = 'new'

/**
 * State for an Entry | Search page: which tab is showing, and what the Entry
 * tab is editing.
 *
 * `kind` separates forms that share one Entry tab, such as admit, transfer and
 * discharge. A page with a single form can ignore it.
 *
 * A link ending in `?mode=entry` opens straight on a blank form.
 */
export function useEntrySearch<T>(): EntrySearchState<T> {
  const [searchParams] = useSearchParams()
  const startInEntry = searchParams.get('mode') === 'entry'

  const [mode, setModeState] = useState<WorkbenchMode>(startInEntry ? 'entry' : 'search')
  const [entry, setEntry] = useState<OpenEntry<T> | null>(
    startInEntry ? { record: null, kind: NEW_ENTRY } : null
  )
  const [entryKey, setEntryKey] = useState(0)

  const open = useCallback((record: T | null, kind: string = NEW_ENTRY) => {
    setEntry({ record, kind })
    setEntryKey((key) => key + 1)
    setModeState('entry')
  }, [])

  const openNew = useCallback(() => {
    if (entry && entry.record === null && entry.kind === NEW_ENTRY) setModeState('entry')
    else open(null)
  }, [entry, open])

  const setMode = useCallback(
    (next: WorkbenchMode) => {
      if (next === 'entry' && !entry) open(null)
      else setModeState(next)
    },
    [entry, open]
  )

  const close = useCallback(() => {
    setEntry(null)
    setModeState('search')
  }, [])

  return {
    mode,
    isOpen: entry !== null,
    record: entry?.record ?? null,
    kind: entry?.kind ?? NEW_ENTRY,
    entryKey,
    setMode,
    openNew,
    open,
    close,
  }
}
