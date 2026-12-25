/**
 * Every lab order, filterable and server-paged, with the "new order" composer
 * hanging off the page header.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import { EntrySearch } from '@shared/components/workbench';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { usePermissions } from '@core/auth/permissions-context';
import EmptyState from '@shared/components/ui/EmptyState';
import FilterBar from '@shared/components/ui/FilterBar';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabOrder, HmsListQuery, HmsPatient } from '@hospital/types';
import { LabStatusChip, PriorityBadge } from '@hospital/lab/components/LabChips';
import { Pagination } from '@shared/components/ui';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import NewLabOrderModal from '@hospital/lab/components/NewLabOrderModal';
import {
  LAB_ORDER_STATUSES,
  LAB_PRIORITIES,
  errorMessage,
  formatCount,
  formatDateTime,
  formatMoney,
  labStatusLabel,
  priorityMeta,
} from '@hospital/lab/components/labFormat';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

export default function LabOrderListPage() {
  const navigate = useNavigate();

  const [orders, setOrders] = useState<HmsLabOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const entry = useEntrySearch<never>();
  const canManage = usePermissions().hasPermission('manage_hospital_lab');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [patient, setPatient] = useState<HmsPatient | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const patientId = patient?.id ?? '';

  // Any filter change starts again at the first page.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, priority, patientId, fromDate, toDate]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query: HmsListQuery = { page, limit: PAGE_SIZE, sortBy: 'ordered_at', sortOrder: 'desc' };
      if (debouncedSearch) query.search = debouncedSearch;
      if (status !== 'all') query.status = status;
      if (priority !== 'all') query.priority = priority;
      if (patientId) query.patientId = patientId;
      if (fromDate) query.from = fromDate;
      if (toDate) query.to = toDate;

      const result = await hospitalLabApi.listOrders(query);
      setOrders(result?.data ?? []);
      setTotal(result?.total ?? 0);
      setTotalPages(Math.max(1, result?.totalPages ?? 1));
    } catch (err) {
      toast.error(errorMessage(err));
      setOrders([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, priority, patientId, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const hasActiveFilters = Boolean(
    search || status !== 'all' || priority !== 'all' || patientId || fromDate || toDate,
  );

  const resetFilters = () => {
    setSearch('');
    setStatus('all');
    setPriority('all');
    setPatient(null);
    setFromDate('');
    setToDate('');
  };

  const pageAmount = useMemo(
    () => orders.reduce((sum, order) => sum + (Number(order.total_amount) || 0), 0),
    [orders],
  );

  const columns: DataTableColumn<HmsLabOrder>[] = [
    {
      key: 'order_no',
      header: 'Order No',
      icon: 'fa-hashtag',
      cell: (order) => (
        <span className="font-mono text-[12px] font-bold text-primary">{order.order_no}</span>
      ),
    },
    {
      key: 'ordered_at',
      header: 'Ordered',
      icon: 'fa-calendar-day',
      cell: (order) => (
        <span className="whitespace-nowrap text-neutral-700">
          {formatDateTime(order.ordered_at)}
        </span>
      ),
    },
    {
      key: 'patient_name',
      header: 'Patient',
      icon: 'fa-user',
      cell: (order) => (
        <span className="font-semibold text-neutral-800">{order.patient_name || '--'}</span>
      ),
    },
    {
      key: 'doctor_name',
      header: 'Doctor',
      icon: 'fa-user-doctor',
      cell: (order) => <span className="text-neutral-700">{order.doctor_name || '--'}</span>,
    },
    {
      key: 'items',
      header: 'Tests',
      icon: 'fa-vials',
      align: 'center',
      widthClassName: 'w-[80px]',
      cell: (order) => (
        <span className="inline-flex min-w-7 items-center justify-center rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-bold text-neutral-700">
          {order.items ? formatCount(order.items.length) : '--'}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      icon: 'fa-bolt',
      widthClassName: 'w-[110px]',
      cell: (order) => <PriorityBadge priority={order.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-circle-half-stroke',
      widthClassName: 'w-[150px]',
      cell: (order) => <LabStatusChip status={order.status} />,
    },
    {
      key: 'total_amount',
      header: 'Amount',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      widthClassName: 'w-[120px]',
      cell: (order) => (
        <span className="font-bold text-neutral-900">{formatMoney(order.total_amount)}</span>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Lab Orders"
        subtitle={`${formatCount(total)} order${total === 1 ? '' : 's'} match the current filters`}
        icon="fa-solid fa-vials"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Laboratory' },
          { label: 'Orders' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/hospital/lab/worklist')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              <i className="fa-solid fa-flask-vial text-[11px]" aria-hidden />
              Worklist
            </button>
          </div>
        }
      />

      <EntrySearch
        state={entry}
        canCreate={canManage}
        newLabel="New lab order"
        entry={
          <NewLabOrderModal
            open
            onClose={entry.close}
            onCreated={(order) => {
              entry.close();
              if (order?.id) {
                navigate(`/hospital/lab/orders/${order.id}`);
                return;
              }
              void load();
            }}
          />
        }
      >
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search order no or patient..."
        statusValue={status}
        onStatusChange={setStatus}
        statusOptions={[
          { value: 'all', label: 'All Statuses' },
          ...LAB_ORDER_STATUSES.map((value) => ({ value, label: labStatusLabel(value) })),
        ]}
        selectFilters={[
          {
            id: 'priority',
            label: 'Filter by priority',
            value: priority,
            onChange: setPriority,
            allLabel: 'All Priorities',
            options: LAB_PRIORITIES.map((value) => ({
              value,
              label: priorityMeta(value).label,
            })),
          },
        ]}
        startDate={fromDate}
        onStartDateChange={setFromDate}
        endDate={toDate}
        onEndDateChange={setToDate}
        extraFilters={
          <div className="w-full min-w-[220px] flex-1 sm:w-64 sm:flex-none">
            <PatientPicker
              value={patient}
              onChange={setPatient}
              placeholder="Filter by patient..."
            />
          </div>
        }
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      <DataTable<HmsLabOrder>
        title="Lab Orders"
        subtitle={`Page ${page} of ${totalPages} · ${formatMoney(pageAmount)} on this page`}
        data={orders}
        columns={columns}
        loading={loading}
        onRowClick={(order) => navigate(`/hospital/lab/orders/${order.id}`)}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        stickyHeader
        striped
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-vials"
            title={hasActiveFilters ? 'No orders match these filters' : 'No lab orders yet'}
            description={
              hasActiveFilters
                ? 'Try widening the date range or clearing a filter.'
                : 'Raise the first lab order to get the bench started.'
            }
            actionLabel={hasActiveFilters ? 'Clear filters' : canManage ? 'New lab order' : undefined}
            onAction={hasActiveFilters ? resetFilters : entry.openNew}
          />
        }
      />

      <Pagination
        page={page}
        total={total}
        limit={PAGE_SIZE}
        loading={loading}
        onPageChange={setPage}
      />
      </EntrySearch>
    </div>
  );
}
