/** The reports of the Hospital. The names and places are in `shared/utils/reportMenus.ts`. */
import type { HmsAppointment, HmsDrugRegisterRow, HmsInventoryBatch, HmsInventoryItem, HmsInvoice, HmsLabOrder, HmsSalesReport, HmsSupplier } from '@hospital/types'
import type { HmsAdmission } from '@hospital/ipd/types'
import { everyPage } from '@shared/api/apiClient'
import { hospitalAppointmentApi, hospitalBillingApi, hospitalLabApi, hospitalPharmacyApi } from '@shared/api/hospitalApi'
import { hospitalAdmissionApi } from '@shared/api/hospitalIpdApi'
import { defineReport, groupRows, sumOf, words, type ReportColumn, type ReportSource } from '@shared/reports'
import { paymentMethodLabel, round2, toNumber as n } from '../billing/components/billingFormat'
import { khataAccounts } from '../billing/reports/khata'

const PAGE = 100

const SALES: ReportSource<HmsSalesReport> = { name: 'sales', period: 'range', load: ({ from, to }) => hospitalBillingApi.salesReport({ from, to }) }
const STOCK: ReportSource<HmsInventoryItem[]> = { name: 'stock', period: 'now', load: () => hospitalPharmacyApi.allItems() }
const DUES: ReportSource<HmsInvoice[]> = { name: 'dues', period: 'now', load: () => hospitalBillingApi.outstanding() }
const SUPPLIERS: ReportSource<HmsSupplier[]> = { name: 'suppliers', period: 'now', load: () => hospitalPharmacyApi.suppliers() }
const EXPIRING: ReportSource<HmsInventoryBatch[]> = {
  name: 'expiring',
  period: 'now',
  load: async ({ choice }) => (await hospitalPharmacyApi.expiring(Number(choice))).data,
}
const DRUGS: ReportSource<HmsDrugRegisterRow[]> = { name: 'drugs', period: 'range', load: ({ from, to, choice }) => hospitalPharmacyApi.drugRegister({ from, to, schedule: choice }) }
const APPOINTMENTS: ReportSource<HmsAppointment[]> = {
  name: 'appointments',
  period: 'range',
  load: ({ from, to }) => everyPage((page) => hospitalAppointmentApi.list({ from, to, page, limit: PAGE, sortOrder: 'asc' })),
}
const LAB: ReportSource<HmsLabOrder[]> = { name: 'lab', period: 'range', load: ({ from, to }) => everyPage((page) => hospitalLabApi.listOrders({ from, to, page, limit: PAGE })) }
const ADMISSIONS: ReportSource<HmsAdmission[]> = {
  name: 'admissions',
  period: 'range',
  // This list compares with the time of the admission, so the days are given as times in India.
  load: ({ from, to }) => everyPage((page) => hospitalAdmissionApi.list({ from: `${from}T00:00:00+05:30`, to: `${to}T23:59:59.999+05:30`, page, limit: PAGE })),
}

const STOCK_COLUMNS: ReportColumn[] = [
  { key: 'name', header: 'Medicine' },
  { key: 'category', header: 'Category' },
  { key: 'rack', header: 'Rack' },
  { key: 'qty', header: 'In stock', type: 'count' },
  { key: 'unit', header: 'Unit' },
  { key: 'reorder', header: 'Reorder level', type: 'count' },
  { key: 'expiry', header: 'First expiry', type: 'date' },
  { key: 'status', header: 'Status' },
]
const stockRow = (item: HmsInventoryItem) => ({
  name: item.name,
  category: words(item.category),
  rack: item.rack_location,
  qty: n(item.total_quantity),
  unit: item.unit,
  reorder: n(item.reorder_level),
  expiry: item.nearest_expiry,
  status: words(item.stock_status),
})
const byStatus = (rows: Array<{ status: string }>) => groupRows(rows, ({ status }) => words(status), { count: () => 1 }, 'count')
const STATUS_COLUMNS: ReportColumn[] = [{ key: 'group', header: 'Status' }, { key: 'count', header: 'Count', type: 'count', total: true }]

export const HOSPITAL_REPORTS = {
  daily: defineReport({
    source: SALES,
    build: ({ totals, collected, daily }) => ({
      summary: [
        { label: 'Bills', value: n(totals.bills), type: 'count' },
        { label: 'Billed', value: n(totals.billed), type: 'money' },
        { label: 'Discount given', value: n(totals.discount), type: 'money' },
        { label: 'Collected', value: n(collected), type: 'money' },
        { label: 'Still pending', value: n(totals.due), type: 'money' },
      ],
      tables: [{
        columns: [
          { key: 'day', header: 'Date', type: 'date' },
          { key: 'bills', header: 'Bills', type: 'count', total: true },
          { key: 'billed', header: 'Billed', type: 'money', total: true },
          { key: 'collected', header: 'Collected', type: 'money', total: true },
        ],
        rows: daily.map(({ day, bills, billed, collected: came }) => ({ day, bills: n(bills), billed: n(billed), collected: n(came) })),
      }],
      note: 'Collected counts the money that came in on the day, also for older bills.',
    }),
  }),
  closing: defineReport({
    source: SALES,
    build: ({ closing }) => {
      const rows = closing.map(({ staff, payment_method, receipts, collected, refunded }) => ({
        staff, method: paymentMethodLabel(payment_method), receipts: n(receipts), collected: n(collected), refunded: n(refunded), net: round2(n(collected) - n(refunded)),
      }))
      const money: ReportColumn[] = [
        { key: 'receipts', header: 'Receipts', type: 'count', total: true },
        { key: 'collected', header: 'Collected', type: 'money', total: true },
        { key: 'refunded', header: 'Refunded', type: 'money', total: true },
        { key: 'net', header: 'Net', type: 'money', total: true },
      ]
      return {
        tables: [
          { title: 'By staff', columns: [{ key: 'staff', header: 'Staff' }, { key: 'method', header: 'Paid by' }, ...money], rows },
          {
            title: 'By way of paying',
            columns: [{ key: 'group', header: 'Paid by' }, ...money],
            rows: groupRows(rows, ({ method }) => method, { receipts: (row) => row.receipts, collected: (row) => row.collected, refunded: (row) => row.refunded, net: (row) => row.net }, 'net'),
          },
        ],
      }
    },
  }),
  doctors: defineReport({
    source: SALES,
    build: ({ doctors }) => ({
      tables: [{
        columns: [
          { key: 'name', header: 'Doctor' },
          { key: 'bills', header: 'Bills', type: 'count', total: true },
          { key: 'consultation', header: 'Consultation', type: 'money', total: true },
          { key: 'lab', header: 'Lab', type: 'money', total: true },
          { key: 'medicine', header: 'Medicine', type: 'money', total: true },
          { key: 'billed', header: 'Billed', type: 'money', total: true },
        ],
        rows: doctors.map((row) => ({ name: row.doctor_name, bills: n(row.bills), consultation: n(row.consultation), lab: n(row.lab), medicine: n(row.medicine), billed: n(row.billed) })),
      }],
    }),
  }),
  medicines: defineReport({
    source: SALES,
    build: ({ medicines, pharmacy }) => ({
      summary: [
        { label: 'Sales without tax', value: n(pharmacy.sales), type: 'money' },
        { label: 'Cost', value: n(pharmacy.cost), type: 'money' },
        { label: 'Profit', value: round2(n(pharmacy.sales) - n(pharmacy.cost)), type: 'money' },
      ],
      tables: [{
        columns: [
          { key: 'name', header: 'Medicine' },
          { key: 'quantity', header: 'Quantity', type: 'count' },
          { key: 'unit', header: 'Unit' },
          { key: 'sales', header: 'Sales without tax', type: 'money', total: true },
          { key: 'cost', header: 'Cost', type: 'money', total: true },
          { key: 'profit', header: 'Profit', type: 'money', total: true },
        ],
        rows: medicines.map(({ name, quantity, unit, sales, cost, profit }) => ({ name, quantity: n(quantity), unit, sales: n(sales), cost: n(cost), profit: n(profit) })),
      }],
    }),
  }),
  gst: defineReport({
    source: SALES,
    build: ({ gst, purchases }) => ({
      summary: [
        { label: 'Taxable sales', value: sumOf(gst, ({ taxable }) => n(taxable)), type: 'money' },
        { label: 'Tax on sales', value: sumOf(gst, ({ tax }) => n(tax)), type: 'money' },
        { label: 'Tax on purchases', value: n(purchases.tax), type: 'money' },
      ],
      tables: [{
        columns: [
          { key: 'hsn', header: 'HSN' },
          { key: 'rate', header: 'GST %', type: 'percent' },
          { key: 'quantity', header: 'Quantity', type: 'count' },
          { key: 'taxable', header: 'Taxable', type: 'money', total: true },
          { key: 'cgst', header: 'CGST', type: 'money', total: true },
          { key: 'sgst', header: 'SGST', type: 'money', total: true },
          { key: 'tax', header: 'Total tax', type: 'money', total: true },
        ],
        rows: gst.map((row) => {
          const cgst = round2(n(row.tax) / 2)
          return { hsn: row.hsn_code || 'Not entered', rate: n(row.gst_rate), quantity: n(row.quantity), taxable: n(row.taxable), cgst, sgst: round2(n(row.tax) - cgst), tax: n(row.tax) }
        }),
      }],
    }),
  }),
  outstanding: defineReport({
    source: DUES,
    build: (invoices) => {
      const accounts = khataAccounts(invoices)
      return {
        summary: [
          { label: 'People', value: accounts.length, type: 'count' },
          { label: 'Bills', value: invoices.length, type: 'count' },
          { label: 'Still to come', value: sumOf(accounts, ({ due }) => due), type: 'money' },
        ],
        tables: [{
          columns: [
            { key: 'name', header: 'Name' },
            { key: 'uhid', header: 'UHID' },
            { key: 'mobile', header: 'Mobile' },
            { key: 'bills', header: 'Bills', type: 'count', total: true },
            { key: 'oldest', header: 'Oldest, days', type: 'count' },
            { key: 'due', header: 'Due', type: 'money', total: true },
          ],
          rows: accounts.map(({ name, uhid, mobile, bills, oldest, due }) => ({ name, uhid, mobile, bills: bills.length, oldest, due })),
        }],
      }
    },
  }),
  stock: defineReport({ source: STOCK, build: (items) => ({ tables: [{ columns: STOCK_COLUMNS, rows: items.filter(({ is_active }) => is_active).map(stockRow) }] }) }),
  'low-stock': defineReport({
    source: STOCK,
    build: (items) => ({
      tables: [{
        columns: [...STOCK_COLUMNS.filter(({ key }) => key !== 'expiry'), { key: 'short', header: 'Short by', type: 'count' }],
        rows: items
          .filter((item) => item.is_active && (n(item.total_quantity) <= 0 || n(item.total_quantity) <= n(item.reorder_level)))
          .map((item) => ({ ...stockRow(item), short: Math.max(0, n(item.reorder_level) - n(item.total_quantity)) }))
          .sort((a, b) => b.short - a.short),
      }],
    }),
  }),
  expiring: defineReport({
    source: EXPIRING,
    choice: { label: 'Expires within', options: [30, 60, 90, 180].map((days) => ({ value: String(days), label: `In ${days} days` })) },
    build: (batches) => ({
      tables: [{
        columns: [
          { key: 'name', header: 'Medicine' },
          { key: 'batch', header: 'Batch' },
          { key: 'expiry', header: 'Expires', type: 'date' },
          { key: 'supplier', header: 'Supplier' },
          { key: 'qty', header: 'In stock', type: 'count' },
          { key: 'cost', header: 'Value at cost', type: 'money', total: true },
        ],
        rows: batches.map((batch) => ({
          name: batch.item_name, batch: batch.batch_number, expiry: batch.expiry_date, supplier: batch.supplier, qty: n(batch.quantity_on_hand), cost: round2(n(batch.quantity_on_hand) * n(batch.cost_price)),
        })),
      }],
      note: 'Batches that have already expired are in the list too.',
    }),
  }),
  suppliers: defineReport({
    source: SUPPLIERS,
    build: (suppliers) => ({
      tables: [{
        columns: [
          { key: 'name', header: 'Supplier' },
          { key: 'phone', header: 'Phone' },
          { key: 'last', header: 'Last bill', type: 'date' },
          { key: 'purchased', header: 'Purchased', type: 'money', total: true },
          { key: 'returned', header: 'Returned', type: 'money', total: true },
          { key: 'paid', header: 'Paid', type: 'money', total: true },
          { key: 'balance', header: 'To pay', type: 'money', total: true },
        ],
        rows: suppliers.map((row) => ({ name: row.name, phone: row.phone, last: row.last_bill_date, purchased: n(row.purchased), returned: n(row.returned), paid: n(row.paid), balance: n(row.balance) })).sort((a, b) => b.balance - a.balance),
      }],
      note: 'To pay includes the opening balance of each supplier.',
    }),
  }),
  'drug-register': defineReport({
    source: DRUGS,
    choice: { label: 'Schedule', options: ['H1', 'H', 'X'].map((value) => ({ value, label: `Schedule ${value}` })) },
    build: (rows) => ({
      tables: [{
        columns: [
          { key: 'sold', header: 'Date', type: 'date' },
          { key: 'bill', header: 'Bill' },
          { key: 'customer', header: 'Patient and address' },
          { key: 'prescriber', header: 'Prescribed by' },
          { key: 'name', header: 'Medicine' },
          { key: 'batch', header: 'Batch' },
          { key: 'expiry', header: 'Expires', type: 'date' },
          { key: 'qty', header: 'Quantity', type: 'count' },
          { key: 'unit', header: 'Unit' },
        ],
        rows: rows.map((row) => ({
          sold: row.sold_at,
          bill: `${row.invoice_no ?? ''}${row.cancelled ? ' (cancelled)' : ''}`,
          customer: [row.customer_name, row.customer_address, row.customer_mobile].filter(Boolean).join(', '),
          prescriber: [row.prescriber_name, row.prescriber_registration].filter(Boolean).join(', '),
          name: row.item_name,
          batch: row.batch_number,
          expiry: row.expiry_date,
          qty: n(row.quantity),
          unit: row.unit,
        })),
      }],
    }),
  }),
  appointments: defineReport({
    source: APPOINTMENTS,
    build: (rows) => ({
      tables: [
        { title: 'By status', columns: STATUS_COLUMNS, rows: byStatus(rows) },
        {
          title: 'Every appointment',
          columns: [
            { key: 'time', header: 'Time', type: 'datetime' },
            { key: 'name', header: 'Patient' },
            { key: 'mobile', header: 'Mobile' },
            { key: 'doctor', header: 'Doctor' },
            { key: 'type', header: 'Type' },
            { key: 'status', header: 'Status' },
            { key: 'fee', header: 'Fee', type: 'money', total: true },
          ],
          rows: rows.map((row) => ({ time: row.scheduled_at, name: row.patient_name, mobile: row.patient_mobile, doctor: row.doctor_name, type: words(row.appointment_type), status: words(row.status), fee: n(row.consultation_fee) })),
        },
      ],
    }),
  }),
  lab: defineReport({
    source: LAB,
    build: (rows) => ({
      tables: [
        { title: 'By status', columns: STATUS_COLUMNS, rows: byStatus(rows) },
        {
          title: 'Every order',
          columns: [
            { key: 'time', header: 'Ordered', type: 'datetime' },
            { key: 'no', header: 'Order' },
            { key: 'name', header: 'Patient' },
            { key: 'doctor', header: 'Doctor' },
            { key: 'tests', header: 'Tests' },
            { key: 'status', header: 'Status' },
            { key: 'amount', header: 'Amount', type: 'money', total: true },
          ],
          rows: rows.map((row) => ({ time: row.ordered_at, no: row.order_no, name: row.patient_name, doctor: row.doctor_name, tests: row.items?.map(({ test_name }) => test_name).join(', '), status: words(row.status), amount: n(row.total_amount) })),
        },
      ],
    }),
  }),
  admissions: defineReport({
    source: ADMISSIONS,
    build: (rows) => ({
      tables: [
        { title: 'By status', columns: STATUS_COLUMNS, rows: byStatus(rows) },
        {
          title: 'Every admission',
          columns: [
            { key: 'no', header: 'Admission' },
            { key: 'admitted', header: 'Admitted', type: 'date' },
            { key: 'discharged', header: 'Discharged', type: 'date' },
            { key: 'name', header: 'Patient' },
            { key: 'doctor', header: 'Doctor' },
            { key: 'bed', header: 'Ward and bed' },
            { key: 'status', header: 'Status' },
            { key: 'days', header: 'Days', type: 'count', total: true },
          ],
          rows: rows.map((row) => ({
            no: row.admission_no, admitted: row.admitted_at, discharged: row.discharged_at, name: row.patient_name, doctor: row.doctor_name, bed: [row.ward_name, row.bed_number].filter(Boolean).join(', '), status: words(row.status), days: n(row.length_of_stay_days),
          })),
        },
      ],
    }),
  }),
}
