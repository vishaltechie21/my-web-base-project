import { describe, expect, it } from 'vitest'
import type { AccLedgerType, AccReportVoucher, AccTrialBalanceRow } from '@accounts/types'
import { ACCOUNTS_REPORTS, cashFlow, ledgerStatement } from './accountsReports'

const PARAMS = { from: '2026-05-01', to: '2026-05-31', choice: '', organizationId: null }
const balance = (name: string, category: string, type: string, amount: number) =>
  ({ ledger_id: name, ledger_name: name, category, ledger_type: type, net_balance: Math.abs(amount), balance_type: amount < 0 ? 'CR' : 'DR' }) as AccTrialBalanceRow
type Line = [side: 'DR' | 'CR', name: string, type: AccLedgerType, amount: number]
const voucher = (id: string, ...lines: Line[]): AccReportVoucher => ({
  id, voucher_date: '2026-05-10', voucher_type: 'receipt', voucher_no: id, reference_no: null, narration: null,
  lines: lines.map(([dr_cr, name, type, amount], index) => ({ line_no: index + 1, dr_cr, amount, ledger: { id: name, name, type } })),
})

describe('cash flow', () => {
  const { summary, tables } = cashFlow({
    before: [balance('Cash', 'asset', 'cash', 100), balance('Bank', 'asset', 'bank', -50), balance('Asha', 'asset', 'customer', 500)],
    vouchers: [
      voucher('R1', ['DR', 'Bank', 'bank', 90], ['DR', 'TDS', 'general', 10], ['CR', 'Asha', 'customer', 100]),
      voucher('C1', ['DR', 'Bank', 'bank', 60], ['CR', 'Cash', 'cash', 60]),
      voucher('J1', ['DR', 'Rent', 'general', 30], ['CR', 'Owner', 'general', 30]),
    ],
  })

  it('keeps each account right', () => {
    expect(tables[0].rows).toEqual([
      { name: 'Cash', opening: 100, came: 0, went: 60, closing: 40 },
      { name: 'Bank', opening: -50, came: 150, went: 0, closing: 100 },
    ])
  })

  it('opening and movement give the closing, without money moved between own accounts', () => {
    const [opening, came, went, closing] = summary!.map(({ value }) => value)
    expect([opening, came, went, closing]).toEqual([50, 100, 10, 140])
    expect(opening + came - went).toBe(closing)
    expect(tables[1].rows).toEqual([{ group: 'Asha', came: 100, went: 0 }, { group: 'TDS', came: 0, went: 10 }])
  })
})

describe('ledger statement', () => {
  it('carries the balance and shows its side', () => {
    const { tables: [table] } = ledgerStatement(
      {
        before: [balance('Asha', 'asset', 'customer', 100)],
        vouchers: [voucher('R1', ['DR', 'Bank', 'bank', 130], ['CR', 'Asha', 'customer', 130]), voucher('S1', ['DR', 'Asha', 'customer', 50], ['CR', 'Sales', 'general', 50])],
      },
      'Asha',
      '2026-05-01',
    )
    expect(table.rows.map(({ balance: left, side }) => `${left} ${side}`)).toEqual(['100 Dr', '30 Cr', '20 Dr'])
    expect(table.rows[1].particulars).toBe('Bank')
    expect(table.totals).toMatchObject({ debit: 50, credit: 130, balance: 20, side: 'Dr' })
  })
})

describe('balance sheet', () => {
  it('puts the profit so far beside the capital, so both sides agree', () => {
    const rows = [balance('Cash', 'asset', 'cash', 700), balance('Loan', 'liability', 'general', -200), balance('Capital', 'equity', 'general', -400), balance('Sales', 'income', 'general', -300), balance('Rent', 'expense', 'general', 200)]
    const { tables, note } = ACCOUNTS_REPORTS['balance-sheet'].build(rows, PARAMS)
    expect(tables[2].rows).toEqual([{ name: 'Capital', amount: 400 }, { name: 'Profit so far', amount: 100 }])
    expect(note).toBeUndefined()
    expect(ACCOUNTS_REPORTS['balance-sheet'].build(rows.slice(1), PARAMS).note).toContain('700.00')
  })
})
