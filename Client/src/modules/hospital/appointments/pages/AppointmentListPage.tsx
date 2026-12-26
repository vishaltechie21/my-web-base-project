/**
 * Appointment register: server-paginated, filterable by status, doctor,
 * department and date range, with booking / reschedule / cancel actions.
 */
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import EmptyState from '@shared/components/ui/EmptyState';
import PageHeader from '@shared/components/ui/PageHeader';
import { EntrySearch } from '@shared/components/workbench';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { usePermissions } from '@core/auth/permissions-context';
import StatusBadge from '@shared/components/ui/StatusBadge';
import {
  hospitalAppointmentApi,
} from '@shared/api/hospitalApi';
import type { HmsAppointment, HmsPatient } from '@hospital/types';
import { CreatableSelect, Modal, Pagination } from '@shared/components/ui';
import {
  DASH,
  errorMessage,
  formatDate,
  formatMoney,
  formatTime,
  INPUT_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';
import BookAppointmentModal from '@hospital/appointments/components/BookAppointmentModal';
import RescheduleModal from '@hospital/appointments/components/RescheduleModal';
import {
  APPOINTMENT_STATUSES,
  appointmentStatusLabel,
  appointmentStatusView,
  appointmentTypeLabel,
  isClosedAppointment,
} from '@hospital/appointments/components/appointmentStatus';
import DoctorSelect from '@hospital/shared/components/selects/DoctorSelect';
import DepartmentSelect from '@hospital/shared/components/selects/DepartmentSelect';

const PAGE_SIZE = 20;

interface Filters {
  status: string;
  doctorId: string;
  departmentId: string;
  from: string;
  to: string;
}

const EMPTY_FILTERS: Filters = {
  status: '',
  doctorId: '',
  departmentId: '',
  from: '',
  to: '',
};

export default function AppointmentListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefillPatient = ((location.state as { prefillPatient?: HmsPatient } | null)?.prefillPatient) ?? null;
  const [detailTarget, setDetailTarget] = useState<HmsAppointment | null>(null);

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);

  const [appointments, setAppointments] = useState<HmsAppointment[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);


  const entry = useEntrySearch<HmsAppointment>();
  const canManage = usePermissions().hasPermission('manage_hospital_appointments');
  const canCancel = usePermissions().hasPermission('cancel_hospital_appointments');
  const [cancelTarget, setCancelTarget] = useState<HmsAppointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Changing a filter always restarts at page 1; adjusting during render keeps
  // the fetch below from firing once for the stale page.
  const filterKey = `${filters.status}|${filters.doctorId}|${filters.departmentId}|${filters.from}|${filters.to}`;
  const [appliedFilterKey, setAppliedFilterKey] = useState(filterKey);
  if (appliedFilterKey !== filterKey) {
    setAppliedFilterKey(filterKey);
    setPage(1);
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await hospitalAppointmentApi.list({
        page,
        limit: PAGE_SIZE,
        sortBy: 'scheduled_at',
        sortOrder: 'desc',
        status: filters.status || undefined,
        doctorId: filters.doctorId || undefined,
        departmentId: filters.departmentId || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      });
      setAppointments(result.data ?? []);
      setTotal(result.total ?? 0);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      setAppointments([]);
      setTotal(0);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await hospitalAppointmentApi.cancel(cancelTarget.id, cancelReason.trim() || undefined);
      toast.success(`Appointment ${cancelTarget.appointment_no} cancelled`);
      setCancelTarget(null);
      setCancelReason('');
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const columns: DataTableColumn<HmsAppointment>[] = [
    {
      key: 'appointment_no',
      header: 'Appointment',
      icon: 'fa-hashtag',
      cell: (item) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDetailTarget(item);
          }}
          className="font-mono text-xs font-bold text-primary hover:underline cursor-pointer"
        >
          {item.appointment_no}
        </button>
      ),
    },
    {
      key: 'scheduled_at',
      header: 'Date / Time',
      icon: 'fa-clock',
      cell: (item) => (
        <div className="whitespace-nowrap">
          <div className="font-semibold text-neutral-900">{formatDate(item.scheduled_at)}</div>
          <div className="text-[10px] text-neutral-500">{formatTime(item.scheduled_at)}</div>
        </div>
      ),
    },
    {
      key: 'patient_name',
      header: 'Patient',
      icon: 'fa-user',
      cell: (item) => (
        <div className="min-w-0">
          <div className="truncate font-semibold text-neutral-900">
            {item.patient_name || DASH}
          </div>
          <div className="truncate font-mono text-[10px] text-neutral-500">
            {item.patient_uhid || DASH}
          </div>
        </div>
      ),
    },
    {
      key: 'doctor_name',
      header: 'Doctor',
      icon: 'fa-user-doctor',
      cell: (item) => <span className="text-neutral-700">{item.doctor_name || DASH}</span>,
    },
    {
      key: 'department_name',
      header: 'Department',
      icon: 'fa-building',
      cell: (item) => <span className="text-neutral-700">{item.department_name || DASH}</span>,
    },
    {
      key: 'appointment_type',
      header: 'Type',
      icon: 'fa-stethoscope',
      cell: (item) => (
        <span className="text-neutral-600">{appointmentTypeLabel(item.appointment_type)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-circle-info',
      cell: (item) => <StatusBadge {...appointmentStatusView(item.status)} />,
    },
    {
      key: 'consultation_fee',
      header: 'Fee',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      cell: (item) => (
        <span className="whitespace-nowrap font-semibold text-neutral-900">
          {formatMoney(item.consultation_fee)}
        </span>
      ),
    },
  ];

  const hasFilters = Object.values(filters).some((value) => value.length > 0);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <PageHeader
        title="Appointments"
        subtitle="Every booking, past and upcoming."
        icon="fa-solid fa-calendar-check"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Appointments' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/appointments/today')}
              className={SECONDARY_BUTTON_CLASS}
            >
              <i className="fa-solid fa-list-check text-[11px]" aria-hidden />
              <span>Today</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/hospital/appointments/calendar')}
              className={SECONDARY_BUTTON_CLASS}
            >
              <i className="fa-solid fa-calendar-days text-[11px]" aria-hidden />
              <span>Calendar</span>
            </button>
          </>
        }
      />

      <EntrySearch
        state={entry}
        canCreate={canManage}
        newLabel="Book appointment"
        entry={
          entry.record ? (
            <RescheduleModal
              isOpen
              appointment={entry.record}
              onClose={entry.close}
              onRescheduled={() => {
                entry.close();
                void load();
              }}
            />
          ) : (
            <BookAppointmentModal
              isOpen
              initialPatient={prefillPatient}
              onClose={entry.close}
              onBooked={() => {
                entry.close();
                void load();
              }}
            />
          )
        }
      >
      <div className="mb-4 rounded-2xl border border-neutral-200/80 bg-white p-3.5 shadow-2xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-neutral-700">Status</span>
            <CreatableSelect
              value={filters.status}
              onChange={(val) => setFilters((prev) => ({ ...prev, status: val }))}
              emptyLabel="All statuses"
              options={APPOINTMENT_STATUSES.map((status) => ({
                value: status,
                label: appointmentStatusLabel(status),
              }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-neutral-700">Doctor</span>
            <DoctorSelect
              size="sm"
              value={filters.doctorId}
              onChange={(val) => setFilters((prev) => ({ ...prev, doctorId: val }))}
              emptyLabel="All doctors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-neutral-700">Department</span>
            <DepartmentSelect
              size="sm"
              value={filters.departmentId}
              onChange={(val) => setFilters((prev) => ({ ...prev, departmentId: val }))}
              emptyLabel="All departments"
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-neutral-700">From</span>
            <input
              type="date"
              value={filters.from}
              onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value }))}
              className={INPUT_CLASS}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-neutral-700">To</span>
            <input
              type="date"
              value={filters.to}
              onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value }))}
              className={INPUT_CLASS}
            />
          </label>
        </div>

        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-neutral-600 transition-colors hover:bg-neutral-100"
            >
              <i className="fa-solid fa-filter-circle-xmark text-[10px]" aria-hidden />
              <span>Clear filters</span>
            </button>
          </div>
        )}
      </div>

      <DataTable<HmsAppointment>
        title="Appointment Register"
        subtitle={
          loading
            ? 'Loading appointments...'
            : `${total.toLocaleString('en-IN')} appointment${total === 1 ? '' : 's'}`
        }
        data={appointments}
        columns={columns}
        loading={loading}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        onRowClick={(item) => navigate(`/hospital/patients/${item.patient_id}`)}
        rowActions={(item) => {
          const closed = isClosedAppointment(item.status);
          return (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={closed || !canManage}
                onClick={() => entry.open(item, 'reschedule')}
                title={closed ? 'This appointment is closed' : 'Reschedule'}
                aria-label={`Reschedule ${item.appointment_no}`}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                <i className="fa-solid fa-calendar-day text-[11px]" aria-hidden />
              </button>
              <button
                type="button"
                disabled={closed || !canCancel}
                onClick={() => {
                  setCancelReason('');
                  setCancelTarget(item);
                }}
                title={closed ? 'This appointment is closed' : 'Cancel'}
                aria-label={`Cancel ${item.appointment_no}`}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:border-rose-300 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <i className="fa-solid fa-ban text-[11px]" aria-hidden />
              </button>
            </div>
          );
        }}
        emptyState={
          error ? (
            <EmptyState
              icon="fa-triangle-exclamation"
              title="Could not load appointments"
              description={error}
              actionLabel="Try again"
              onAction={() => void load()}
            />
          ) : hasFilters ? (
            <EmptyState
              icon="fa-filter-circle-xmark"
              title="No appointments match these filters"
              description="Widen the date range or clear the filters to see more."
              actionLabel="Clear filters"
              onAction={() => setFilters(EMPTY_FILTERS)}
            />
          ) : (
            <EmptyState
              icon="fa-calendar-check"
              title="No appointments yet"
              description="Book the first appointment and it will show up here."
              actionLabel={canManage ? 'Book Appointment' : undefined}
              onAction={entry.openNew}
            />
          )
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

      {detailTarget && (
        <Modal
          isOpen
          onClose={() => setDetailTarget(null)}
          title={detailTarget.appointment_no}
          subtitle={`${detailTarget.patient_name || 'Patient'} · ${formatDate(detailTarget.scheduled_at)} at ${formatTime(detailTarget.scheduled_at)}`}
          icon="fa-solid fa-calendar-check"
          size="md"
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-neutral-50 border border-neutral-200 p-3">
              <div>
                <p className="text-[10px] font-bold uppercase text-neutral-500">Patient</p>
                <p className="font-semibold text-neutral-900 mt-0.5">{detailTarget.patient_name || DASH}</p>
                <p className="font-mono text-[10px] text-neutral-500">{detailTarget.patient_uhid || ''}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-neutral-500">Doctor</p>
                <p className="font-semibold text-neutral-900 mt-0.5">{detailTarget.doctor_name || DASH}</p>
                <p className="text-[10px] text-neutral-500">{detailTarget.department_name || ''}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-neutral-500">Status</p>
                <div className="mt-1"><StatusBadge {...appointmentStatusView(detailTarget.status)} /></div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-neutral-500">Consultation Fee</p>
                <p className="font-semibold text-neutral-900 mt-0.5">{formatMoney(detailTarget.consultation_fee)}</p>
              </div>
            </div>
            {detailTarget.reason && (
              <div className="rounded-xl bg-neutral-50 p-3">
                <p className="text-[10px] font-bold uppercase text-neutral-500">Reason</p>
                <p className="text-neutral-800 mt-0.5">{detailTarget.reason}</p>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => navigate(`/hospital/patients/${detailTarget.patient_id}`)}
                className={SECONDARY_BUTTON_CLASS}
              >
                Open Patient
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate('/hospital/prescriptions?mode=entry', {
                    state: { prefillAppointment: detailTarget },
                  })
                }
                className={SECONDARY_BUTTON_CLASS}
              >
                Write Prescription
              </button>
            </div>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        title="Cancel this appointment?"
        variant="danger"
        confirmLabel="Cancel appointment"
        cancelLabel="Keep it"
        loading={cancelling}
        onCancel={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        onConfirm={() => void confirmCancel()}
        message={
          <div className="space-y-2">
            <p>
              {cancelTarget?.appointment_no} for{' '}
              <strong className="text-neutral-700">{cancelTarget?.patient_name || 'patient'}</strong>{' '}
              on {formatDate(cancelTarget?.scheduled_at)} at{' '}
              {formatTime(cancelTarget?.scheduled_at)} will be cancelled. The slot is released for
              someone else.
            </p>
            <input
              type="text"
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Reason (optional)"
              aria-label="Cancellation reason"
              className={INPUT_CLASS}
            />
          </div>
        }
      />
    </div>
  );
}
