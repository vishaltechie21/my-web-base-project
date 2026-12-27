import { useSyncExternalStore } from 'react'

export type TableDensity = 'compact' | 'comfortable'

const KEY = 'table_density'
const listeners = new Set<() => void>()

/** Compact unless the user has switched it off. */
function read(): TableDensity {
  try {
    return window.localStorage.getItem(KEY) === 'comfortable' ? 'comfortable' : 'compact'
  } catch {
    return 'compact'
  }
}

let current = read()

function subscribe(listener: () => void) {
  // Another tab changed it.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return
    current = read()
    listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function setTableDensity(next: TableDensity) {
  current = next
  try {
    window.localStorage.setItem(KEY, next)
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
  listeners.forEach((listener) => listener())
}

/** Row height of every table in the app: one user setting, not one per table. */
export function useTableDensity() {
  const density = useSyncExternalStore(subscribe, () => current)
  return { density, isCompact: density === 'compact', setTableDensity }
}
