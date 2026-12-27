import { useCallback, useEffect, useRef } from 'react'
import { useTableDensity } from '@shared/hooks/useTableDensity'
import { isEligibleTable } from './tableEligibility'

const ROOT_ID = 'app-layout-content-root'
/** Below this width tables are cards and the page scrolls as one. */
const DESKTOP = '(min-width: 768px)'
/** With less room than this under the header, the table keeps its own height. */
const MIN_FILL = 240

function canCompact(table: HTMLTableElement): boolean {
  if (table.hasAttribute('data-no-compact') || table.hasAttribute('data-custom-density')) return false
  // A document drawn as a printed page keeps its own row height.
  if (table.closest('[data-print-sheet="sheet"]')) return false
  return isEligibleTable(table)
}

/** The panel a table sits in: the outermost box around this table alone. */
function cardOf(table: HTMLTableElement, root: HTMLElement): HTMLElement | null {
  let card: HTMLElement | null = null
  for (let el = table.parentElement; el && el !== root; el = el.parentElement) {
    if (el.querySelectorAll('table').length > 1) break
    const style = getComputedStyle(el)
    const boxed = parseFloat(style.borderTopWidth) > 0 || style.boxShadow !== 'none'
    if (boxed && parseFloat(style.borderTopLeftRadius) > 0) card = el
  }
  return card
}

/** The panel to stretch: the last table on the page, when it spans the page. */
function findFillTarget(root: HTMLElement): HTMLElement | null {
  const found = Array.from(root.querySelectorAll<HTMLElement>('[data-table-card], table')).filter(
    (el) =>
      el.getBoundingClientRect().width > 0 &&
      !el.closest('[role="dialog"], [data-print-sheet="sheet"]') &&
      (!(el instanceof HTMLTableElement) || isEligibleTable(el))
  )
  const last = found.at(-1)
  if (!last) return null
  const card = last.closest<HTMLElement>('[data-table-card]') ?? cardOf(last as HTMLTableElement, root)
  if (!card || card.getBoundingClientRect().width < root.clientWidth * 0.6) return null
  return card
}

/** Height from the top of the card to the bottom of the page, less what follows it. */
function roomFor(card: HTMLElement, scroller: HTMLElement): number {
  const top = card.getBoundingClientRect().top + scroller.scrollTop
  let below = 0
  for (let el = card; el !== scroller && el.parentElement; el = el.parentElement) {
    const bottom = el.getBoundingClientRect().bottom
    let end = bottom + parseFloat(getComputedStyle(el).marginBottom)
    for (let next = el.nextElementSibling; next; next = next.nextElementSibling) {
      const rect = next.getBoundingClientRect()
      const floating = /fixed|absolute/.test(getComputedStyle(next).position)
      if (!floating && rect.height > 0 && rect.top >= bottom - 1) end = Math.max(end, rect.bottom)
    }
    const parent = getComputedStyle(el.parentElement)
    below += end - bottom + parseFloat(parent.paddingBottom) + parseFloat(parent.borderBottomWidth)
  }
  return Math.floor(scroller.getBoundingClientRect().bottom - top - below)
}

function clearFill(card: HTMLElement) {
  card.removeAttribute('data-table-fill')
  card.style.minHeight = ''
  card.style.height = ''
}

function fill(card: HTMLElement, room: number) {
  // "scroll" cards keep to the page and scroll their rows; others grow past it.
  const property = card.dataset.tableCard === 'scroll' ? 'height' : 'minHeight'
  const value = `${room}px`
  if (card.style[property] === value) return
  if (!card.hasAttribute('data-table-fill')) {
    const stackable = getComputedStyle(card).display === 'block' && !card.querySelector(':scope > table')
    card.setAttribute('data-table-fill', stackable ? 'stack' : '')
  }
  card.style[property] = value
}

/** Applies the user's row height to every table and stretches a page's table to the bottom. */
export default function TableEnhancer() {
  const { isCompact } = useTableDensity()
  const filled = useRef<HTMLElement | null>(null)

  const apply = useCallback(() => {
    const root = document.getElementById(ROOT_ID)
    const scroller = root?.parentElement
    if (!root || !scroller) return

    root.querySelectorAll('table').forEach((table) => {
      if (canCompact(table)) table.setAttribute('data-table-compact', String(isCompact))
    })

    const target = window.matchMedia(DESKTOP).matches ? findFillTarget(root) : null
    const room = target ? roomFor(target, scroller) : 0
    const next = target && room >= MIN_FILL ? target : null
    if (filled.current && filled.current !== next) clearFill(filled.current)
    if (next) fill(next, room)
    filled.current = next
  }, [isCompact])

  useEffect(() => {
    const root = document.getElementById(ROOT_ID)
    const scroller = root?.parentElement
    if (!root || !scroller) return

    let frame = 0
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(apply)
    }
    schedule()

    const content = new MutationObserver(schedule)
    content.observe(root, { childList: true, subtree: true })
    const size = new ResizeObserver(schedule)
    size.observe(root)
    size.observe(scroller)

    return () => {
      cancelAnimationFrame(frame)
      content.disconnect()
      size.disconnect()
    }
  }, [apply])

  return null
}
