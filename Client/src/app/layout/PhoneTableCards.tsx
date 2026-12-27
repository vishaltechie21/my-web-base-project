import { useEffect } from 'react'
import { isEligibleTable } from './tableEligibility'

/** Same width as the "Tables on a phone" block in index.css. */
const PHONE = '(max-width: 767px)'

/** Beyond this a table is a sheet (a month of days), which reads better sideways. */
const MAX_COLUMNS = 16

const SERIAL = /^(#|no\.?|s\.?\s?no\.?|sr\.?\s?(no\.?)?)$/i
const NAME = /(^|\s)name$|^(patient|employee|customer|client|lead|title|member|user|project|item|medicine)$/i
const STATUS = /^(status|state)$/i
const ACTIONS = /^(actions?|options?|manage)$/i

/** Worth seeing before the other plain columns. */
const KEY = /date|time|amount|total|balance|due|phone|mobile|quantity|qty|stock/i

/** Plain columns a card shows before the rest go behind "All details". */
const CARD_FIELDS = 4

type CellRole = 'title' | 'badge' | 'actions' | 'select' | 'serial' | null

function setAttr(el: Element, name: string, value: string | null) {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name)
  } else if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value)
  }
}

/** The one header row, or null when the header is grouped and cannot label cells. */
function readHeaders(table: HTMLTableElement): HTMLTableCellElement[] | null {
  const rows = table.tHead?.rows
  if (!rows || rows.length !== 1) return null
  const cells = Array.from(rows[0].cells)
  if (cells.some((cell) => cell.colSpan > 1)) return null
  return cells.length > 1 && cells.length <= MAX_COLUMNS ? cells : null
}

function columnRoles(headers: HTMLTableCellElement[], labels: string[]): CellRole[] {
  const roles = labels.map<CellRole>((label, index) => {
    const declared = headers[index].getAttribute('data-role')
    if (declared === 'title' || declared === 'badge') return declared
    if (!label) return headers[index].querySelector('input') || index === 0 ? 'select' : 'actions'
    if (SERIAL.test(label)) return 'serial'
    if (ACTIONS.test(label)) return 'actions'
    return null
  })
  if (!roles.includes('title')) {
    // Who or what the row is about, before its code or date.
    const named = labels.findIndex((label, index) => roles[index] === null && NAME.test(label))
    const title = named >= 0 ? named : roles.indexOf(null)
    if (title >= 0) roles[title] = 'title'
  }
  if (!roles.includes('badge')) {
    const status = labels.findIndex((label, index) => roles[index] === null && STATUS.test(label))
    if (status >= 0) roles[status] = 'badge'
  }
  return roles
}

/** Columns left off the card until "All details" is tapped. */
function extraColumns(table: HTMLTableElement, headers: HTMLTableCellElement[], roles: CellRole[]): Set<number> {
  const body = Array.from(table.tBodies).flatMap((item) => Array.from(item.rows))
  const pinned = (index: number) => {
    const declared = headers[index].getAttribute('data-phone')
    if (declared) return declared === 'show'
    // Never hide something to type in.
    return body.some((row) => row.cells[index]?.querySelector('input, select, textarea'))
  }
  const plain = roles.flatMap((role, index) => (role === null && !pinned(index) ? [index] : []))
  const shownAlready = roles.filter((role, index) => role === null && pinned(index)).length
  const rank = (index: number) => {
    if (headers[index].getAttribute('data-phone') === 'hide') return 2
    return KEY.test(headers[index].textContent ?? '') ? 0 : 1
  }
  const ordered = [...plain].sort((a, b) => rank(a) - rank(b) || a - b)
  const room = Math.max(0, CARD_FIELDS - shownAlready)
  return new Set(ordered.filter((index, place) => place >= room || rank(index) === 2))
}

/** The switch above the cards. It goes in only when something is left off. */
function syncMoreButton(table: HTMLTableElement, count: number) {
  const previous = table.previousElementSibling
  let button = previous?.hasAttribute('data-phone-more') ? (previous as HTMLButtonElement) : null
  if (!count) {
    button?.remove()
    return
  }
  if (!button) {
    button = document.createElement('button')
    button.type = 'button'
    button.setAttribute('data-phone-more', '')
    button.addEventListener('click', () => {
      table.toggleAttribute('data-phone-all')
      syncMoreButton(table, count)
    })
    table.before(button)
  }
  const open = table.hasAttribute('data-phone-all')
  const text = open ? 'Fewer details' : 'All details'
  if (button.textContent !== text) button.textContent = text
  setAttr(button, 'aria-pressed', String(open))
}

function labelTable(table: HTMLTableElement) {
  if (table.hasAttribute('data-no-phone-cards') || !isEligibleTable(table)) return
  const headers = readHeaders(table)
  if (!headers) {
    setAttr(table, 'data-phone-cards', null)
    syncMoreButton(table, 0)
    return
  }

  // A short table that already fits is easier to read as a table.
  if (!table.hasAttribute('data-phone-cards') && headers.length <= 3) {
    const room = table.parentElement?.clientWidth ?? 0
    if (table.scrollWidth <= room + 1) return
  }

  const labels = headers.map((cell) => (cell.textContent ?? '').trim())
  const roles = columnRoles(headers, labels)
  const extras = extraColumns(table, headers, roles)

  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      // Merged cells no longer line up with the header: leave them unlabelled.
      const merged = Array.from(row.cells).some((cell) => cell.colSpan > 1 || cell.rowSpan > 1)
      Array.from(row.cells).forEach((cell, index) => {
        setAttr(cell, 'data-label', merged ? null : labels[index] || null)
        setAttr(cell, 'data-role', merged ? null : (roles[index] ?? null))
        setAttr(cell, 'data-extra', !merged && extras.has(index) ? '' : null)
      })
    }
  }
  setAttr(table, 'data-phone-cards', 'true')
  syncMoreButton(table, extras.size)
}

/**
 * Shows every table in the app as a list of cards on a phone.
 *
 * It only copies each column's header onto its cells; the layout is CSS. That
 * reaches the many hand-written tables as well as `DataTable` and
 * `RecordTable`, so no page carries a second, phone-only version of its rows.
 * Opt a table out with `data-no-phone-cards`.
 */
export default function PhoneTableCards() {
  useEffect(() => {
    const phone = window.matchMedia(PHONE)
    let frame = 0

    const scan = () => {
      frame = 0
      if (phone.matches) document.querySelectorAll('table').forEach(labelTable)
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(scan)
    }

    const observer = new MutationObserver(schedule)
    observer.observe(document.body, { childList: true, subtree: true })
    phone.addEventListener('change', schedule)
    schedule()

    return () => {
      observer.disconnect()
      phone.removeEventListener('change', schedule)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  return null
}
