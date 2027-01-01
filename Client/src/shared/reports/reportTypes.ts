/** What a report is. A module writes only this; the page, the preview, the print and the Excel file are shared. */

export type ReportValue = string | number | null | undefined
export type ReportRow = Record<string, ReportValue>

export interface ReportColumn {
  key: string
  header: string
  /** Numbers are right-aligned. `text` when left out. */
  type?: 'text' | 'date' | 'datetime' | 'count' | 'money' | 'percent'
  /** Added up in the last row. */
  total?: boolean
}

export interface ReportTable {
  /** Left out when the report has one table only. */
  title?: string
  columns: ReportColumn[]
  rows: ReportRow[]
  /** For a last row that is not a sum, such as a closing balance. */
  totals?: ReportRow
  /** The search box leaves it as it is, because its rows belong together. */
  isStatement?: boolean
}

export interface ReportContent {
  /** The few figures at the top of the page. */
  summary?: Array<{ label: string; value: number; type: 'count' | 'money' | 'percent' }>
  tables: ReportTable[]
  /** Said under the tables: how something was counted. */
  note?: string
}

export interface ReportParams {
  /** `yyyy-MM-dd`. One month gives its first and last day, one day gives the same day twice. */
  from: string
  to: string
  /** What was picked in the extra box, for reports that have one. */
  choice: string
  organizationId: string | null
}

export type ReportPeriod = 'range' | 'month' | 'day' | 'now'

/** Where the rows come from. Reports with the same source and dates share one request. */
export interface ReportSource<Data> {
  name: string
  period: ReportPeriod
  load: (params: ReportParams) => Promise<Data>
}

export interface ReportChoice {
  label: string
  /** With one of these the box starts empty and the report waits for an answer. */
  load?: (params: Pick<ReportParams, 'organizationId'>) => Promise<Array<{ value: string; label: string }>>
  /** A short fixed list. The first is chosen. */
  options?: Array<{ value: string; label: string }>
}

export interface ReportDefinition {
  source: ReportSource<unknown>
  choice?: ReportChoice
  build: (data: unknown, params: ReportParams) => ReportContent
}

/** Keeps the type of the rows between `source` and `build`. */
export const defineReport = <Data,>(report: {
  source: ReportSource<Data>
  choice?: ReportChoice
  build: (data: Data, params: ReportParams) => ReportContent
}): ReportDefinition => report as unknown as ReportDefinition

/** Every report of a module by the last part of its address. */
export type ReportList = Record<string, ReportDefinition>
