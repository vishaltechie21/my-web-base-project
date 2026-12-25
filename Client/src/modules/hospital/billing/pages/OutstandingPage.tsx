import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import FilterBar from '@shared/components/ui/FilterBar';
import type { HmsInvoice, HmsListQuery } from '@hospital/types';
import { hospitalBillingApi } from '@shared/api/hospitalApi';
import InvoiceStatusBadge from '../components/InvoiceStatusBadge';
import {
  daysOutstanding,
  errorMessage,
  formatDate,
  formatMoney,
} from '../components/billingFormat';

/** The outstanding endpoint joins the patient's mobile onto the invoice row. */
type OutstandingInvoice = HmsInvoice & { patient_mobile?: string | null };

interface AgeingBucket {
  id: string;
  label: string;
  /** Inclusive lower bound in days. */
  min: number;
  /** Inclusive upper bound in days, or null for open ended. */
  max: number | null;
  icon: string;
  /** Past 60 days is the point at which a receivable needs chasing. */
  severe: boolean;
}

const AGEING_BUCKETS: AgeingBucket[] = [
  { id: '0-30', label: '0 - 30 days', min: 0, max: 30, icon: 'fa-hourglass-start', severe: false },
  { id: '31-60', label: '31 - 60 days', min: 31, max: 60, icon: 'fa-hourglass-half', severe: false },
  { id: '61-90', label: '61 - 90 days', min: 61, max: 90, icon: 'fa-hourglass-end', severe: true },
  { id: '90+', label: '90+ days', min: 91, max: null, icon: 'fa-triangle-exclamation', severe: true },
];

const PAGE_SIZE = 25;
const OVERDUE_THRESHOLD_DAYS = 60;

export default function OutstandingPage() {
  const navigate = useNavigate();

  const [invoices, setInvoices] = useState<OutstandingInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const loadOutstanding = useCallback(async () => {
    setLoading(true);
    const query: HmsListQuery = {
      page,
      limit: PAGE_SIZE,
      search: debouncedSearch.trim() || undefined,
    };

    try {
      const result = await hospitalBillingApi.outstanding(query);
      setInvoices((result.data ?? []) as OutstandingInvoice[]);
      setTotal(result.total ?? 0);
      setTotalPages(Math.max(1, result.totalPages ?? 1));
    } catch (err) {
      setInvoices([]);
      setTotal(0);
      setTotalPages(1);
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    void loadOutstanding();
  }, [loadOutstanding]);

  /** Ageing is computed from the rows on this page only, not the whole ledger. */
  const ageing = useMemo(() => {
    const totals = AGEING_BUCKETS.map((bucket) => ({ bucket, count: 0, due: 0 }));
    let pageDue = 0;

    invoices.forEach((invoice) => {
      const age = daysOutstanding(invoice.invoice_date, invoice.due_date);
      const due = invoice.amount_due ?? 0;
      pageDue += due;
      const match = totals.find(
        ({ bucket }) => age >= bucket.min && (bucket.max === null || age <= bucket.max),
      );
      if (match) {
        match.count += 1;
        match.due += due;
      }
    });

    return { totals, pageDue };
  }, [invoices]);

  const columns = useMemo<DataTableColumn<OutstandingInvoice>[]>(
    () => [
      {
        key: 'invoice_no',
        header: 'Invoice No',
        icon: 'fa-hashtag',
        isTitle: false,
        inDl: true,
        cell: (invoice) => (
          <span className="font-mono text-xs font-bold text-primary">{invoice.invoice_no}</span>
        ),
      },
      {
        key: 'invoice_date',
        header: 'Date',
        icon: 'fa-calendar-day',
        cell: (invoice) => (
          <span className="whitespace-nowrap text-neutral-600">
            {formatDate(invoice.invoice_date)}
          </span>
        ),
      },
      {
        key: 'patient_name',
        header: 'Patient',
        icon: 'fa-user',
        isTitle: true,
        cell: (invoice) => (
          <div className="min-w-0">
            <div className="truncate font-semibold text-neutral-800">
              {invoice.patient_name || 'Unknown patient'}
            </div>
            <div className="truncate font-mono text-[11px] text-neutral-400">
              {invoice.patient_uhid || '--'}
            </div>
          </div>
        ),
      },
      {
        key: 'patient_mobile',
        header: 'Mobile',
        icon: 'fa-phone',
        cell: (invoice) =>
          invoice.patient_mobile ? (
            <a
              href={`tel:${invoice.patient_mobile}`}
              onClick={(event) => event.stopPropagation()}
              className="whitespace-nowrap font-medium text-neutral-700 hover:text-primary hover:underline"
            >
              {invoice.patient_mobile}
            </a>
          ) : (
            <span className="text-neutral-400">--</span>
          ),
      },
      {
        key: 'grand_total',
        header: 'Grand Total',
        align: 'right',
        cell: (invoice) => (
          <span className="whitespace-nowrap tabular-nums text-neutral-700">
            {formatMoney(invoice.grand_total)}
          </span>
        ),
      },
      {
        key: 'amount_paid',
        header: 'Paid',
        align: 'right',
        cell: (invoice) => (
          <span className="whitespace-nowrap tabular-nums text-emerald-700">
            {formatMoney(invoice.amount_paid)}
          </span>
        ),
      },
      {
        key: 'amount_due',
        header: 'Due',
        align: 'right',
        cell: (invoice) => (
          <span className="whitespace-nowrap font-bold tabular-nums text-rose-700">
            {formatMoney(invoice.amount_due)}
          </span>
        ),
      },
      {
        key: 'days_outstanding',
        header: 'Days Outstanding',
        icon: 'fa-clock',
        align: 'center',
        isBadge: true,
        cell: (invoice) => {
          const age = daysOutstanding(invoice.invoice_date, invoice.due_date);
          const overdue = age > OVERDUE_THRESHOLD_DAYS;
          return (
            <span
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                overdue
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : age > 30
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-neutral-200 bg-neutral-100 text-neutral-700'
              }`}
            >
              {overdue && (
                <i className="fa-solid fa-triangle-exclamation text-[9px]" aria-hidden />
              )}
              {age} {age === 1 ? 'day' : 'days'}
            </span>
          );
        },
      },
      {
        key: 'payment_status',
        header: 'Status',
        align: 'center',
        cell: (invoice) => <InvoiceStatusBadge status={invoice.payment_status} />,
      },
    ],
    [],
  );

  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = total === 0 ? 0 : Math.min(page * PAGE_SIZE, total);

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-3 sm:p-6">
      <PageHeader
        title="Outstanding Dues"
        subtitle="Unpaid and partly paid invoices, oldest money first."
        icon="fa-solid fa-hourglass-half"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Billing' },
          { label: 'Outstanding' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => navigate('/hospital/billing/invoices')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary"
          >
            <i className="fa-solid fa-file-invoice text-[11px]" aria-hidden />
            All invoices
          </button>
        }
      />

      {/* Ageing buckets */}
      <section aria-label="Ageing summary" className="space-y-1.5">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {ageing.totals.map(({ bucket, count, due }) => (
            <div
              key={bucket.id}
              className={`rounded-xl border p-3 shadow-2xs transition-colors sm:p-3.5 ${
                bucket.severe
                  ? bucket.id === '90+'
                    ? 'border-rose-200 bg-rose-50'
                    : 'border-amber-200 bg-amber-50'
                  : 'border-neutral-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider sm:text-[11px] ${
                    bucket.severe ? 'text-neutral-700' : 'text-neutral-400'
                  }`}
                >
                  {bucket.label}
                </span>
                <i
                  className={`fa-solid ${bucket.icon} text-xs ${
                    bucket.severe
                      ? bucket.id === '90+'
                        ? 'text-rose-600'
                        : 'text-amber-600'
                      : 'text-neutral-300'
                  }`}
                  aria-hidden
                />
              </div>
              <p
                className={`mt-1 text-base font-bold tabular-nums sm:text-lg ${
                  bucket.severe
                    ? bucket.id === '90+'
                      ? 'text-rose-800'
                      : 'text-amber-800'
                    : 'text-neutral-900'
                }`}
              >
                {formatMoney(due)}
              </p>
              <p className="text-[11px] text-neutral-500">
                {count} {count === 1 ? 'invoice' : 'invoices'}
                {bucket.severe && count > 0 ? ' · needs chasing' : ''}
              </p>
            </div>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-neutral-400">
          <i className="fa-solid fa-circle-info mr-1 text-[10px]" aria-hidden />
          Buckets cover the {invoices.length} {invoices.length === 1 ? 'invoice' : 'invoices'} on
          this page ({formatMoney(ageing.pageDue)} due), aged from the due date where one is set.
          Anything past {OVERDUE_THRESHOLD_DAYS} days is highlighted.
        </p>
      </section>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search invoice no, patient or mobile..."
        onReset={() => setSearch('')}
        hasActiveFilters={Boolean(search)}
      />

      <DataTable<OutstandingInvoice>
        title="Outstanding invoices"
        subtitle={
          loading
            ? 'Loading outstanding invoices...'
            : `Showing ${rangeStart}-${rangeEnd} of ${total.toLocaleString('en-IN')} invoices`
        }
        data={invoices}
        columns={columns}
        loading={loading}
        onRowClick={(invoice) => navigate(`/hospital/billing/invoices/${invoice.id}`)}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        mobileFallback
        rowClassName={(invoice) =>
          daysOutstanding(invoice.invoice_date, invoice.due_date) > OVERDUE_THRESHOLD_DAYS
            ? 'bg-rose-50/70'
            : ''
        }
        emptyState={
          <EmptyState
            icon={search ? 'fa-magnifying-glass' : 'fa-circle-check'}
            title={search ? 'No outstanding invoices match that search' : 'Nothing outstanding'}
            description={
              search
                ? 'Try a different invoice number, patient name or mobile.'
                : 'Every invoice raised so far has been settled in full.'
            }
            actionLabel={search ? 'Clear search' : 'View all invoices'}
            onAction={
              search ? () => setSearch('') : () => navigate('/hospital/billing/invoices')
            }
          />
        }
        headerActions={
          <button
            type="button"
            onClick={() => void loadOutstanding()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
          >
            <i
              className={`fa-solid fa-rotate-right text-[11px] ${loading ? 'fa-spin' : ''}`}
              aria-hidden
            />
            Refresh
          </button>
        }
      />

      {totalPages > 1 && (
        <nav
          aria-label="Outstanding invoice pages"
          className="flex flex-col items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 sm:flex-row"
        >
          <p className="text-[11px] text-neutral-500 sm:text-xs">
            Page <strong className="text-neutral-900">{page}</strong> of{' '}
            <strong className="text-neutral-900">{totalPages}</strong>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <i className="fa-solid fa-chevron-left text-[10px]" aria-hidden />
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages || loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <i className="fa-solid fa-chevron-right text-[10px]" aria-hidden />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
