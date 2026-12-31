/** Bills for the CA and Tally, and what each product cost and earned. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import { Alert, Button, DataTable, PageHeader, ScrollableTabs, type DataTableColumn } from '@shared/components/ui';
import { DateRangeFilter, presetRange } from '@shared/components/ui/DateRangeFilter';
import ModuleStatCard from '@shared/components/ui/ModuleStatCard';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { exportWorkbook } from '@shared/utils/exportWorkbook';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { BillRow, BillType, HsnRow, MadeRow, SoldRow } from '../billTypes';
import { billTotals, costOfOne, profitOf, profitPercent } from '../billSums';
import { useFactoryAccess, useReport } from '../factoryQueries';
import { documentLink } from '../components/documentLinks';

const TYPES: Record<BillType, string> = { sales_invoice: 'Bill', credit_note: 'Credit note', purchase_invoice: 'Supplier bill' };
const TABLE = { showSearch: false, showItemsPerPageSelector: false, defaultItemsPerPage: 25 };
const money = <T,>(key: string, header: string, value: (row: T) => number): DataTableColumn<T> => ({ key, header, align: 'right', cell: (row) => formatMoney(value(row)) });

const BILLS: DataTableColumn<BillRow>[] = [
  { key: 'no', header: 'Number', isTitle: true, cell: (row) => <><strong className={row.is_cancelled ? 'line-through' : undefined}>{row.no}</strong><span className="block text-[11px] text-neutral-500">{TYPES[row.type]}{row.is_cancelled ? ', cancelled' : row.type === 'purchase_invoice' && row.reference_no ? ` ${row.reference_no}` : row.against ? ` for ${row.against}` : ''}</span></> },
  { key: 'date', header: 'Date', cell: (row) => formatDate(row.date) },
  { key: 'party', header: 'Party', cell: (row) => <>{row.party}<span className="block text-[11px] text-neutral-500">{row.gstin ?? 'No GSTIN'}</span></> },
  money('taxable', 'Before GST', ({ taxable }) => taxable),
  money('cgst', 'CGST', ({ cgst }) => cgst),
  money('sgst', 'SGST', ({ sgst }) => sgst),
  money('igst', 'IGST', ({ igst }) => igst),
  money('total', 'Total', ({ total }) => total),
];
const HSN: DataTableColumn<HsnRow & { id: string }>[] = [
  { key: 'hsn', header: 'HSN', isTitle: true, cell: (row) => <strong>{row.hsn || 'None'}</strong> },
  { key: 'gst_rate', header: 'GST', align: 'right', cell: (row) => `${row.gst_rate}%` },
  { key: 'qty', header: 'Quantity', align: 'right', cell: (row) => `${formatCount(row.qty)} ${row.unit}` },
  money('taxable', 'Before GST', ({ taxable }) => taxable),
  money('cgst', 'CGST', ({ cgst }) => cgst),
  money('sgst', 'SGST', ({ sgst }) => sgst),
  money('igst', 'IGST', ({ igst }) => igst),
];
const MADE: DataTableColumn<MadeRow>[] = [
  { key: 'article', header: 'Product', isTitle: true, cell: (row) => <><strong>{row.article}</strong><span className="block text-[11px] text-neutral-500">{row.doc_no}{row.status === 'open' && ', still open'}</span></> },
  { key: 'finished', header: 'Finished', align: 'right', cell: (row) => `${formatCount(row.finished)} of ${formatCount(row.ordered)}` },
  { key: 'rejected', header: 'Rejected', align: 'right', cell: (row) => formatCount(row.rejected) },
  money('material', 'Material', ({ material }) => material),
  money('wages', 'Wages', ({ wages }) => wages),
  money('job_work', 'Job work', ({ job_work }) => job_work),
  { key: 'cost', header: 'Cost of one', align: 'right', cell: (row) => <strong>{formatMoney(costOfOne(row))}</strong> },
];
const SOLD: DataTableColumn<SoldRow>[] = [
  { key: 'name', header: 'Product', isTitle: true, cell: (row) => <><strong>{row.name}</strong><span className="block text-[11px] text-neutral-500">{row.code}</span></> },
  { key: 'qty', header: 'Sold', align: 'right', cell: (row) => `${formatCount(row.qty)} ${row.unit}` },
  money('sales', 'Sales before GST', ({ sales }) => sales),
  money('cost', 'Cost', ({ cost }) => cost),
  { key: 'profit', header: 'Left over', align: 'right', cell: (row) => <strong className={profitOf(row) < 0 ? 'text-rose-700' : undefined}>{formatMoney(profitOf(row))}</strong> },
  { key: 'percent', header: '%', align: 'right', cell: (row) => `${profitPercent(row)}%` },
];

function saveFile(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/xml' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}

const billRows = (rows: BillRow[]) =>
  rows.map((row) => ({
    Number: row.type === 'purchase_invoice' ? (row.reference_no ?? row.no) : row.no, Date: row.date, Party: row.party, GSTIN: row.gstin ?? '', 'Place of supply': row.place ?? '',
    ...(row.against && { 'Against bill': row.against }), 'Before GST': row.taxable, CGST: row.cgst, SGST: row.sgst, IGST: row.igst, 'Round off': row.round_off, Total: row.total, Cancelled: row.is_cancelled ? 'Yes' : '',
  }));

export default function FactoryReportPage() {
  const navigate = useNavigate();
  const { manage } = useFactoryAccess();
  const [tab, setTab] = useState<'bills' | 'costs'>('bills');
  const [period, setPeriod] = useState(() => presetRange('month'));
  const [isSaving, setIsSaving] = useState(false);
  const bills = useReport('bills', period, tab === 'bills');
  const costs = useReport('costs', period, tab === 'costs');
  const { isPending, error, refetch } = tab === 'bills' ? bills : costs;
  const name = `${period.from} to ${period.to}`;

  const save = async (work: () => Promise<void>) => {
    setIsSaving(true);
    try {
      await work();
    } catch (problem) {
      toast.error(errorMessage(problem));
    } finally {
      setIsSaving(false);
    }
  };
  const excel = () =>
    save(async () => {
      if (tab === 'bills' && bills.data) {
        const of = (type: BillType) => billRows(bills.data!.bills.filter((row) => row.type === type));
        await exportWorkbook(`GST bills ${name}`, [
          { name: 'Bills', rows: of('sales_invoice') },
          { name: 'Credit notes', rows: of('credit_note') },
          { name: 'HSN summary', rows: bills.data.hsn.map((row) => ({ HSN: row.hsn, Unit: row.unit, 'GST %': row.gst_rate, Quantity: row.qty, 'Before GST': row.taxable, CGST: row.cgst, SGST: row.sgst, IGST: row.igst })) },
          { name: 'Supplier bills', rows: of('purchase_invoice') },
        ]);
      } else if (costs.data) {
        await exportWorkbook(`Costs ${name}`, [
          { name: 'Made', rows: costs.data.made.map((row) => ({ 'Work order': row.doc_no, Product: row.article, Ordered: row.ordered, Finished: row.finished, Rejected: row.rejected, Material: row.material, Wages: row.wages, 'Job work': row.job_work, 'Cost of one': costOfOne(row) })) },
          { name: 'Sold', rows: costs.data.sold.map((row) => ({ Code: row.code, Product: row.name, Sold: row.qty, Sales: row.sales, Cost: row.cost, 'Left over': profitOf(row), '%': profitPercent(row) })) },
        ]);
      }
    });
  const tally = () =>
    save(async () => {
      const { ledgers, vouchers, count } = await factoryApi.report('tally', { ...period });
      if (count === 0) {
        toast.info('There are no bills in this period');
        return;
      }
      saveFile(`Tally 1 ledgers ${name}.xml`, ledgers);
      saveFile(`Tally 2 bills ${name}.xml`, vouchers);
      toast.success(`${count} ${count === 1 ? 'bill' : 'bills'} for Tally. Import the ledgers first.`);
    });

  const totals = bills.data && billTotals(bills.data.bills);
  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader title="Factory Reports" icon="fa-solid fa-chart-column" />
      {manage && <ScrollableTabs tabs={[{ key: 'bills', label: 'Bills and GST' }, { key: 'costs', label: 'Cost and profit' }]} activeTab={tab} onChange={setTab} />}
      <div className="flex flex-wrap items-center gap-2">
        <DateRangeFilter value={period} onChange={setPeriod} />
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" size="sm" icon="fa-solid fa-file-excel" loading={isSaving} disabled={isPending} onClick={() => void excel()}>Excel</Button>
          {tab === 'bills' && <Button variant="secondary" size="sm" icon="fa-solid fa-file-export" loading={isSaving} disabled={isPending} onClick={() => void tally()}>Tally files</Button>}
        </div>
      </div>
      {error && <Alert action={<Button variant="secondary" size="xs" onClick={() => void refetch()}>Try again</Button>}>{errorMessage(error)}</Alert>}
      {isPending && <Loader embedded />}
      {tab === 'bills' && bills.data && totals && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <ModuleStatCard label="Sales before GST" value={formatMoney(totals.sales)} icon="fa-solid fa-indian-rupee-sign" tone="teal" />
            <ModuleStatCard label="GST charged" value={formatMoney(totals.gstCharged)} icon="fa-solid fa-arrow-up" tone="blue" />
            <ModuleStatCard label="GST on supplier bills" value={formatMoney(totals.gstPaid)} icon="fa-solid fa-arrow-down" tone="amber" />
          </div>
          <DataTable<BillRow> title="Bills" data={bills.data.bills} columns={BILLS} onRowClick={(row) => { if (row.kind && row.document_id) navigate(documentLink(row.kind, row.document_id)); }} emptyTitle="No bills in this period" {...TABLE} />
          <DataTable<HsnRow & { id: string }> title="Sales by HSN code" data={bills.data.hsn.map((row) => ({ ...row, id: `${row.hsn}-${row.unit}-${row.gst_rate}` }))} columns={HSN} emptyTitle="Nothing sold in this period" {...TABLE} />
        </>
      )}
      {tab === 'costs' && costs.data && (
        <>
          <DataTable<MadeRow> title="Cost of what was made" data={costs.data.made} columns={MADE} onRowClick={(row) => navigate(documentLink('work_order', row.id))} emptyTitle="Nothing was finished in this period" {...TABLE} />
          <DataTable<SoldRow> title="Profit on what was sold" data={costs.data.sold} columns={SOLD} emptyTitle="Nothing was sent in this period" {...TABLE} />
          <p className="text-[11px] text-neutral-500">Costs are material, piece wages and job work. For a work order that is still open they include pieces not finished yet; the cost of one counts finished pieces only. Rent, electricity, daily wages and salaries are not in them.</p>
        </>
      )}
    </div>
  );
}
