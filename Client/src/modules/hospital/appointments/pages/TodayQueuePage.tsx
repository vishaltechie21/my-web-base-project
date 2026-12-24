/**
 * Today's OPD queue.
 *
 * Rows are ordered by appointment time and grouped by status, most urgent
 * group first. Each row offers only the one transition the server will accept
 * (check in -> start -> complete), plus no-show while the patient has not been
 * seen. The list re-fetches after every action and polls so a shared screen at
 * the front desk stays current.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { format } from 'date-fns';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { hospitalAppointmentApi, type AppointmentStatusAction } from '@shared/api/hospitalApi';
import type { HmsAppointment, HmsAppointmentStatus } from '@hospital/types';
import {
  DASH,
  errorMessage,
  formatTime,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';
import {
  appointmentStatusLabel,
  appointmentStatusView,
  appointmentTypeLabel,
  canMarkNoShow,
  nextQueueAction,
  QUEUE_GROUPS,
} from '@hospital/appointments/components/appointmentStatus';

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

export default function TodayQueuePage() {
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState<HmsAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noShowTarget, setNoShowTarget] = useState<HmsAppointment | null>(null);

  const todayLabel = useMemo(() => format(new Date(), 'EEEE, dd MMM yyyy'), []);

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
      });
      const rows = [...(first.data ?? [])];
      const pages = Math.min(first.totalPages ?? 1, MAX_PAGES);
      for (let page = 2; page <= pages; page += 1) {
        const next = await hospitalAppointmentApi.today({
          page,
          limit: PAGE_LIMIT,
          includeClosed: true,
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
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void load(true);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const runAction = async (appointment: HmsAppointment, action: AppointmentStatusAction) => {
    setBusyId(appointment.id);
    try {
      await hospitalAppointmentApi.setStatus(appointment.id, action);
      toast.success(`${ACTION_DONE_MESSAGE[action]}: ${appointment.patient_name ?? ''}`.trim());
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
      <div className="p-4 sm:p-6">
        <Loader label="Loading today's queue..." embedded />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <PageHeader
        title="Today's Queue"
        subtitle={todayLabel}
        icon="fa-solid fa-list-check"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Appointments', href: '/hospital/appointments' },
          { label: 'Today' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              className={SECONDARY_BUTTON_CLASS}
            >
              <i
                className={`fa-solid fa-rotate-right text-[11px] ${refreshing ? 'fa-spin' : ''}`}
                aria-hidden
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/hospital/appointments')}
              className={PRIMARY_BUTTON_CLASS}
            >
              <i className="fa-solid fa-calendar-plus text-[11px]" aria-hidden />
              <span>Book Appointment</span>
            </button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Waiting', value: waiting, tone: 'bg-sky-50 text-sky-700' },
          { label: 'Checked In', value: checkedIn, tone: 'bg-amber-50 text-amber-700' },
          { label: 'In Consultation', value: inConsultation, tone: 'bg-purple-50 text-purple-700' },
          { label: 'Completed', value: completed, tone: 'bg-emerald-50 text-emerald-700' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-neutral-200/80 bg-white p-3 shadow-2xs"
          >
            <span
              className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${item.tone}`}
            >
              {item.label}
            </span>
            <p className="mt-1 text-xl font-bold text-neutral-900">{item.value}</p>
          </div>
        ))}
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
            actionLabel="Book Appointment"
            onAction={() => navigate('/hospital/appointments')}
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

                        {next && (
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

                        {canMarkNoShow(item.status) && (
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
