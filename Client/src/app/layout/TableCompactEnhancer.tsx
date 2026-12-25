import { useEffect, useState, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'

interface TableEntry {
  id: string
  table: HTMLTableElement
  host: HTMLElement
  storageKey: string
}

const STORAGE_PREFIX = 'table_compact_v1:'

function readSavedCompact(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

function saveCompact(key: string, value: boolean) {
  try {
    if (value) {
      window.localStorage.setItem(key, 'true')
    } else {
      window.localStorage.removeItem(key)
    }
  } catch {
    // ignore storage errors
  }
}

function isEligibleTable(table: HTMLTableElement): boolean {
  // Ignore nested tables
  if (table.parentElement?.closest('table')) return false
  // Ignore explicitly opted-out tables or custom density tables
  if (table.hasAttribute('data-no-compact') || table.hasAttribute('data-custom-density')) return false
  // Ignore tables inside dialogs/datepickers/calendars/editors
  if (table.closest('.react-datepicker, .swal2-container, [role="grid"], .tox-tinymce')) return false
  // Ignore invisible tables (e.g. hidden md:block on mobile viewport)
  if (table.getBoundingClientRect().width === 0) return false
  // Require a table header (skips layout/calendar grids without th)
  if (!table.querySelector('thead th')) return false
  return true
}

function findHeaderControlsSlot(table: HTMLTableElement): { parent: HTMLElement; before: Element | null; inline: boolean } | null {
  const scrollContainer = (table.closest('.overflow-x-auto') as HTMLElement | null) || table.parentElement
  if (!scrollContainer || !scrollContainer.parentElement) return null

  const sectionParent = scrollContainer.parentElement

  // Check if sectionParent or up to 2 ancestors up has a sibling header row right above scrollContainer
  let cardCandidate: HTMLElement | null = sectionParent
  for (let depth = 0; depth < 3 && cardCandidate; depth++) {
    // Stop walking up if we reached a container spanning multiple independent tables
    if (depth > 0 && cardCandidate.querySelectorAll('table').length > 1) {
      break
    }

    // Check if an existing custom density toggle (e.g. Leads.tsx) already handles this table
    const existingCustomBtn = Array.from(cardCandidate.querySelectorAll('button')).find((btn) => {
      if (btn.hasAttribute('data-table-compact-btn')) return false
      const text = (btn.textContent || '').trim()
      return text === 'Compact' || text === 'Comfortable' || btn.title?.toLowerCase().includes('compact view') || btn.title?.toLowerCase().includes('comfortable view')
    })
    if (existingCustomBtn) {
      return null // Section already has custom density control
    }

    // Look for a header element directly above the scroll chain
    const childLeadingToTable = depth === 0 ? scrollContainer : cardCandidate.contains(scrollContainer)
      ? Array.from(cardCandidate.children).find((ch) => ch === scrollContainer || ch.contains(scrollContainer))
      : null

    // Walk back a few siblings, not just one.
    //
    // A toolbar is very often separated from its table by a count-chips row,
    // a filter strip or an error banner. Looking only at the immediately
    // preceding sibling misses it, and the fallback then appends a strip of
    // its own — which is why Compact kept appearing alone on a line under the
    // chips instead of sitting with View and Export.
    let sibling = childLeadingToTable?.previousElementSibling as HTMLElement | null
    for (let hops = 0; sibling && hops < 3; hops += 1) {
      // Find a right-side flex controls container (e.g. holding "Show:" select or Refresh/Export buttons)
      const controlsTarget = findControlsFlexInHeader(sibling)
      if (controlsTarget) {
        return { parent: controlsTarget, before: controlsTarget.firstElementChild, inline: true }
      }
      // If the sibling itself is a justify-between flex bar, we can append right side
      if (sibling.classList.contains('flex') && sibling.className.includes('justify-between')) {
        return { parent: sibling, before: null, inline: true }
      }
      sibling = sibling.previousElementSibling as HTMLElement | null
    }

    cardCandidate = cardCandidate.parentElement
  }

  // Fallback: place slim right-aligned toolbar strip directly before scrollContainer
  return { parent: sectionParent, before: scrollContainer, inline: false }
}

function findControlsFlexInHeader(headerEl: HTMLElement): HTMLElement | null {
  // Prefer a flex container inside headerEl containing a <select> (such as Show: 50 items)
  const selects = Array.from(headerEl.querySelectorAll('select'))
  for (const sel of selects) {
    const labelText = sel.parentElement?.textContent || ''
    if (labelText.includes('Show') || labelText.includes('Rows') || labelText.includes('items')) {
      if (sel.parentElement && sel.parentElement.className.includes('flex')) {
        return sel.parentElement
      }
    }
  }

  // Otherwise check direct children for a flex control group on the right
  if (headerEl.className.includes('justify-between') && headerEl.children.length >= 2) {
    const lastChild = headerEl.lastElementChild as HTMLElement | null
    if (lastChild && lastChild.className.includes('flex')) {
      return lastChild
    }
  }

  // A right-hand cluster pinned with `ml-auto` is the most common toolbar
  // shape in this codebase — more common than `justify-between`. Without it
  // most screens fall through to the fallback strip.
  const autoCluster = Array.from(headerEl.children).find(
    (child) => child.className.includes('ml-auto') && child.className.includes('flex')
  ) as HTMLElement | undefined
  if (autoCluster) return autoCluster

  if (headerEl.className.includes('justify-end') && headerEl.className.includes('flex')) {
    return headerEl
  }

  return null
}

export default function TableCompactEnhancer() {
  const location = useLocation()
  const [entries, setEntries] = useState<TableEntry[]>([])
  const [compactState, setCompactState] = useState<Record<string, boolean>>({})
  const tableMapRef = useRef<Map<HTMLTableElement, TableEntry>>(new Map())
  const rafRef = useRef<number | null>(null)
  const idCounterRef = useRef(0)

  const scanTables = useCallback(() => {
    const pathname = location.pathname
    const currentMap = tableMapRef.current

    // 1. Clean up disconnected tables or tables that no longer exist / became hidden
    for (const [table, entry] of currentMap.entries()) {
      if (!table.isConnected || !entry.host.isConnected || table.getBoundingClientRect().width === 0) {
        if (entry.host.parentElement) {
          entry.host.remove()
        }
        currentMap.delete(table)
      }
    }

    // 2. Discover eligible visible tables inside <main> (or fallback body)
    const rootScope = document.querySelector('main') || document.body
    const domTables = Array.from(rootScope.querySelectorAll('table')) as HTMLTableElement[]
    const eligibleTables = domTables.filter(isEligibleTable)

    let changed = false
    const nextStateUpdates: Record<string, boolean> = {}

    eligibleTables.forEach((table, idx) => {
      const storageKey = `${STORAGE_PREFIX}${pathname}:${idx}`

      if (currentMap.has(table)) {
        const existing = currentMap.get(table)!
        if (existing.storageKey !== storageKey) {
          existing.storageKey = storageKey
          nextStateUpdates[storageKey] = readSavedCompact(storageKey)
          changed = true
        }
        return
      }

      const slot = findHeaderControlsSlot(table)
      if (!slot) return

      const parentHasSpacing = slot.parent.className.includes('space-x-') || slot.parent.className.includes('gap-')
      const host = document.createElement(slot.inline ? 'span' : 'div')
      host.setAttribute('data-table-compact-host', 'true')
      host.className = slot.inline
        ? `inline-flex items-center shrink-0${parentHasSpacing ? '' : ' mr-2'}`
        : 'flex items-center justify-end py-1.5 px-2 bg-neutral-50/50 border-b border-neutral-100 rounded-t-lg'

      if (slot.before && slot.before.parentElement === slot.parent) {
        slot.parent.insertBefore(host, slot.before)
      } else {
        slot.parent.appendChild(host)
      }

      const entry: TableEntry = {
        id: `tbl-compact-${++idCounterRef.current}`,
        table,
        host,
        storageKey
      }

      currentMap.set(table, entry)
      const isCompact = readSavedCompact(storageKey)
      table.setAttribute('data-table-compact', isCompact ? 'true' : 'false')
      nextStateUpdates[storageKey] = isCompact
      changed = true
    })

    if (changed || currentMap.size !== entries.length) {
      if (Object.keys(nextStateUpdates).length > 0) {
        setCompactState((prev) => ({ ...prev, ...nextStateUpdates }))
      }
      setEntries(Array.from(currentMap.values()))
    }
  }, [location.pathname, entries.length])

  // Sync data-table-compact attribute whenever compactState changes
  useEffect(() => {
    for (const [table, entry] of tableMapRef.current.entries()) {
      const active = compactState[entry.storageKey] ?? readSavedCompact(entry.storageKey)
      const attrVal = active ? 'true' : 'false'
      if (table.getAttribute('data-table-compact') !== attrVal) {
        table.setAttribute('data-table-compact', attrVal)
      }
    }
  }, [compactState, entries])

  // Watch route changes and DOM updates safely
  useEffect(() => {
    const scheduleScan = () => {
      if (rafRef.current !== null) return
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null
        scanTables()
      })
    }

    scheduleScan()

    const targetRoot = document.querySelector('main') || document.body
    const observer = new MutationObserver((mutations) => {
      // Ignore mutations inside our own host portals
      const relevant = mutations.some((m) => {
        const el = m.target as HTMLElement
        return !(el instanceof HTMLElement && el.closest?.('[data-table-compact-host]'))
      })
      if (relevant) scheduleScan()
    })

    observer.observe(targetRoot, { childList: true, subtree: true })
    window.addEventListener('resize', scheduleScan)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', scheduleScan)
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [scanTables])

  // Clean up all hosts on unmount
  useEffect(() => {
    const map = tableMapRef.current
    return () => {
      for (const [, entry] of map.entries()) {
        if (entry.host.parentElement) entry.host.remove()
      }
      map.clear()
    }
  }, [])

  const toggleTableCompact = (entry: TableEntry) => {
    const current = compactState[entry.storageKey] ?? readSavedCompact(entry.storageKey)
    const next = !current
    saveCompact(entry.storageKey, next)
    entry.table.setAttribute('data-table-compact', next ? 'true' : 'false')
    setCompactState((prev) => ({ ...prev, [entry.storageKey]: next }))
  }

  return (
    <>
      {entries.map((entry) => {
        if (!entry.host.isConnected) return null
        const isCompact = compactState[entry.storageKey] ?? readSavedCompact(entry.storageKey)

        return createPortal(
          <button
            type="button"
            data-table-compact-btn="true"
            onClick={(e) => {
              e.stopPropagation()
              toggleTableCompact(entry)
            }}
            title={isCompact ? 'Switch to normal row height' : 'Compact view: minimal row height & more rows per screen'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all duration-150 cursor-pointer select-none whitespace-nowrap ${
              isCompact
                ? 'bg-primary text-white border-primary shadow-xs hover:bg-primary-dark'
                : 'bg-white text-neutral-600 border-neutral-200 hover:bg-primary/5 hover:border-primary/40 hover:text-primary'
            }`}
          >
            <i className={`fas ${isCompact ? 'fa-expand-alt' : 'fa-compress-alt'} text-[11px]`} aria-hidden />
            <span>{isCompact ? 'Compact ✓' : 'Compact'}</span>
          </button>,
          entry.host,
          entry.id
        )
      })}
    </>
  )
}
