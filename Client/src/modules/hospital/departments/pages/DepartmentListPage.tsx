import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { departmentQueries, doctorQueries } from '@hospital/shared/hooks/hospitalQueries';
import type { HmsDepartment } from '@hospital/types';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import EmptyState from '@shared/components/ui/EmptyState';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import DepartmentFormModal from '@hospital/departments/components/DepartmentFormModal';
import { formatMoney } from '@hospital/departments/components/departmentFormat';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';

export default function DepartmentListPage() {
  const navigate = useNavigate();

  // Both lists come from React Query now, so they are cached, shared with any
  // other screen asking for the same thing, and refetched after a write
  // instead of by hand.
  const departmentsQuery = departmentQueries.useList({ limit: 100 });
  const doctorsQuery = doctorQueries.useList({ limit: 100 });

  // Memoised so the identity only changes when the data does: the head-doctor
  // map below depends on `doctors`, and a fresh array every render would
  // rebuild it every render.
  const departments = useMemo(() => departmentsQuery.data?.data ?? [], [departmentsQuery.data]);
  const doctors = useMemo(() => doctorsQuery.data?.data ?? [], [doctorsQuery.data]);
  const loading = departmentsQuery.isPending;

  const deactivate = departmentQueries.useRemove();
  const deactivating = deactivate.isPending;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HmsDepartment | null>(null);

  const [pendingDeactivate, setPendingDeactivate] = useState<HmsDepartment | null>(null);
  /** A 409 from the server (upcoming appointments) is shown in full, not swallowed. */
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);

  // React Query surfaces an error but does not announce it; keep the toast the
  // page showed before.
  const loadError = departmentsQuery.error ?? doctorsQuery.error;
  useEffect(() => {
    if (loadError) {
      toast.error(loadError instanceof Error ? loadError.message : 'Something went wrong');
    }
  }, [loadError]);

  /** `head_doctor_id` stores a user id, so doctors are matched on `user_id`. */
  const headDoctorNames = useMemo(() => {
    const byUserId = new Map<string, string>();
    for (const doctor of doctors) {
      byUserId.set(doctor.user_id, doctorIdentity(doctor).name);
    }
    return byUserId;
  }, [doctors]);

  const handleDeactivate = async () => {
    if (!pendingDeactivate) return;
    setBlockedMessage(null);
    try {
      await deactivate.mutateAsync(pendingDeactivate.id);
      toast.success(`${pendingDeactivate.name} deactivated`);
      setPendingDeactivate(null);
      // No manual reload: useRemove invalidates the department list itself.
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      // 409: upcoming appointments still reference this department.
      if (/upcoming appointment/i.test(message)) {
        setBlockedMessage(message);
        setPendingDeactivate(null);
      }
      toast.error(message);
    }
  };

  const columns = useMemo<DataTableColumn<HmsDepartment>[]>(
    () => [
      {
        key: 'name',
        header: 'Department',
        icon: 'fa-sitemap',
        isTitle: true,
        cell: (department) => (
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 truncate">{department.name}</p>
            <p className="text-[11px] text-neutral-500 truncate">
              {department.code ? (
                <span className="font-mono">{department.code}</span>
              ) : (
                'No code'
              )}
              {department.location ? ` · ${department.location}` : ''}
            </p>
          </div>
        ),
      },
      {
        key: 'description',
        header: 'Description',
        inDl: true,
        cell: (department) => (
          <span className="text-xs text-neutral-600 line-clamp-2">
            {department.description || '—'}
          </span>
        ),
      },
      {
        key: 'phone',
        header: 'Phone',
        inDl: true,
        cell: (department) => (
          <span className="text-xs text-neutral-700 whitespace-nowrap">
            {department.phone || '—'}
          </span>
        ),
      },
      {
        key: 'head_doctor_id',
        header: 'Head doctor',
        inDl: true,
        cell: (department) => (
          <span className="text-xs text-neutral-700 truncate">
            {department.head_doctor_id
              ? headDoctorNames.get(department.head_doctor_id) || 'Assigned'
              : 'Not assigned'}
          </span>
        ),
      },
      {
        key: 'doctor_count',
        header: 'Doctors',
        align: 'center',
        inDl: true,
        cell: (department) => (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-semibold text-neutral-700 tabular-nums">
            <i className="fa-solid fa-user-doctor text-[9px] text-primary" aria-hidden="true" />
            {department.doctor_count ?? 0}
          </span>
        ),
      },
      {
        key: 'consultation_fee',
        header: 'Consultation fee',
        align: 'right',
        inDl: true,
        cell: (department) => (
          <span className="text-xs font-semibold tabular-nums text-neutral-900">
            {formatMoney(department.consultation_fee)}
          </span>
        ),
      },
      {
        key: 'is_active',
        header: 'Status',
        align: 'center',
        isBadge: true,
        cell: (department) => (
          <StatusBadge status={department.is_active ? 'active' : 'inactive'} />
        ),
      },
    ],
    [headDoctorNames]
  );

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Departments"
        subtitle="Clinical departments, their heads and default consultation fees"
        icon="fa-solid fa-sitemap"
        breadcrumbs={[{ label: 'Hospital', href: '/hospital/dashboard' }, { label: 'Departments' }]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/doctors')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
            >
              <i className="fa-solid fa-user-doctor text-[11px]" aria-hidden="true" />
              <span>Doctors</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <i className="fa-solid fa-plus text-[11px]" aria-hidden="true" />
              <span>New Department</span>
            </button>
          </>
        }
      />

      {blockedMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5"
        >
          <p className="flex items-start gap-2 text-xs font-medium text-amber-900">
            <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true" />
            <span>
              {blockedMessage}. Move or cancel those appointments first, then deactivate the
              department.
            </span>
          </p>
          <button
            type="button"
            onClick={() => setBlockedMessage(null)}
            aria-label="Dismiss"
            className="shrink-0 text-amber-700 hover:text-amber-900 cursor-pointer"
          >
            <i className="fa-solid fa-xmark text-xs" aria-hidden="true" />
          </button>
        </div>
      )}

      <DataTable<HmsDepartment>
        title="All departments"
        data={departments}
        columns={columns}
        loading={loading}
        showSearch
        searchPlaceholder="Search by name, code or location"
        searchKeys={['name', 'code', 'location', 'description']}
        defaultItemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50]}
        defaultDensity="compact"
        stickyHeader
        mobileFallback
        rowActions={(department) => (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEditing(department);
                setModalOpen(true);
              }}
              aria-label={`Edit ${department.name}`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium cursor-pointer"
            >
              <i className="fa-solid fa-pen text-[10px]" aria-hidden="true" />
              <span className="hidden sm:inline">Edit</span>
            </button>
            {department.is_active && (
              <button
                type="button"
                onClick={() => {
                  setBlockedMessage(null);
                  setPendingDeactivate(department);
                }}
                aria-label={`Deactivate ${department.name}`}
                title="Deactivate"
                className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer"
              >
                <i className="fa-solid fa-power-off text-[10px]" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        emptyState={
          <EmptyState
            icon="fa-sitemap"
            title="No departments yet"
            description="Create a department so doctors and appointments can be grouped under it."
            actionLabel="New Department"
            onAction={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          />
        }
      />

      <DepartmentFormModal
        isOpen={modalOpen}
        department={editing}
        doctors={doctors}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          setEditing(null);
          void departmentsQuery.refetch();
        }}
      />

      <ConfirmDialog
        isOpen={pendingDeactivate !== null}
        title={`Deactivate ${pendingDeactivate?.name ?? 'this department'}?`}
        message="The department stops appearing for new appointments and doctor assignments. It is not deleted, and it can be reactivated by editing it."
        confirmLabel="Deactivate"
        variant="warning"
        loading={deactivating}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setPendingDeactivate(null)}
      />
    </div>
  );
}
