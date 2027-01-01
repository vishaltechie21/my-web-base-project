/** The reports of Accounts. The names and places are in `shared/utils/reportMenus.ts`. */
import { format, parseISO, subDays } from 'date-fns'
import type { AccAgeingRow, AccLedgerCategory, AccReportVoucher, AccTrialBalanceRow } from '@accounts/types'
import { accountsApi } from '@shared/api/accountsApi'
import { formatMoney } from '@shared/utils/formatters'
import { everyPage } from '@shared/api/apiClient'
import { defineReport, groupRows, sumOf, words, type ReportContent, type ReportDefinition, type ReportRow, type ReportSource } from '@shared/reports'

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
const dayBefore = (date: string) => format(subDays(parseISO(date), 1), 'yyyy-MM-dd')

/** Money that came in is above zero: a debit in the books. */
const signed = ({ net_balance, balance_type }: AccTrialBalanceRow) => (balance_type === 'DR' ? net_balance : -net_balance)
const isMoney = (type: string) => type === 'cash' || type === 'bank'
const sideOf = (balance: number) => (balance > 0 ? 'Dr' : balance < 0 ? 'Cr' : '')

const AS_ON: ReportSource<AccTrialBalanceRow[]> = { name: 'balances', period: 'day', load: ({ to }) => accountsApi.trialBalance({ to }) }
const MOVED: ReportSource<AccTrialBalanceRow[]> = { name: 'movements', period: 'range', load: ({ from, to }) => accountsApi.trialBalance({ from, to }) }
const DAY_BOOK: ReportSource<AccReportVoucher[]> = { name: 'vouchers', period: 'range', load: ({ from, to }) => accountsApi.reportVouchers({ from, to }) }

interface Statement {
  before: AccTrialBalanceRow[]
  vouchers: AccReportVoucher[]
}
const CASH: ReportSource<Statement> = {
  name: 'cash',
  period: 'range',
  load: async ({ from, to }) => {
    const [before, vouchers] = await Promise.all([accountsApi.trialBalance({ to: dayBefore(from) }), accountsApi.reportVouchers({ from, to })])
    return { before, vouchers }
  },
}
const LEDGER: ReportSource<Statement> = {
  name: 'ledger',
  period: 'range',
  load: async ({ from, to, choice }) => {
    const [before, vouchers] = await Promise.all([accountsApi.trialBalance({ to: dayBefore(from) }), accountsApi.reportVouchers({ from, to, ledger_id: choice })])
    return { before: before.filter(({ ledger_id }) => ledger_id === choice), vouchers }
  },
}

/** Ledgers of one kind. `side` is the side they grow on: 1 for debit, -1 for credit. */
function ledgersOf(rows: AccTrialBalanceRow[], category: AccLedgerCategory, side: 1 | -1): ReportRow[] {
  return rows
    .filter((row) => row.category === category && row.net_balance !== 0)
    .map((row) => ({ name: row.ledger_name, amount: round2(side * signed(row)) }))
    .sort((a, b) => b.amount - a.amount)
}
const amountTable = (title: string, rows: ReportRow[]) => ({
  title,
  columns: [{ key: 'name', header: 'Ledger' }, { key: 'amount', header: 'Amount', type: 'money' as const, total: true }],
  rows,
})
const total = (rows: ReportRow[]) => sumOf(rows, ({ amount }) => Number(amount))

/** What came into each cash and bank ledger and what went out, and for what. */
export function cashFlow({ before, vouchers }: Statement): ReportContent {
  const accounts = new Map(before.filter(({ ledger_type }) => isMoney(ledger_type)).map((row) => [row.ledger_id, { name: row.ledger_name, opening: signed(row), came: 0, went: 0 }]))
  const reasons: Array<{ name: string; came: number; went: number }> = []
  for (const { lines } of vouchers) {
    const own = lines.filter(({ ledger }) => isMoney(ledger.type))
    if (own.length === 0) continue
    for (const { ledger, dr_cr, amount } of own) {
      const account = accounts.get(ledger.id) ?? { name: ledger.name, opening: 0, came: 0, went: 0 }
      if (dr_cr === 'DR') account.came = round2(account.came + amount)
      else account.went = round2(account.went + amount)
      accounts.set(ledger.id, account)
    }
    // Money moved between our own accounts has no other ledger, so it is not income here.
    for (const { ledger, dr_cr, amount } of lines) {
      if (!isMoney(ledger.type)) reasons.push({ name: ledger.name, came: dr_cr === 'CR' ? amount : 0, went: dr_cr === 'DR' ? amount : 0 })
    }
  }
  const rows = [...accounts.values()].map((account) => ({ ...account, closing: round2(account.opening + account.came - account.went) })).filter((row) => row.opening || row.came || row.went)
  const flows = groupRows(reasons, ({ name }) => name, { came: ({ came }) => came, went: ({ went }) => went }, 'came')
  return {
    summary: [
      { label: 'Opening', value: sumOf(rows, ({ opening }) => opening), type: 'money' },
      { label: 'Came in', value: sumOf(reasons, ({ came }) => came), type: 'money' },
      { label: 'Went out', value: sumOf(reasons, ({ went }) => went), type: 'money' },
      { label: 'Closing', value: sumOf(rows, ({ closing }) => closing), type: 'money' },
    ],
    tables: [
      {
        title: 'Cash and bank',
        columns: [
          { key: 'name', header: 'Account' },
          { key: 'opening', header: 'Opening', type: 'money', total: true },
          { key: 'came', header: 'Came in', type: 'money', total: true },
          { key: 'went', header: 'Went out', type: 'money', total: true },
          { key: 'closing', header: 'Closing', type: 'money', total: true },
        ],
        rows,
      },
      {
        title: 'From whom and for what',
        columns: [
          { key: 'group', header: 'Ledger' },
          { key: 'came', header: 'Came in', type: 'money', total: true },
          { key: 'went', header: 'Went out', type: 'money', total: true },
        ],
        rows: flows,
      },
    ],
    note: 'Money moved between your own cash and bank accounts is only in the first table.',
  }
}

/** Every entry of one ledger with the balance after it. */
export function ledgerStatement({ before, vouchers }: Statement, ledgerId: string, from: string): ReportContent {
  const opening = sumOf(before, signed)
  let balance = opening
  let debits = 0
  let credits = 0
  const rows: ReportRow[] = [{ date: from, particulars: 'Opening balance', balance: Math.abs(opening), side: sideOf(opening) }]
  for (const { voucher_date, voucher_no, voucher_type, narration, lines } of vouchers) {
    for (const line of lines) {
      if (line.ledger.id !== ledgerId) continue
      const isDebit = line.dr_cr === 'DR'
      balance = round2(balance + (isDebit ? line.amount : -line.amount))
      if (isDebit) debits = round2(debits + line.amount)
      else credits = round2(credits + line.amount)
      const others = [...new Set(lines.filter(({ dr_cr }) => dr_cr !== line.dr_cr).map(({ ledger }) => ledger.name))]
      rows.push({
        date: voucher_date,
        voucher: `${voucher_no} (${words(voucher_type)})`,
        particulars: [others.join(', '), narration].filter(Boolean).join(' - '),
        debit: isDebit ? line.amount : null,
        credit: isDebit ? null : line.amount,
        balance: Math.abs(balance),
        side: sideOf(balance),
      })
    }
  }
  return {
    tables: [{
      isStatement: true,
      columns: [
        { key: 'date', header: 'Date', type: 'date' },
        { key: 'voucher', header: 'Voucher' },
        { key: 'particulars', header: 'Particulars' },
        { key: 'debit', header: 'Debit', type: 'money' },
        { key: 'credit', header: 'Credit', type: 'money' },
        { key: 'balance', header: 'Balance', type: 'money' },
        { key: 'side', header: 'Dr/Cr' },
      ],
      rows,
      totals: { date: 'Closing balance', debit: debits, credit: credits, balance: Math.abs(balance), side: sideOf(balance) },
    }],
  }
}

const ageing = (type: 'customer' | 'vendor'): ReportDefinition =>
  defineReport<AccAgeingRow[]>({
    source: { name: `ageing-${type}`, period: 'day', load: ({ to }) => accountsApi.ageing({ type, to }) },
    build: (rows) => ({
      summary: [
        { label: type === 'customer' ? 'To receive' : 'To pay', value: sumOf(rows, ({ d30, d60, d90, older }) => d30 + d60 + d90 + older), type: 'money' },
        { label: 'Older than 90 days', value: sumOf(rows, ({ older }) => older), type: 'money' },
        { label: type === 'customer' ? 'Advances received' : 'Advances paid', value: sumOf(rows, ({ advance }) => advance), type: 'money' },
      ],
      tables: [{
        columns: [
          { key: 'name', header: type === 'customer' ? 'Customer' : 'Supplier' },
          { key: 'd30', header: '0-30 days', type: 'money', total: true },
          { key: 'd60', header: '31-60 days', type: 'money', total: true },
          { key: 'd90', header: '61-90 days', type: 'money', total: true },
          { key: 'older', header: 'Older', type: 'money', total: true },
          { key: 'advance', header: 'Advance', type: 'money', total: true },
          { key: 'balance', header: 'Balance', type: 'money', total: true },
        ],
        rows: rows.map(({ name, d30, d60, d90, older, advance, balance }) => ({ name, d30, d60, d90, older, advance, balance })),
      }],
      note: 'The age is counted from the date of the bill. Each payment clears the oldest bill first.',
    }),
  })

export const ACCOUNTS_REPORTS = {
  'trial-balance': defineReport({
    source: AS_ON,
    build: (rows) => {
      const used = rows.filter(({ net_balance }) => net_balance !== 0)
      const difference = sumOf(used, signed)
      return {
        tables: [{
          columns: [
            { key: 'name', header: 'Ledger' },
            { key: 'category', header: 'Group' },
            { key: 'debit', header: 'Debit', type: 'money', total: true },
            { key: 'credit', header: 'Credit', type: 'money', total: true },
          ],
          rows: used.map((row) => ({
            name: row.ledger_name,
            category: words(row.category),
            debit: row.balance_type === 'DR' ? row.net_balance : null,
            credit: row.balance_type === 'CR' ? row.net_balance : null,
          })),
        }],
        note: difference === 0 ? undefined : `The two sides differ by ${formatMoney(Math.abs(difference))}. Check the opening balances of the ledgers.`,
      }
    },
  }),
  'profit-loss': defineReport({
    source: MOVED,
    build: (rows) => {
      const income = ledgersOf(rows, 'income', -1)
      const expense = ledgersOf(rows, 'expense', 1)
      const profit = round2(total(income) - total(expense))
      return {
        summary: [
          { label: 'Income', value: total(income), type: 'money' },
          { label: 'Expenses', value: total(expense), type: 'money' },
          { label: profit < 0 ? 'Loss' : 'Profit', value: Math.abs(profit), type: 'money' },
        ],
        tables: [amountTable('Income', income), amountTable('Expenses', expense)],
      }
    },
  }),
  'balance-sheet': defineReport({
    source: AS_ON,
    build: (rows) => {
      const assets = ledgersOf(rows, 'asset', 1)
      const liabilities = ledgersOf(rows, 'liability', -1)
      const profit = round2(total(ledgersOf(rows, 'income', -1)) - total(ledgersOf(rows, 'expense', 1)))
      const equity = [...ledgersOf(rows, 'equity', -1), ...(profit ? [{ name: profit < 0 ? 'Loss so far' : 'Profit so far', amount: profit }] : [])]
      const difference = round2(total(assets) - total(liabilities) - total(equity))
      return {
        summary: [
          { label: 'Assets', value: total(assets), type: 'money' },
          { label: 'Liabilities', value: total(liabilities), type: 'money' },
          { label: 'Capital and profit', value: total(equity), type: 'money' },
        ],
        tables: [amountTable('Assets', assets), amountTable('Liabilities', liabilities), amountTable('Capital and profit', equity)],
        note: difference === 0 ? undefined : `Assets and the other side differ by ${formatMoney(Math.abs(difference))}. Check the opening balances of the ledgers.`,
      }
    },
  }),
  'cash-flow': defineReport({ source: CASH, build: cashFlow }),
  'day-book': defineReport({
    source: DAY_BOOK,
    build: (vouchers) => ({
      tables: [{
        columns: [
          { key: 'date', header: 'Date', type: 'date' },
          { key: 'voucher', header: 'Voucher' },
          { key: 'type', header: 'Type' },
          { key: 'ledger', header: 'Ledger' },
          { key: 'narration', header: 'Details' },
          { key: 'debit', header: 'Debit', type: 'money', total: true },
          { key: 'credit', header: 'Credit', type: 'money', total: true },
        ],
        rows: vouchers.flatMap(({ voucher_date, voucher_no, voucher_type, reference_no, narration, lines }) =>
          lines.map(({ ledger, dr_cr, amount }, index) => ({
            date: voucher_date,
            voucher: voucher_no,
            type: words(voucher_type),
            ledger: ledger.name,
            narration: index === 0 ? [reference_no, narration].filter(Boolean).join(' - ') : '',
            debit: dr_cr === 'DR' ? amount : null,
            credit: dr_cr === 'CR' ? amount : null,
          })),
        ),
      }],
    }),
  }),
  ledger: defineReport({
    source: LEDGER,
    choice: {
      label: 'Choose a ledger',
      load: async () => {
        const ledgers = await everyPage((page) => accountsApi.listLedgers({ page, limit: 100 }))
        return ledgers.filter(({ type }) => type !== 'group').map(({ id, name }) => ({ value: id, label: name })).sort((a, b) => a.label.localeCompare(b.label))
      },
    },
    build: (statement, { choice, from }) => ledgerStatement(statement, choice, from),
  }),
  'receivables-ageing': ageing('customer'),
  'payables-ageing': ageing('vendor'),
}
