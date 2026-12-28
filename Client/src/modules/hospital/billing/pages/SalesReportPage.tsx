/** Every sales report for one period: closing, doctors, medicines, GST. */
import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import { Button, DataTable, EmptyState, PageHeader, ScrollableTabs, type DataTableColumn } from '@shared/components/ui';
import { DateRangeFilter, presetRange } from '@shared/components/ui/DateRangeFilter';
import { PrintableScreen } from '@shared/print';
import { exportWorkbook } from '@shared/utils/exportWorkbook';
import { hospitalBillingApi } from '@shared/api/hospitalApi';
import { StatTile } from '@hospital/shared/components/StatTile';
import type { HmsSalesReport } from '@hospital/types';
import { errorMessage, formatCount, formatDate, formatMoney, itemTypeLabel, paymentMethodLabel, round2, toNumber } from '../components/billingFormat';
import SalesChart from '../reports/SalesChart';
import { groupDaily, gstByRate, reportSheets } from '../reports/salesReport';

type Tab = 'overview' | 'closing' | 'doctors' | 'medicines' | 'gst';

const TABS: Array<{ key: Tab; label: string; icon: string }> = [
  { key: 'overview', label: 'Overview', icon: 'fa-chart-column' },
  { key: 'closing', label: 'Day closing', icon: 'fa-cash-register' },
  { key: 'doctors', label: 'Doctors', icon: 'fa-user-doctor' },
  { key: 'medicines', label: 'Medicines', icon: 'fa-pills' },
  { key: 'gst', label: 'GST', icon: 'fa-percent' },
];
const UNIT_NAME = { day: 'Day', week: 'Week from', month: 'Month' };

/** A column of figures, right-aligned. */
function figure<T>(key: keyof T & string, header: string, show: (value: unknown) => string = (value) => formatMoney(toNumber(value))): DataTableColumn<T> {
  return { key, header, align: 'right', cell: (row) => <span className="tabular-nums">{show(row[key])}</span> };
}
const count = (value: unknown) => formatCount(toNumber(value));

/** The tables need an id on every row; reports have none. */
const withId = <T extends object>(rows: T[]) => rows.map((row, index) => ({ ...row, id: index }));

function ReportTable<T extends { id: number }>({ title, subtitle, rows, columns }: { title: string; subtitle?: string; rows: T[]; columns: DataTableColumn<T>[] }) {
  return (
    <DataTable<T> title={title} subtitle={subtitle} data={rows} columns={columns} showSearch={false} defaultItemsPerPage={50} itemsPerPageOptions={[50, 100, 500]} emptyTitle="Nothing in this period" />
  );
}

function ReportBody({ report, tab }: { report: HmsSalesReport; tab: Tab }) {
  const periods = useMemo(() => groupDaily(report.daily), [report.daily]);
  const { totals, pharmacy, purchases } = report;

  if (tab === 'closing') {
    const rows = withId(report.closing.map((row) => ({ ...row, net: round2(toNumber(row.collected) - toNumber(row.refunded)) })));
    const cash = rows.filter((row) => row.payment_method === 'cash').reduce((sum, row) => sum + row.net, 0);
    return (
      <>
        <div className="grid grid-cols-2 gap-3">
          <StatTile label="Cash to hand over" value={formatMoney(cash)} icon="fa-money-bill-wave" />
          <StatTile label="Collected, all methods" value={formatMoney(toNumber(report.collected))} icon="fa-wallet" />
        </div>
        <ReportTable
          title="Who collected what"
          subtitle="By the staff member who took the payment. Refunds are taken off."
          rows={rows}
          columns={[
            { key: 'staff', header: 'Staff', isTitle: true },
            { key: 'payment_method', header: 'Paid by', cell: (row) => paymentMethodLabel(row.payment_method) },
            figure('receipts', 'Receipts', count),
            figure('collected', 'Collected'),
            figure('refunded', 'Refunded'),
            figure('net', 'Net'),
          ]}
        />
      </>
    );
  }
  if (tab === 'doctors') {
    return (
      <ReportTable
        title="By doctor"
        subtitle="Filled here means at least one medicine was bought from your pharmacy"
        rows={withId(report.doctors)}
        columns={[
          { key: 'doctor_name', header: 'Doctor', isTitle: true },
          figure('bills', 'Bills', count),
          figure('billed', 'Billed'),
          figure('consultation', 'Consultation'),
          figure('lab', 'Lab'),
          figure('medicine', 'Medicine'),
          figure('prescriptions', 'Prescriptions', count),
          figure('filled', 'Filled here', count),
        ]}
      />
    );
  }
  if (tab === 'medicines') {
    const profit = toNumber(pharmacy.sales) - toNumber(pharmacy.cost);
    return (
      <>
        <div className="grid grid-cols-3 gap-3">
          <StatTile label="Sales without tax" value={formatMoney(toNumber(pharmacy.sales))} icon="fa-receipt" />
          <StatTile label="Cost" value={formatMoney(toNumber(pharmacy.cost))} icon="fa-boxes-stacked" />
          <StatTile label="Profit" value={formatMoney(profit)} icon="fa-chart-line" />
        </div>
        <ReportTable
          title="Medicines sold"
          subtitle="Best sellers first"
          rows={withId(report.medicines)}
          columns={[
            { key: 'name', header: 'Medicine', isTitle: true },
            { key: 'quantity', header: 'Quantity', align: 'right', cell: (row) => `${count(row.quantity)} ${row.unit}` },
            figure('sales', 'Sales without tax'),
            figure('cost', 'Cost'),
            figure('profit', 'Profit'),
          ]}
        />
      </>
    );
  }
  if (tab === 'gst') {
    const rates = gstByRate(report.gst);
    const output = rates.reduce((sum, row) => sum + row.tax, 0);
    return (
      <>
        <div className="grid grid-cols-3 gap-3">
          <StatTile label="Tax on sales" value={formatMoney(output)} icon="fa-arrow-up" />
          <StatTile label="Tax on purchases" value={formatMoney(toNumber(purchases.tax))} icon="fa-arrow-down" hint={`On ${formatMoney(toNumber(purchases.taxable))}`} />
          <StatTile label="Difference" value={formatMoney(output - toNumber(purchases.tax))} icon="fa-scale-balanced" />
        </div>
        <ReportTable
          title="Sales by tax rate"
          subtitle="Use these figures for GSTR-1 and GSTR-3B. Have your accountant check them before filing."
          rows={withId(rates)}
          columns={[figure('rate', 'GST %', (value) => `${value}%`), figure('taxable', 'Taxable'), figure('cgst', 'CGST'), figure('sgst', 'SGST'), figure('tax', 'Total tax')]}
        />
        <ReportTable
          title="Sales by HSN code"
          rows={withId(report.gst)}
          columns={[
            { key: 'hsn_code', header: 'HSN', isTitle: true, cell: (row) => row.hsn_code || 'Not entered' },
            figure('gst_rate', 'GST %', (value) => `${toNumber(value)}%`),
            figure('quantity', 'Quantity', count),
            figure('taxable', 'Taxable'),
            figure('tax', 'Tax'),
          ]}
        />
      </>
    );
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Billed" value={formatMoney(toNumber(totals.billed))} icon="fa-file-invoice" hint={`${count(totals.bills)} bills`} />
        <StatTile label="Collected" value={formatMoney(toNumber(report.collected))} icon="fa-wallet" hint="Includes payments on older bills" />
        <StatTile label="Pending" value={formatMoney(toNumber(totals.due))} icon="fa-hourglass-half" hint="On bills of this period" />
        <StatTile label="Discount" value={formatMoney(toNumber(totals.discount))} icon="fa-tags" />
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white p-4 shadow-2xs">
        <h2 className="mb-2 text-sm font-bold text-neutral-900">Billed and collected by {periods.unit}</h2>
        <SalesChart rows={periods.rows} />
      </section>
      <ReportTable
        title="What was billed"
        rows={withId(report.types)}
        columns={[{ key: 'item_type', header: 'Type', isTitle: true, cell: (row) => itemTypeLabel(row.item_type) }, figure('bills', 'Bills', count), figure('amount', 'Amount')]}
      />
      <ReportTable
        title={`${periods.unit === 'day' ? 'Day by day' : periods.unit === 'week' ? 'Week by week' : 'Month by month'}`}
        rows={withId(periods.rows)}
        columns={[{ key: 'label', header: UNIT_NAME[periods.unit], isTitle: true }, figure('bills', 'Bills', count), figure('billed', 'Billed'), figure('collected', 'Collected')]}
      />
    </>
  );
}

export default function SalesReportPage() {
  const [range, setRange] = useState(() => presetRange('today'));
  const [tab, setTab] = useState<Tab>('overview');
  const query = useQuery({
    queryKey: ['hms-sales-report', range],
    queryFn: () => hospitalBillingApi.salesReport(range),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const report = query.data;
  const period = range.from === range.to ? formatDate(range.from) : `${formatDate(range.from)} to ${formatDate(range.to)}`;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader
        title="Sales Reports"
        subtitle={period}
        icon="fa-solid fa-chart-column"
        actions={
          <>
            <Button variant="secondary" size="sm" icon="fa-solid fa-print" disabled={!report} onClick={() => window.print()}>Print / PDF</Button>
            <Button
              size="sm"
              icon="fa-solid fa-file-excel"
              disabled={!report}
              onClick={() => report && exportWorkbook(`Sales ${range.from} to ${range.to}`, reportSheets(report)).catch((err: unknown) => toast.error(errorMessage(err)))}
            >
              Excel
            </Button>
          </>
        }
      />
      <DateRangeFilter value={range} onChange={setRange} />
      <ScrollableTabs tabs={TABS} activeTab={tab} onChange={setTab} />
      {report ? (
        <PrintableScreen document="hospital_report" title={`${TABS.find(({ key }) => key === tab)?.label}: ${period}`} className={`space-y-3 transition-opacity ${query.isPlaceholderData ? 'opacity-50' : ''}`}>
          <ReportBody report={report} tab={tab} />
        </PrintableScreen>
      ) : query.isError ? (
        <EmptyState icon="fa-triangle-exclamation" title="The report could not be loaded" description={errorMessage(query.error)} actionLabel="Try again" onAction={() => void query.refetch()} />
      ) : (
        <Loader embedded label="Adding up the bills..." />
      )}
    </div>
  );
}
