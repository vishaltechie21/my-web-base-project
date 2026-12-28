/** Udhar khata: who owes how much, since when, and a reminder in one click. */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, DataTable, PageHeader, ScrollableTabs, WhatsAppButton, type DataTableColumn } from '@shared/components/ui';
import { hospitalBillingApi } from '@shared/api/hospitalApi';
import { usePrintFormat } from '@shared/print';
import type { HmsInvoice } from '@hospital/types';
import { StatTile } from '@hospital/shared/components/StatTile';
import InvoiceStatusBadge from '../components/InvoiceStatusBadge';
import { daysOutstanding, errorMessage, formatDate, formatMoney, toNumber } from '../components/billingFormat';
import { khataAccounts, type KhataAccount } from '../reports/khata';

const AGES = [
  { label: '0 - 30 days', from: 0, to: 30 },
  { label: '31 - 60 days', from: 31, to: 60 },
  { label: '61 - 90 days', from: 61, to: 90, accent: 'bg-amber-50 text-amber-600' },
  { label: 'Over 90 days', from: 91, to: Infinity, accent: 'bg-rose-50 text-rose-600' },
];
const OVERDUE_DAYS = 60;

function Age({ days }: { days: number }) {
  return <span className={`whitespace-nowrap tabular-nums ${days > OVERDUE_DAYS ? 'font-bold text-rose-700' : 'text-neutral-700'}`}>{days} {days === 1 ? 'day' : 'days'}</span>;
}
const due = (amount: number) => <strong className="whitespace-nowrap tabular-nums text-rose-700">{formatMoney(amount)}</strong>;

const ACCOUNT_COLUMNS: DataTableColumn<KhataAccount>[] = [
  {
    key: 'name',
    header: 'Name',
    isTitle: true,
    cell: (row) => <><strong>{row.name}</strong><span className="block text-[11px] text-neutral-500">{[row.uhid, row.mobile].filter(Boolean).join(' · ') || 'No number'}</span></>,
  },
  { key: 'bills', header: 'Unpaid bills', align: 'right', cell: (row) => row.bills.length },
  { key: 'oldest', header: 'Oldest', align: 'right', cell: (row) => <Age days={row.oldest} /> },
  { key: 'due', header: 'Owes', align: 'right', cell: (row) => due(row.due) },
];

const BILL_COLUMNS: DataTableColumn<HmsInvoice>[] = [
  { key: 'invoice_no', header: 'Bill', cell: (row) => <span className="font-mono text-xs font-bold text-primary">{row.invoice_no}</span> },
  { key: 'invoice_date', header: 'Date', cell: (row) => formatDate(row.invoice_date) },
  {
    key: 'patient_name',
    header: 'Name',
    isTitle: true,
    cell: (row) => <><strong>{row.patient_name || 'Unknown'}</strong><span className="block text-[11px] text-neutral-500">{[row.patient_uhid, row.patient_mobile].filter(Boolean).join(' · ')}</span></>,
  },
  { key: 'grand_total', header: 'Total', align: 'right', cell: (row) => formatMoney(row.grand_total) },
  { key: 'amount_paid', header: 'Paid', align: 'right', cell: (row) => formatMoney(row.amount_paid) },
  { key: 'amount_due', header: 'Due', align: 'right', cell: (row) => due(row.amount_due) },
  { key: 'age', header: 'Pending for', align: 'right', cell: (row) => <Age days={daysOutstanding(row.invoice_date, row.due_date)} /> },
  { key: 'payment_status', header: 'Status', align: 'center', cell: (row) => <InvoiceStatusBadge status={row.payment_status} /> },
];

export default function OutstandingPage() {
  const navigate = useNavigate();
  const hospitalName = usePrintFormat('default').name || 'our hospital';
  const [tab, setTab] = useState<'people' | 'bills'>('people');
  const [personId, setPersonId] = useState<string | null>(null);
  // Payments are taken on other screens, so a visit always asks again; the old list shows meanwhile.
  const query = useQuery({ queryKey: ['hms-outstanding'], queryFn: hospitalBillingApi.outstanding, staleTime: 0 });
  const invoices = useMemo(() => query.data ?? [], [query.data]);
  const accounts = useMemo(() => khataAccounts(invoices), [invoices]);
  const person = accounts.find(({ id }) => id === personId);

  const reminder = (name: string, bills: HmsInvoice[]) => {
    const total = bills.reduce((sum, bill) => sum + toNumber(bill.amount_due), 0);
    return [
      `Hello ${name},`,
      `${formatMoney(total)} is pending at ${hospitalName}:`,
      ...bills.map((bill) => `- Bill ${bill.invoice_no}, ${formatDate(bill.invoice_date)}: ${formatMoney(bill.amount_due)}`),
      'Please pay when convenient. Thank you.',
    ].join('\n');
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader
        title="Outstanding Dues"
        subtitle={query.data ? `${formatMoney(accounts.reduce((sum, { due: owed }) => sum + owed, 0))} pending from ${accounts.length} people` : 'Unpaid and partly paid bills'}
        icon="fa-solid fa-hourglass-half"
        actions={<Button variant="secondary" size="sm" icon="fa-solid fa-file-invoice" to="/hospital/billing/invoices">All invoices</Button>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {AGES.map(({ label, from, to, accent }) => {
          const aged = invoices.filter((bill) => {
            const days = daysOutstanding(bill.invoice_date, bill.due_date);
            return days >= from && days <= to;
          });
          return (
            <StatTile
              key={label}
              label={label}
              value={formatMoney(aged.reduce((sum, bill) => sum + toNumber(bill.amount_due), 0))}
              icon="fa-hourglass-half"
              accentClass={accent}
              hint={`${aged.length} bills`}
            />
          );
        })}
      </div>
      {query.isError && <Alert action={<Button variant="secondary" size="xs" onClick={() => void query.refetch()}>Try again</Button>}>{errorMessage(query.error)}</Alert>}
      <ScrollableTabs
        tabs={[{ key: 'people', label: 'By person', icon: 'fa-users' }, { key: 'bills', label: 'By bill', icon: 'fa-file-invoice' }]}
        activeTab={tab}
        onChange={(next: 'people' | 'bills') => { setTab(next); setPersonId(null); }}
      />
      {tab === 'people' ? (
        <DataTable<KhataAccount>
          title="Who owes what"
          subtitle="Click a name to see the bills"
          data={accounts}
          columns={ACCOUNT_COLUMNS}
          loading={query.isPending}
          onRowClick={(row) => { setPersonId(row.id); setTab('bills'); }}
          rowActions={(row) => <WhatsAppButton iconOnly size="xs" label={`Remind ${row.name}`} phone={row.mobile} message={() => reminder(row.name, row.bills)} />}
          searchPlaceholder="Search name, UHID or mobile"
          searchKeys={['name', 'uhid', 'mobile']}
          defaultItemsPerPage={25}
          emptyTitle="Nobody owes anything"
        />
      ) : (
        <DataTable<HmsInvoice>
          title={person ? `Unpaid bills of ${person.name}` : 'Unpaid bills'}
          subtitle="Oldest first. Click a bill to take a payment."
          data={person?.bills ?? invoices}
          columns={BILL_COLUMNS}
          loading={query.isPending}
          onRowClick={(row) => navigate(`/hospital/billing/invoices/${row.id}`)}
          rowActions={(row) => <WhatsAppButton iconOnly size="xs" label={`Remind about ${row.invoice_no}`} phone={row.patient_mobile} message={() => reminder(row.patient_name ?? '', [row])} />}
          headerActions={person && <Button variant="secondary" size="sm" icon="fa-solid fa-xmark" onClick={() => setPersonId(null)}>Show everyone</Button>}
          searchPlaceholder="Search bill, name, UHID or mobile"
          searchKeys={['invoice_no', 'patient_name', 'patient_uhid', 'patient_mobile']}
          defaultItemsPerPage={25}
          emptyTitle="Every bill is paid"
        />
      )}
    </div>
  );
}
