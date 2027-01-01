import { describe, expect, it } from 'vitest'
import { groupRows, percentOf, reportSheets, searchReport, showValue, totalsOf, words } from './reportTables'
import type { ReportContent, ReportTable } from './reportTypes'

const TABLE: ReportTable = {
  columns: [
    { key: 'name', header: 'Name' },
    { key: 'day', header: 'Day', type: 'date' },
    { key: 'amount', header: 'Amount', type: 'money', total: true },
  ],
  rows: [
    { name: 'Asha', day: '2026-05-01', amount: 10.1 },
    { name: 'Ravi', day: '2026-05-02', amount: 0.2 },
  ],
}
const CONTENT: ReportContent = { summary: [{ label: 'Rows', value: 2, type: 'count' }], tables: [TABLE] }

describe('report tables', () => {
  it('adds up only the columns that ask for it', () => {
    expect(totalsOf(TABLE)).toEqual({ amount: 10.3 })
    expect(totalsOf({ ...TABLE, rows: [] })).toBeNull()
    expect(totalsOf({ ...TABLE, columns: TABLE.columns.slice(0, 2) })).toBeNull()
    expect(totalsOf({ ...TABLE, totals: { name: 'Closing', amount: 5 } })).toEqual({ name: 'Closing', amount: 5 })
  })

  it('searches what is shown, every word of it', () => {
    const found = searchReport(CONTENT, 'ravi 02 may')
    expect(found.tables[0].rows).toEqual([TABLE.rows[1]])
    // The figures at the top were for all the rows.
    expect(found.summary).toBeUndefined()
    expect(searchReport(CONTENT, '  ')).toBe(CONTENT)
    expect(searchReport({ tables: [{ ...TABLE, isStatement: true }] }, 'ravi').tables[0].rows).toHaveLength(2)
  })

  it('gives Excel numbers, and a last row with the sums', () => {
    const [sheet] = reportSheets('A/B', CONTENT)
    expect(sheet.name).toBe('A B')
    expect(sheet.rows).toEqual([
      { Name: 'Asha', Day: '2026-05-01', Amount: 10.1 },
      { Name: 'Ravi', Day: '2026-05-02', Amount: 0.2 },
      { Name: 'Total', Day: '', Amount: 10.3 },
    ])
  })

  it('keeps a zero and leaves an empty value empty', () => {
    expect(showValue(0, 'money')).toBe('₹0.00')
    expect(showValue(0, 'count')).toBe('0')
    expect(showValue(null, 'money')).toBe('—')
  })

  it('groups rows, biggest first', () => {
    const rows = groupRows([{ by: 'A', n: 1 }, { by: 'B', n: 5 }, { by: ' A ', n: 2 }, { by: null, n: 1 }], ({ by }) => by, { n: ({ n }) => n }, 'n')
    expect(rows).toEqual([{ group: 'B', n: 5 }, { group: 'A', n: 3 }, { group: 'Not entered', n: 1 }])
    expect(percentOf(1, 3)).toBe(33.3)
    expect(percentOf(1, 0)).toBe(0)
    expect(words('part_paid')).toBe('Part paid')
  })
})
