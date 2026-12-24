import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import FilterBar from '@shared/components/ui/FilterBar';
import { hospitalBillingApi, hospitalPatientApi } from '@shared/api/hospitalApi';
import type { HmsInvoice, HmsListQuery, HmsPatient } from '@hospital/types';
import InvoiceStatusBadge from '../components/InvoiceStatusBadge';
import InvoiceBuilderModal from '../components/InvoiceBuilderModal';
import {
  ENCOUNTER_TYPES,
  ENCOUNTER_TYPE_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  encounterLabel,
  errorMessage,
  formatDate,
  formatMoney,
} from '../components/billingFormat';

const PAGE_SIZE = 25;

export default function InvoiceListPage() {
  const navigate = useNavigate();

  const [invoices, setInvoices] = useState<HmsInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [patientId, setPatientId] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [encounterFilter, setEncounterFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [patients, setPatients] = useState<HmsPatient[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);

  const hasActiveFilters =
    Boolean(search) ||
    patientId !== 'all' ||
    statusFilter !== 'all' ||
    encounterFilter !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, patientId, statusFilter, encounterFilter, fromDate, toDate]);

  // Patient options for the filter dropdown.
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const result = await hospitalPatientApi.list({ limit: 200, sortBy: 'full_name' });
        if (active) setPatients(result.data ?? []);
      } catch (err) {
        if (active) setPatients([]);
        toast.error(errorMessage(err));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    const query: HmsListQuery = {
      page,
      limit: PAGE_SIZE,
      search: debouncedSearch.trim() || undefined,
      patientId: patientId !== 'all' ? patientId : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      encounterType: encounterFilter !== 'all' ? encounterFilter : undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
    };

    try {
      const result = await hospitalBillingApi.listInvoices(query);
      setInvoices(result.data ?? []);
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
  }, [page, debouncedSearch, patientId, statusFilter, encounterFilter, fromDate, toDate]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const resetFilters = () => {
    setSearch('');
    setPatientId('all');
    setStatusFilter('all');
    setEncounterFilter('all');
    setFromDate('');
    setToDate('');
  };

  const columns = useMemo<DataTableColumn<HmsInvoice>[]>(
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
        key: 'encounter_type',
        header: 'Encounter',
        icon: 'fa-stethoscope',
        cell: (invoice) => (
          <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
            {encounterLabel(invoice.encounter_type)}
          </span>
        ),
      },
      {
        key: 'grand_total',
        header: 'Grand Total',
        icon: 'fa-indian-rupee-sign',
        align: 'right',
        cell: (invoice) => (
          <span className="whitespace-nowrap font-bold tabular-nums text-neutral-900">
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
          <span
            className={`whitespace-nowrap font-semibold tabular-nums ${
              invoice.amount_due > 0 ? 'text-rose-700' : 'text-neutral-400'
            }`}
          >
            {formatMoney(invoice.amount_due)}
          </span>
        ),
      },
      {
        key: 'payment_status',
        header: 'Status',
        align: 'center',
        isBadge: true,
        cell: (invoice) => <InvoiceStatusBadge status={invoice.payment_status} />,
      },
    ],
    [],
  );

  const emptyState = (
    <EmptyState
      icon="fa-file-invoice-dollar"
      title={hasActiveFilters ? 'No invoices match these filters' : 'No invoices yet'}
      description={
        hasActiveFilters
          ? 'Try widening the date range or clearing the patient, status and encounter filters.'
          : 'Raise the first invoice for a consultation, procedure, lab order or pharmacy sale.'
      }
      actionLabel={hasActiveFilters ? 'Clear filters' : 'New Invoice'}
      onAction={hasActiveFilters ? resetFilters : () => setBuilderOpen(true)}
    />
  );

  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = total === 0 ? 0 : Math.min(page * PAGE_SIZE, total);

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-3 sm:p-6">
      <PageHeader
        title="Invoices"
        subtitle="Every billed encounter, with what has been collected against it."
        icon="fa-solid fa-file-invoice-dollar"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Billing' },
          { label: 'Invoices' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/billing/outstanding')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary"
            >
              <i className="fa-solid fa-hourglass-half text-[11px]" aria-hidden />
              Outstanding
            </button>
            <button
              type="button"
              onClick={() => setBuilderOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-primary-dark"
            >
              <i className="fa-solid fa-plus text-[11px]" aria-hidden />
              New Invoice
            </button>
          </>
        }
      />

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search invoice no or patient..."
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        statusOptions={[
          { value: 'all', label: 'All Statuses' },
          ...PAYMENT_STATUSES.map((status) => ({
            value: status,
            label: PAYMENT_STATUS_LABELS[status],
          })),
        ]}
        selectFilters={[
          {
            id: 'patient',
            label: 'Filter by patient',
            value: patientId,
            onChange: setPatientId,
            allLabel: 'All Patients',
            options: patients.map((patient) => ({
              value: patient.id,
              label: `${patient.full_name} (${patient.uhid})`,
            })),
          },
          {
            id: 'encounter',
            label: 'Filter by encounter type',
            value: encounterFilter,
            onChange: setEncounterFilter,
            allLabel: 'All Encounters',
            options: ENCOUNTER_TYPES.map((type) => ({
              value: type,
              label: ENCOUNTER_TYPE_LABELS[type],
            })),
          },
        ]}
        startDate={fromDate}
        onStartDateChange={setFromDate}
        endDate={toDate}
        onEndDateChange={setToDate}
        onReset={resetFilters}
        hasActiveFilters={hasActiveFilters}
      />

      <DataTable<HmsInvoice>
        title="Invoices"
        subtitle={
          loading
            ? 'Loading invoices...'
            : `Showing ${rangeStart}-${rangeEnd} of ${total.toLocaleString('en-IN')} invoices`
        }
        data={invoices}
        columns={columns}
        loading={loading}
        onRowClick={(invoice) => navigate(`/hospital/billing/invoices/${invoice.id}`)}
        emptyState={emptyState}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        mobileFallback
        headerActions={
          <button
            type="button"
            onClick={() => void loadInvoices()}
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
          aria-label="Invoice pages"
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

      <InvoiceBuilderModal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        onCreated={(invoice) => {
          setBuilderOpen(false);
          navigate(`/hospital/billing/invoices/${invoice.id}`);
        }}
      />
    </div>
  );
}
