/**
 * Today's OPD queue, for the whole hospital or for one doctor.
 *
 * Rows are ordered by appointment time and grouped by status, most urgent
 * group first. Each row offers only the one transition the server will accept
 * (check in -> start -> complete), plus no-show while the patient has not been
 * seen. The list re-fetches after every action and polls so a shared screen at
 * the front desk stays current.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import { useVisibleInterval } from '@shared/hooks/useVisibleInterval';
import { usePermissions } from '@core/auth/permissions-context';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { hospitalAppointmentApi, type AppointmentStatusAction } from '@shared/api/hospitalApi';
import type { HmsAppointment, HmsAppointmentStatus } from '@hospital/types';
import {
  DASH,
  errorMessage,
  formatTime,
  PRIMARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';
import {
  appointmentStatusLabel,
  appointmentStatusView,
  appointmentTypeLabel,
  canMarkNoShow,
  nextQueueAction,
  QUEUE_GROUPS,
} from '@hospital/appointments/components/appointmentStatus';
import { Button } from '@shared/components/ui/Button';

const PAGE_LIMIT = 100;
const MAX_PAGES = 5;
const REFRESH_MS = 60_000;

const ACTION_DONE_MESSAGE: Record<AppointmentStatusAction, string> = {
  check_in: 'Patient checked in',
  start: 'Consultation started',
  complete: 'Consultation completed',
  no_show: 'Marked as no-show',
};

function byScheduledTime(a: HmsAppointment, b: HmsAppointment): number {
  return a.scheduled_at.localeCompare(b.scheduled_at);
}

interface TodayQueueBoardProps {
  /** Only this doctor's patients. Leave out for the whole hospital. */
  doctorId?: string;
  /** Extra buttons on a row, e.g. "Prescribe" for the doctor. */
  renderActions?: (appointment: HmsAppointment) => ReactNode;
}

export default function TodayQueueBoard({ doctorId, renderActions }: TodayQueueBoardProps) {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission('manage_hospital_appointments');
  // A screen that brings its own row buttons brings its own prescribe button.
  const canPrescribe = !renderActions && hasPermission('manage_hospital_prescriptions');

  const [appointments, setAppointments] = useState<HmsAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noShowTarget, setNoShowTarget] = useState<HmsAppointment | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      // The API caps a page at 100 rows, so walk the pages for a busy day.
      const first = await hospitalAppointmentApi.today({
        page: 1,
        limit: PAGE_LIMIT,
        includeClosed: true,
        doctorId,
      });
      const rows = [...(first.data ?? [])];
      const pages = Math.min(first.totalPages ?? 1, MAX_PAGES);
      for (let page = 2; page <= pages; page += 1) {
        const next = await hospitalAppointmentApi.today({
          page,
          limit: PAGE_LIMIT,
          includeClosed: true,
          doctorId,
        });
        rows.push(...(next.data ?? []));
      }
      setAppointments(rows);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      setAppointments([]);
      toast.error(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [doctorId]);

  useEffect(() => {
    void load();
  }, [load]);

  useVisibleInterval(() => void load(true), REFRESH_MS);

  const runAction = async (appointment: HmsAppointment, action: AppointmentStatusAction) => {
    setBusyId(appointment.id);
    try {
      const updated = (await hospitalAppointmentApi.setStatus(appointment.id, action)) as HmsAppointment & {
        auto_invoice_no?: string | null;
        auto_invoice_id?: string | null;
      };
      const invSuffix =
        action === 'complete' && updated?.auto_invoice_no
          ? ` · Draft invoice ${updated.auto_invoice_no} created`
          : '';
      toast.success(`${ACTION_DONE_MESSAGE[action]}: ${appointment.patient_name ?? ''}${invSuffix}`.trim());
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const groups = useMemo(() => {
    return QUEUE_GROUPS.map((status: HmsAppointmentStatus) => ({
      status,
      items: appointments.filter((item) => item.status === status).sort(byScheduledTime),
    })).filter((group) => group.items.length > 0);
  }, [appointments]);

  const waiting = appointments.filter(
    (item) => item.status === 'scheduled' || item.status === 'confirmed'
  ).length;
  const checkedIn = appointments.filter((item) => item.status === 'checked_in').length;
  const inConsultation = appointments.filter((item) => item.status === 'in_consultation').length;
  const completed = appointments.filter((item) => item.status === 'completed').length;

  if (loading) {
    return (
      <Loader label="Loading today's queue..." embedded />
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-600">
        {[
          { label: 'Waiting', value: waiting },
          { label: 'Checked in', value: checkedIn },
          { label: 'In consultation', value: inConsultation },
          { label: 'Completed', value: completed },
        ].map((item) => (
          <span key={item.label}>
            {item.label} <strong className="text-neutral-900">{item.value}</strong>
          </span>
        ))}
        <Button
          variant="secondary"
          size="sm"
          iconOnly
          icon={`fa-solid fa-rotate-right ${refreshing ? 'fa-spin' : ''}`}
          aria-label="Refresh"
          onClick={() => void load(true)}
          disabled={refreshing}
          className="ml-auto"
        />
      </div>

      {error && appointments.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
          <EmptyState
            icon="fa-triangle-exclamation"
            title="Could not load the queue"
            description={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
          <EmptyState
            icon="fa-calendar-check"
            title="Nobody in the queue today"
            description="Appointments booked for today appear here as soon as they are made."
            actionLabel={canManage ? 'Book Appointment' : undefined}
            onAction={() => navigate('/hospital/appointments?mode=entry')}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section
              key={group.status}
              className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-2xs"
            >
              <header className="flex items-center justify-between gap-2 border-b border-neutral-100 px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900">
                  <StatusBadge {...appointmentStatusView(group.status)} size="md" />
                </h2>
                <span className="text-[11px] font-semibold text-neutral-500">
                  {group.items.length} patient{group.items.length === 1 ? '' : 's'}
                </span>
              </header>

              <ul className="divide-y divide-neutral-100">
                {group.items.map((item) => {
                  const next = nextQueueAction(item.status);
                  const busy = busyId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="shrink-0 rounded-lg bg-neutral-100 px-2 py-1 text-[11px] font-bold text-neutral-700">
                          {formatTime(item.scheduled_at)}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => navigate(`/hospital/patients/${item.patient_id}`)}
                            className="block max-w-full cursor-pointer truncate text-left text-sm font-bold text-neutral-900 hover:text-primary"
                          >
                            {item.patient_name || DASH}
                          </button>
                          <p className="truncate text-[11px] text-neutral-500">
                            <span className="font-mono">{item.patient_uhid || item.appointment_no}</span>
                            {item.doctor_name ? ` · ${item.doctor_name}` : ''}
                            {` · ${appointmentTypeLabel(item.appointment_type)}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <StatusBadge {...appointmentStatusView(item.status)} size="md" />

                        {renderActions?.(item)}

                        {canPrescribe && item.status === 'in_consultation' && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate('/hospital/prescriptions?mode=entry', {
                                state: { prefillAppointment: item },
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-primary-300 bg-primary-50 px-3 py-2 text-xs font-semibold text-primary-800 transition-colors hover:bg-primary-100"
                          >
                            <i className="fa-solid fa-file-prescription text-[11px]" aria-hidden />
                            <span>Write Prescription</span>
                          </button>
                        )}

                        {canManage && next && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void runAction(item, next.action)}
                            className={PRIMARY_BUTTON_CLASS}
                          >
                            {busy ? (
                              <i
                                className="fa-solid fa-circle-notch fa-spin text-[11px]"
                                aria-hidden
                              />
                            ) : (
                              <i className={`fa-solid ${next.icon} text-[11px]`} aria-hidden />
                            )}
                            <span>{next.label}</span>
                          </button>
                        )}

                        {canManage && canMarkNoShow(item.status) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setNoShowTarget(item)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-600 transition-colors hover:border-rose-300 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <i className="fa-solid fa-user-slash text-[11px]" aria-hidden />
                            <span>No-show</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(noShowTarget)}
        title="Mark as no-show?"
        variant="warning"
        confirmLabel="Mark no-show"
        cancelLabel="Keep waiting"
        loading={Boolean(noShowTarget && busyId === noShowTarget.id)}
        onCancel={() => setNoShowTarget(null)}
        onConfirm={() => {
          const target = noShowTarget;
          if (!target) return;
          setNoShowTarget(null);
          void runAction(target, 'no_show');
        }}
        message={
          <p>
            {noShowTarget?.patient_name || 'This patient'} is currently{' '}
            {appointmentStatusLabel(noShowTarget?.status).toLowerCase()}. Marking a no-show closes
            the appointment and frees the slot.
          </p>
        }
      />
    </div>
  );
}
