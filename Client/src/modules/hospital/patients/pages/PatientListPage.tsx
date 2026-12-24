/**
 * Patient register: server-paginated and server-searched.
 *
 * The search term is debounced and sent to the API as `search` -- the list is
 * paginated server side, so filtering the current page in the browser would
 * only ever search the rows that happen to be loaded.
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import EmptyState from '@shared/components/ui/EmptyState';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { useDebounce } from '@shared/hooks/useDebounce';
import { hospitalPatientApi } from '@shared/api/hospitalApi';
import type { HmsPatient } from '@hospital/types';
import HospitalPager from '@hospital/dashboard/components/HospitalPager';
import {
  ageGenderLabel,
  DASH,
  errorMessage,
  formatDate,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

export default function PatientListPage() {
  const navigate = useNavigate();

  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput.trim(), SEARCH_DEBOUNCE_MS);

  const [page, setPage] = useState(1);
  const [patients, setPatients] = useState<HmsPatient[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // A new search term always restarts at page 1. Adjusting during render (rather
  // than in an effect) keeps the fetch below from firing once for the stale page.
  const [appliedSearch, setAppliedSearch] = useState(debouncedSearch);
  if (appliedSearch !== debouncedSearch) {
    setAppliedSearch(debouncedSearch);
    setPage(1);
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await hospitalPatientApi.list({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch || undefined,
      });
      setPatients(result.data ?? []);
      setTotal(result.total ?? 0);
      setTotalPages(result.totalPages ?? 1);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      setPatients([]);
      setTotal(0);
      setTotalPages(1);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: DataTableColumn<HmsPatient>[] = [
    {
      key: 'uhid',
      header: 'UHID',
      icon: 'fa-id-card',
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-primary">{item.uhid || DASH}</span>
      ),
    },
    {
      key: 'full_name',
      header: 'Patient',
      icon: 'fa-user',
      cell: (item) => (
        <div className="min-w-0">
          <div className="truncate font-semibold text-neutral-900">{item.full_name}</div>
          {item.email && (
            <div className="truncate text-[10px] text-neutral-500">{item.email}</div>
          )}
        </div>
      ),
    },
    {
      key: 'computed_age',
      header: 'Age / Gender',
      icon: 'fa-venus-mars',
      cell: (item) => <span className="text-neutral-700">{ageGenderLabel(item)}</span>,
    },
    {
      key: 'mobile',
      header: 'Mobile',
      icon: 'fa-phone',
      cell: (item) => (
        <span className="whitespace-nowrap font-medium text-neutral-800">
          {item.mobile || DASH}
        </span>
      ),
    },
    {
      key: 'city',
      header: 'City',
      icon: 'fa-location-dot',
      cell: (item) => <span className="text-neutral-700">{item.city || DASH}</span>,
    },
    {
      key: 'created_at',
      header: 'Registered',
      icon: 'fa-calendar-plus',
      cell: (item) => (
        <span className="whitespace-nowrap text-neutral-600">{formatDate(item.created_at)}</span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      icon: 'fa-circle-info',
      cell: (item) => <StatusBadge status={item.is_active ? 'active' : 'inactive'} />,
    },
  ];

  const emptyState = error ? (
    <EmptyState
      icon="fa-triangle-exclamation"
      title="Could not load patients"
      description={error}
      actionLabel="Try again"
      onAction={() => void load()}
    />
  ) : debouncedSearch ? (
    <EmptyState
      icon="fa-magnifying-glass"
      title="No patients match that search"
      description={`Nothing found for "${debouncedSearch}". Try a UHID, a mobile number or part of the name.`}
      actionLabel="Clear search"
      onAction={() => setSearchInput('')}
    />
  ) : (
    <EmptyState
      icon="fa-hospital-user"
      title="No patients registered yet"
      description="Register the first patient to start booking appointments and raising invoices."
      actionLabel="Register Patient"
      onAction={() => navigate('/hospital/patients/new')}
    />
  );

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <PageHeader
        title="Patients"
        subtitle="Every patient registered at this hospital."
        icon="fa-solid fa-hospital-user"
        breadcrumbs={[{ label: 'Hospital', href: '/hospital/dashboard' }, { label: 'Patients' }]}
        actions={
          <button
            type="button"
            onClick={() => navigate('/hospital/patients/new')}
            className={PRIMARY_BUTTON_CLASS}
          >
            <i className="fa-solid fa-user-plus text-[11px]" aria-hidden />
            <span>Register Patient</span>
          </button>
        }
      />

      <DataTable<HmsPatient>
        title="Patient Register"
        subtitle={
          loading
            ? 'Loading patients...'
            : `${total.toLocaleString('en-IN')} patient${total === 1 ? '' : 's'}${
                debouncedSearch ? ` matching "${debouncedSearch}"` : ''
              }`
        }
        data={patients}
        columns={columns}
        loading={loading}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        onRowClick={(item) => navigate(`/hospital/patients/${item.id}`)}
        emptyState={emptyState}
        headerActions={
          <div className="relative w-full min-w-[200px] sm:w-64">
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, UHID or mobile..."
              aria-label="Search patients"
              className={`${INPUT_CLASS} pl-8`}
            />
            <i
              className="fa-solid fa-magnifying-glass pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-neutral-400"
              aria-hidden
            />
          </div>
        }
      />

      <HospitalPager
        page={page}
        totalPages={totalPages}
        total={total}
        limit={PAGE_SIZE}
        loading={loading}
        onPageChange={setPage}
      />
    </div>
  );
}
