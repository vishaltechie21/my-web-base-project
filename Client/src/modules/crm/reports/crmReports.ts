/** The reports of the CRM. The names and places are in `shared/utils/reportMenus.ts`. */
import { crmReportApi, type CrmCallRow, type CrmLeadRow, type CrmSaleRow } from '@shared/api/crmReportApi'
import { defineReport, groupRows, percentOf, sumOf, words, type ReportContent, type ReportSource } from '@shared/reports'

const LEADS: ReportSource<CrmLeadRow[]> = { name: 'leads', period: 'range', load: crmReportApi.leads }
const DEALS: ReportSource<CrmLeadRow[]> = { name: 'deals', period: 'now', load: crmReportApi.deals }
const SALES: ReportSource<CrmSaleRow[]> = { name: 'sales', period: 'range', load: crmReportApi.sales }
const CALLS: ReportSource<CrmCallRow[]> = { name: 'calls', period: 'range', load: crmReportApi.calls }

const NOBODY = 'Not assigned'
const isTalked = ({ status }: CrmCallRow) => status === 'answered' || status === 'completed'
const isMissed = ({ status }: CrmCallRow) => ['missed', 'no_answer', 'busy', 'failed'].includes(status)
const talkTime = (seconds: number) => (seconds > 0 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : null)

/** Leads counted by one of their fields, with how many became deals. */
function leadsBy(leads: CrmLeadRow[], header: string, keyOf: (lead: CrmLeadRow) => string | null, empty?: string): ReportContent {
  const rows = groupRows(leads, keyOf, { leads: () => 1, deals: ({ is_deal }) => Number(is_deal) }, 'leads', empty)
  const deals = leads.filter(({ is_deal }) => is_deal).length
  return {
    summary: [
      { label: 'Leads', value: leads.length, type: 'count' },
      { label: 'Became deals', value: deals, type: 'count' },
      { label: 'Conversion', value: percentOf(deals, leads.length), type: 'percent' },
    ],
    tables: [{
      columns: [
        { key: 'group', header },
        { key: 'leads', header: 'Leads', type: 'count', total: true },
        { key: 'share', header: 'Share', type: 'percent' },
        { key: 'deals', header: 'Became deals', type: 'count', total: true },
        { key: 'conversion', header: 'Conversion', type: 'percent' },
      ],
      rows: rows.map((row) => ({ ...row, share: percentOf(Number(row.leads), leads.length), conversion: percentOf(Number(row.deals), Number(row.leads)) })),
    }],
  }
}

export const CRM_REPORTS = {
  leads: defineReport({
    source: LEADS,
    build: (leads) => ({
      tables: [{
        columns: [
          { key: 'created_at', header: 'Date', type: 'date' },
          { key: 'name', header: 'Name' },
          { key: 'phone', header: 'Phone' },
          { key: 'source', header: 'Source' },
          { key: 'project', header: 'Interested in' },
          { key: 'status', header: 'Status' },
          { key: 'person', header: 'Person' },
        ],
        rows: leads.map(({ created_at, name, phone, source, project, status, person }) => ({ created_at, name, phone, source: words(source), project, status, person })),
      }],
    }),
  }),
  'lead-sources': defineReport({ source: LEADS, build: (leads) => leadsBy(leads, 'Source', ({ source }) => words(source)) }),
  'lead-status': defineReport({ source: LEADS, build: (leads) => leadsBy(leads, 'Status', ({ status }) => status) }),
  'lead-people': defineReport({ source: LEADS, build: (leads) => leadsBy(leads, 'Person', ({ person }) => person, NOBODY) }),
  deals: defineReport({
    source: DEALS,
    build: (deals) => ({
      summary: [
        { label: 'Deals', value: deals.length, type: 'count' },
        { label: 'Value', value: sumOf(deals, ({ value }) => value), type: 'money' },
      ],
      tables: [{
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'phone', header: 'Phone' },
          { key: 'project', header: 'Interested in' },
          { key: 'stage', header: 'Stage' },
          { key: 'date', header: 'Deal since', type: 'date' },
          { key: 'person', header: 'Person' },
          { key: 'value', header: 'Value', type: 'money', total: true },
        ],
        rows: deals.map(({ name, phone, project, stage, stage_label, deal_date, person, value }) => ({ name, phone, project, stage: stage_label ?? stage, date: deal_date, person, value })),
      }],
    }),
  }),
  'deal-stages': defineReport({
    source: DEALS,
    build: (deals) => {
      const won = deals.filter(({ stage }) => stage === 'Closed Won').length
      const lost = deals.filter(({ stage }) => stage === 'Closed Lost').length
      return {
        summary: [
          { label: 'Open deals', value: deals.length - won - lost, type: 'count' },
          { label: 'Won', value: won, type: 'count' },
          { label: 'Lost', value: lost, type: 'count' },
          { label: 'Won of all closed', value: percentOf(won, won + lost), type: 'percent' },
        ],
        tables: [{
          columns: [
            { key: 'group', header: 'Stage' },
            { key: 'deals', header: 'Deals', type: 'count', total: true },
            { key: 'share', header: 'Share', type: 'percent' },
            { key: 'value', header: 'Value', type: 'money', total: true },
          ],
          rows: groupRows(deals, ({ stage, stage_label }) => stage_label ?? stage, { deals: () => 1, value: ({ value }) => value }, 'value').map((row) => ({ ...row, share: percentOf(Number(row.deals), deals.length) })),
        }],
      }
    },
  }),
  sales: defineReport({
    source: SALES,
    build: (sales) => ({
      summary: [
        { label: 'Sales', value: sales.length, type: 'count' },
        { label: 'Amount', value: sumOf(sales, ({ amount }) => amount), type: 'money' },
      ],
      tables: [
        {
          title: 'By person',
          columns: [
            { key: 'group', header: 'Sold by' },
            { key: 'sales', header: 'Sales', type: 'count', total: true },
            { key: 'amount', header: 'Amount', type: 'money', total: true },
          ],
          rows: groupRows(sales, ({ person }) => person, { sales: () => 1, amount: ({ amount }) => amount }, 'amount', NOBODY),
        },
        {
          title: 'Every sale',
          columns: [
            { key: 'date', header: 'Date', type: 'date' },
            { key: 'customer', header: 'Customer' },
            { key: 'phone', header: 'Phone' },
            { key: 'person', header: 'Sold by' },
            { key: 'amount', header: 'Amount', type: 'money', total: true },
          ],
          rows: sales.map(({ date, customer, phone, person, amount }) => ({ date, customer, phone, person, amount })),
        },
      ],
    }),
  }),
  calls: defineReport({
    source: CALLS,
    build: (calls) => ({
      tables: [{
        columns: [
          { key: 'time', header: 'Time', type: 'datetime' },
          { key: 'type', header: 'Direction' },
          { key: 'number', header: 'Number' },
          { key: 'lead', header: 'Lead' },
          { key: 'person', header: 'Person' },
          { key: 'status', header: 'Result' },
          { key: 'talk', header: 'Minutes' },
        ],
        rows: calls.map(({ time, type, number, lead, person, status, seconds }) => ({ time, type: type === 'inbound' ? 'Came in' : 'Went out', number, lead, person, status: words(status), talk: talkTime(seconds) })),
      }],
    }),
  }),
  'call-people': defineReport({
    source: CALLS,
    build: (calls) => ({
      summary: [
        { label: 'Calls', value: calls.length, type: 'count' },
        { label: 'Talked', value: calls.filter(isTalked).length, type: 'count' },
        { label: 'Not reached', value: calls.filter(isMissed).length, type: 'count' },
      ],
      tables: [{
        columns: [
          { key: 'group', header: 'Person' },
          { key: 'calls', header: 'Calls', type: 'count', total: true },
          { key: 'out', header: 'Went out', type: 'count', total: true },
          { key: 'came', header: 'Came in', type: 'count', total: true },
          { key: 'talked', header: 'Talked', type: 'count', total: true },
          { key: 'missed', header: 'Not reached', type: 'count', total: true },
          { key: 'minutes', header: 'Minutes', type: 'count', total: true },
        ],
        rows: groupRows(
          calls,
          ({ person }) => person,
          {
            calls: () => 1,
            out: ({ type }) => Number(type === 'outbound'),
            came: ({ type }) => Number(type === 'inbound'),
            talked: (call) => Number(isTalked(call)),
            missed: (call) => Number(isMissed(call)),
            seconds: ({ seconds }) => seconds,
          },
          'calls',
          NOBODY,
        ).map((row) => ({ ...row, minutes: Math.round(Number(row.seconds) / 6) / 10 })),
      }],
    }),
  }),
}
