/** Sums, search, text and Excel rows of a report. No screen in it. */
import type { WorkbookSheet } from '@shared/utils/exportWorkbook'
import { DASH, formatCount, formatDate, formatDateTime, formatMoney, toNumber } from '@shared/utils/formatters'
import type { ReportColumn, ReportContent, ReportRow, ReportTable, ReportValue } from './reportTypes'

const NUMBERS = new Set<ReportColumn['type']>(['count', 'money', 'percent'])
export const isNumeric = ({ type }: ReportColumn) => NUMBERS.has(type)

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export function showValue(value: ReportValue, type: ReportColumn['type'] = 'text'): string {
  if (value === null || value === undefined || value === '') return DASH
  if (type === 'money') return formatMoney(value)
  if (type === 'count') return formatCount(value)
  if (type === 'percent') return `${formatCount(value)}%`
  if (type === 'date') return formatDate(String(value))
  if (type === 'datetime') return formatDateTime(String(value))
  return String(value)
}

/** The last row, or null for a table that adds nothing up. */
export function totalsOf({ columns, rows, totals }: ReportTable): ReportRow | null {
  if (rows.length === 0) return null
  if (totals) return totals
  const summed = columns.filter(({ total }) => total)
  if (summed.length === 0) return null
  return Object.fromEntries(summed.map(({ key }) => [key, round2(rows.reduce((sum, row) => sum + toNumber(row[key]), 0))]))
}

/** Keeps the rows that show every word that was typed. The figures at the top would no longer fit, so they go. */
export function searchReport(content: ReportContent, search: string): ReportContent {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return content
  const tables = content.tables.map((table) => {
    if (table.isStatement) return table
    return {
      ...table,
      rows: table.rows.filter((row) => {
        const text = table.columns.map(({ key, type }) => showValue(row[key], type)).join(' ').toLowerCase()
        return words.every((word) => text.includes(word))
      }),
    }
  })
  return { ...content, summary: undefined, tables }
}

/** One Excel tab for each table. Numbers stay numbers, so they can be added up there. */
export function reportSheets(name: string, { tables }: ReportContent): WorkbookSheet[] {
  return tables.map((table) => {
    const totals = totalsOf(table)
    const line = (row: ReportRow) =>
      Object.fromEntries(
        table.columns.map(({ key, header, type }) => [
          header,
          NUMBERS.has(type) && row[key] !== null && row[key] !== undefined ? toNumber(row[key]) : row[key] ? (type === 'datetime' ? showValue(row[key], type) : row[key]) : '',
        ]),
      )
    const last = totals && { ...line(totals), [table.columns[0].header]: totals[table.columns[0].key] ?? 'Total' }
    // Excel refuses these in the name of a tab.
    const tab = (table.title ?? name).replace(/[\\/?*[\]:]/g, ' ')
    return { name: tab, rows: [...table.rows.map(line), ...(last ? [last] : [])] }
  })
}

/** Rows with the same `key`, counted and added up, biggest first. */
export function groupRows<Row>(
  rows: Row[],
  keyOf: (row: Row) => string | null | undefined,
  figures: Record<string, (row: Row) => number>,
  sortBy: string,
  empty = 'Not entered',
): ReportRow[] {
  const groups = new Map<string, Record<string, number>>()
  for (const row of rows) {
    const key = keyOf(row)?.trim() || empty
    const group = groups.get(key) ?? Object.fromEntries(Object.keys(figures).map((name) => [name, 0]))
    for (const [name, figure] of Object.entries(figures)) group[name] = round2(group[name] + figure(row))
    groups.set(key, group)
  }
  return [...groups].map(([group, sums]): ReportRow => ({ group, ...sums })).sort((a, b) => toNumber(b[sortBy]) - toNumber(a[sortBy]) || String(a.group).localeCompare(String(b.group)))
}

export const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0)
export const sumOf = <Row,>(rows: Row[], figure: (row: Row) => number) => round2(rows.reduce((sum, row) => sum + figure(row), 0))

/** `part_paid` becomes `Part paid`. */
export function words(value: string | null | undefined): string | null {
  if (!value) return null
  const text = value.replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
