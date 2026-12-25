/**
 * Month calendar for appointments.
 *
 * The grid is plain date maths plus Tailwind -- no calendar dependency. One
 * month is fetched at a time with `from` / `to` spanning the visible grid, so
 * the leading and trailing days of the neighbouring months are populated too.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import EmptyState from '@shared/components/ui/EmptyState';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { hospitalAppointmentApi } from '@shared/api/hospitalApi';
import type { HmsAppointment } from '@hospital/types';
import {
  DASH,
  dayKey,
  errorMessage,
  formatTime,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';
import {
  appointmentStatusView,
  appointmentTypeLabel,
} from '@hospital/appointments/components/appointmentStatus';

/** Monday-first weeks. */
const WEEK_OPTIONS = { weekStartsOn: 1 } as const;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PAGE_LIMIT = 100;
const MAX_PAGES = 10;
const PREVIEW_PER_DAY = 2;

function byScheduledTime(a: HmsAppointment, b: HmsAppointment): number {
  return a.scheduled_at.localeCompare(b.scheduled_at);
}

export default function AppointmentCalendarPage() {
  const navigate = useNavigate();

  const [cursor, setCursor] = useState<Date>(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [appointments, setAppointments] = useState<HmsAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const gridStart = useMemo(() => startOfWeek(startOfMonth(cursor), WEEK_OPTIONS), [cursor]);
  const gridEnd = useMemo(() => endOfWeek(endOfMonth(cursor), WEEK_OPTIONS), [cursor]);
  const days = useMemo(
    () => eachDayOfInterval({ start: gridStart, end: gridEnd }),
    [gridStart, gridEnd]
  );

  const from = dayKey(gridStart);
  const to = dayKey(gridEnd);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // A page is capped at 100 rows server side, so walk them for a busy month.
      const first = await hospitalAppointmentApi.list({
        page: 1,
        limit: PAGE_LIMIT,
        from,
        to,
        sortBy: 'scheduled_at',
        sortOrder: 'asc',
      });
      const rows = [...(first.data ?? [])];
      const pages = Math.min(first.totalPages ?? 1, MAX_PAGES);
      for (let page = 2; page <= pages; page += 1) {
        const next = await hospitalAppointmentApi.list({
          page,
          limit: PAGE_LIMIT,
          from,
          to,
          sortBy: 'scheduled_at',
          sortOrder: 'asc',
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
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const byDay = useMemo(() => {
    const map = new Map<string, HmsAppointment[]>();
    appointments.forEach((item) => {
      const key = dayKey(item.scheduled_at);
      const bucket = map.get(key);
      if (bucket) bucket.push(item);
      else map.set(key, [item]);
    });
    map.forEach((bucket) => bucket.sort(byScheduledTime));
    return map;
  }, [appointments]);

  const selectedKey = dayKey(selectedDate);
  const selectedAppointments = byDay.get(selectedKey) ?? [];
  const monthTotal = appointments.length;

  const goToToday = () => {
    const now = new Date();
    setCursor(startOfMonth(now));
    setSelectedDate(now);
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <PageHeader
        title="Appointment Calendar"
        subtitle={`${format(cursor, 'MMMM yyyy')} · ${monthTotal} appointment${
          monthTotal === 1 ? '' : 's'
        } in view`}
        icon="fa-solid fa-calendar-days"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Appointments', href: '/hospital/appointments' },
          { label: 'Calendar' },
        ]}
        actions={
          <>
            <button type="button" onClick={goToToday} className={SECONDARY_BUTTON_CLASS}>
              <i className="fa-solid fa-calendar-day text-[11px]" aria-hidden />
              <span>Today</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/hospital/appointments?mode=entry')}
              className={PRIMARY_BUTTON_CLASS}
            >
              <i className="fa-solid fa-calendar-plus text-[11px]" aria-hidden />
              <span>Book Appointment</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
          <header className="flex items-center justify-between gap-2 border-b border-neutral-100 px-3 py-3 sm:px-4">
            <button
              type="button"
              onClick={() => setCursor((prev) => subMonths(prev, 1))}
              aria-label="Previous month"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 bg-white transition-colors hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              <i className="fa-solid fa-chevron-left text-[11px] text-neutral-700" aria-hidden />
            </button>

            <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900">
              {format(cursor, 'MMMM yyyy')}
              {loading && (
                <i className="fa-solid fa-circle-notch fa-spin text-[11px] text-primary" aria-hidden />
              )}
            </h2>

            <button
              type="button"
              onClick={() => setCursor((prev) => addMonths(prev, 1))}
              aria-label="Next month"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 bg-white transition-colors hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              <i className="fa-solid fa-chevron-right text-[11px] text-neutral-700" aria-hidden />
            </button>
          </header>

          {error ? (
            <EmptyState
              icon="fa-triangle-exclamation"
              title="Could not load this month"
              description={error}
              actionLabel="Try again"
              onAction={() => void load()}
            />
          ) : (
            <div className="p-2 sm:p-3">
              <div className="grid grid-cols-7 gap-1 pb-1">
                {WEEKDAYS.map((weekday) => (
                  <div
                    key={weekday}
                    className="py-1 text-center text-[10px] font-bold uppercase tracking-wide text-neutral-500"
                  >
                    <span className="hidden sm:inline">{weekday}</span>
                    <span className="sm:hidden">{weekday.charAt(0)}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {days.map((day) => {
                  const key = dayKey(day);
                  const items = byDay.get(key) ?? [];
                  const inMonth = isSameMonth(day, cursor);
                  const selected = isSameDay(day, selectedDate);
                  const today = isToday(day);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      aria-label={`${format(day, 'dd MMMM yyyy')}, ${items.length} appointments`}
                      aria-pressed={selected}
                      className={`flex min-h-[64px] cursor-pointer flex-col rounded-lg border p-1 text-left transition-colors sm:min-h-[92px] sm:p-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                        selected
                          ? 'border-primary bg-primary-50'
                          : 'border-neutral-200 bg-white hover:border-primary/40 hover:bg-primary-50/40'
                      } ${inMonth ? '' : 'opacity-50'}`}
                    >
                      <span className="flex items-center justify-between gap-1">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                            today ? 'bg-primary text-white' : 'text-neutral-700'
                          }`}
                        >
                          {format(day, 'd')}
                        </span>
                        {items.length > 0 && (
                          <span className="rounded-full bg-neutral-100 px-1.5 text-[10px] font-bold leading-4 text-neutral-700">
                            {items.length}
                          </span>
                        )}
                      </span>

                      <span className="mt-1 hidden min-w-0 flex-1 flex-col gap-0.5 sm:flex">
                        {items.slice(0, PREVIEW_PER_DAY).map((item) => (
                          <span
                            key={item.id}
                            className="truncate rounded bg-primary-50 px-1 py-0.5 text-[10px] font-medium text-primary"
                          >
                            {formatTime(item.scheduled_at)} {item.patient_name || DASH}
                          </span>
                        ))}
                        {items.length > PREVIEW_PER_DAY && (
                          <span className="px-1 text-[10px] font-semibold text-neutral-500">
                            +{items.length - PREVIEW_PER_DAY} more
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
          <header className="border-b border-neutral-100 px-4 py-3">
            <h2 className="text-sm font-bold text-neutral-900">
              {format(selectedDate, 'EEEE, dd MMM yyyy')}
            </h2>
            <p className="text-[11px] text-neutral-500">
              {selectedAppointments.length} appointment
              {selectedAppointments.length === 1 ? '' : 's'}
            </p>
          </header>

          {selectedAppointments.length === 0 ? (
            <EmptyState
              compact
              icon="fa-calendar-xmark"
              title="Nothing booked"
              description="Pick another day, or book an appointment for this one."
              actionLabel="Book Appointment"
              onAction={() => navigate('/hospital/appointments?mode=entry')}
            />
          ) : (
            <ul className="max-h-[560px] divide-y divide-neutral-100 overflow-y-auto">
              {selectedAppointments.map((item) => (
                <li key={item.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-neutral-900">
                        {formatTime(item.scheduled_at)}
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate(`/hospital/patients/${item.patient_id}`)}
                        className="block max-w-full cursor-pointer truncate text-left text-xs font-semibold text-neutral-800 hover:text-primary"
                      >
                        {item.patient_name || DASH}
                      </button>
                      <p className="truncate text-[11px] text-neutral-500">
                        {item.doctor_name ? `${item.doctor_name} · ` : ''}
                        {appointmentTypeLabel(item.appointment_type)}
                      </p>
                    </div>
                    <StatusBadge {...appointmentStatusView(item.status)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
