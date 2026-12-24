import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { hospitalDepartmentApi, hospitalDoctorApi } from '@shared/api/hospitalApi';
import type { HmsDepartment, HmsDoctor, HmsListQuery } from '@hospital/types';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import EmptyState from '@shared/components/ui/EmptyState';
import { FilterBar } from '@shared/components/ui/FilterBar';
import AddDoctorModal from '@hospital/doctors/components/AddDoctorModal';
import DoctorIdentityCell from '@hospital/doctors/components/DoctorIdentityCell';
import HmsPagination from '@hospital/doctors/components/HmsPagination';
import { doctorIdentity, formatMoney } from '@hospital/doctors/components/doctorFormat';

const PAGE_SIZE = 20;

export default function DoctorListPage() {
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState<HmsDoctor[]>([]);
  const [departments, setDepartments] = useState<HmsDepartment[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [knownDoctorUserIds, setKnownDoctorUserIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('all');
  const [specialization, setSpecialization] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Any filter change restarts paging, otherwise page 4 of a 1-page result is empty.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, departmentId, specialization, activeFilter]);

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    try {
      const query: HmsListQuery = { page, limit: PAGE_SIZE };
      if (debouncedSearch) query.search = debouncedSearch;
      if (departmentId !== 'all') query.departmentId = departmentId;
      if (specialization !== 'all') query.specialization = specialization;
      if (activeFilter !== 'all') query.is_active = activeFilter === 'active';

      const result = await hospitalDoctorApi.list(query);
      setDoctors(result.data);
      setTotal(result.total);
      setTotalPages(Math.max(result.totalPages, 1));
    } catch (err) {
      setDoctors([]);
      setTotal(0);
      setTotalPages(1);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, departmentId, specialization, activeFilter]);

  useEffect(() => {
    void loadDoctors();
  }, [loadDoctors]);

  /** One-time lookups that feed the filter dropdowns and the add-doctor modal. */
  const loadReferenceData = useCallback(async () => {
    try {
      const [departmentResult, doctorResult] = await Promise.all([
        hospitalDepartmentApi.list({ limit: 100, is_active: true }),
        hospitalDoctorApi.list({ limit: 100 }),
      ]);

      setDepartments(departmentResult.data);
      setKnownDoctorUserIds(doctorResult.data.map((doctor) => doctor.user_id));

      const uniqueSpecializations = Array.from(
        new Set(
          doctorResult.data
            .map((doctor) => doctor.specialization?.trim())
            .filter((value): value is string => Boolean(value))
        )
      ).sort((a, b) => a.localeCompare(b));
      setSpecializations(uniqueSpecializations);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  }, []);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  const columns = useMemo<DataTableColumn<HmsDoctor>[]>(
    () => [
      {
        key: 'doctor',
        header: 'Doctor',
        icon: 'fa-user-doctor',
        isTitle: true,
        cell: (doctor) => <DoctorIdentityCell doctor={doctor} />,
      },
      {
        key: 'registration_no',
        header: 'Registration no',
        inDl: true,
        cell: (doctor) => (
          <span className="font-mono text-xs text-neutral-700">
            {doctor.registration_no || '—'}
          </span>
        ),
      },
      {
        key: 'department',
        header: 'Department',
        inDl: true,
        cell: (doctor) => (
          <span className="text-xs text-neutral-700">
            {doctorIdentity(doctor).departmentName || 'Unassigned'}
          </span>
        ),
      },
      {
        key: 'experience_years',
        header: 'Experience',
        align: 'right',
        inDl: true,
        cell: (doctor) => (
          <span className="text-xs tabular-nums text-neutral-700">
            {doctor.experience_years === null ? '—' : `${doctor.experience_years} yrs`}
          </span>
        ),
      },
      {
        key: 'consultation_fee',
        header: 'Consultation fee',
        align: 'right',
        inDl: true,
        cell: (doctor) => (
          <span className="text-xs font-semibold tabular-nums text-neutral-900">
            {formatMoney(doctor.consultation_fee)}
          </span>
        ),
      },
      {
        key: 'is_active',
        header: 'Status',
        align: 'center',
        isBadge: true,
        cell: (doctor) => <StatusBadge status={doctor.is_active ? 'active' : 'inactive'} />,
      },
    ],
    []
  );

  const hasActiveFilters =
    Boolean(search) ||
    departmentId !== 'all' ||
    specialization !== 'all' ||
    activeFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setDepartmentId('all');
    setSpecialization('all');
    setActiveFilter('all');
  };

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Doctors"
        subtitle="Staff accounts with a clinical profile attached"
        icon="fa-solid fa-user-doctor"
        breadcrumbs={[{ label: 'Hospital', href: '/hospital/dashboard' }, { label: 'Doctors' }]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/departments')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
            >
              <i className="fa-solid fa-sitemap text-[11px]" aria-hidden="true" />
              <span>Departments</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <i className="fa-solid fa-plus text-[11px]" aria-hidden="true" />
              <span>Add Doctor</span>
            </button>
          </>
        }
      />

      {/* FilterBar brings its own bottom margin. */}
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search doctors by name"
        statusValue={activeFilter}
        onStatusChange={setActiveFilter}
        statusOptions={[
          { value: 'all', label: 'All statuses' },
          { value: 'active', label: 'Active' },
          { value: 'inactive', label: 'Inactive' },
        ]}
        selectFilters={[
          {
            id: 'department',
            label: 'Department',
            value: departmentId,
            onChange: setDepartmentId,
            allLabel: 'All departments',
            options: departments.map((department) => ({
              value: department.id,
              label: department.name,
            })),
          },
          {
            id: 'specialization',
            label: 'Specialization',
            value: specialization,
            onChange: setSpecialization,
            allLabel: 'All specializations',
            options: specializations.map((value) => ({ value, label: value })),
          },
        ]}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      <DataTable<HmsDoctor>
        title="Doctor directory"
        subtitle={
          loading
            ? 'Loading doctors...'
            : `${total} doctor${total === 1 ? '' : 's'} match the current filters`
        }
        data={doctors}
        columns={columns}
        loading={loading}
        onRowClick={(doctor) => navigate(`/hospital/doctors/${doctor.id}`)}
        rowActions={(doctor) => (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                navigate(`/hospital/doctors/${doctor.id}/schedule`);
              }}
              title="Schedule"
              aria-label={`Open schedule for ${doctorIdentity(doctor).name}`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium cursor-pointer"
            >
              <i className="fa-solid fa-calendar-days text-[10px]" aria-hidden="true" />
              <span className="hidden sm:inline">Schedule</span>
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                navigate(`/hospital/doctors/${doctor.id}`);
              }}
              title="View profile"
              aria-label={`View profile of ${doctorIdentity(doctor).name}`}
              className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-600 cursor-pointer"
            >
              <i className="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
            </button>
          </div>
        )}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        defaultDensity="compact"
        stickyHeader
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-user-doctor"
            title={hasActiveFilters ? 'No doctors match these filters' : 'No doctors registered yet'}
            description={
              hasActiveFilters
                ? 'Try clearing the department, specialization or status filter.'
                : 'A doctor is an existing staff account with a clinical profile attached. Pick a staff member to get started.'
            }
            actionLabel={hasActiveFilters ? 'Clear filters' : 'Add Doctor'}
            onAction={hasActiveFilters ? resetFilters : () => setShowAddModal(true)}
          />
        }
      />

      <HmsPagination
        page={page}
        totalPages={totalPages}
        total={total}
        limit={PAGE_SIZE}
        loading={loading}
        onPageChange={setPage}
      />

      <AddDoctorModal
        isOpen={showAddModal}
        departments={departments}
        existingDoctorUserIds={knownDoctorUserIds}
        onClose={() => setShowAddModal(false)}
        onCreated={(doctor) => {
          setShowAddModal(false);
          void loadDoctors();
          void loadReferenceData();
          navigate(`/hospital/doctors/${doctor.id}`);
        }}
      />
    </div>
  );
}
