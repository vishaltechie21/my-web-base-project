/**
 * Hospital module landing page: the day's KPIs plus the live OPD queue.
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { hospitalAppointmentApi, hospitalDashboardApi } from '@shared/api/hospitalApi';
import type { HmsAppointment, HmsDashboardStats } from '@hospital/types';
import StatCard, { type StatTone } from '@hospital/dashboard/components/StatCard';
import {
  DASH,
  errorMessage,
  formatCount,
  formatMoney,
  formatTime,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';
import {
  appointmentStatusView,
  appointmentTypeLabel,
} from '@hospital/appointments/components/appointmentStatus';
import { Button } from '@shared/components/ui/Button';

const QUEUE_SIZE = 10;

interface QuickLink {
  label: string;
  description: string;
  icon: string;
  path: string;
  tone: string;
}

const QUICK_LINKS: QuickLink[] = [
  {
    label: 'Register Patient',
    description: 'New UHID',
    icon: 'fa-user-plus',
    path: '/hospital/patients/new',
    tone: 'bg-primary-50 text-primary',
  },
  {
    label: "Today's Queue",
    description: 'Check in & consult',
    icon: 'fa-list-check',
    path: '/hospital/appointments/today',
    tone: 'bg-amber-50 text-amber-700',
  },
  {
    label: 'Appointments',
    description: 'Book & reschedule',
    icon: 'fa-calendar-check',
    path: '/hospital/appointments',
    tone: 'bg-sky-50 text-sky-700',
  },
  {
    label: 'Calendar',
    description: 'Month at a glance',
    icon: 'fa-calendar-days',
    path: '/hospital/appointments/calendar',
    tone: 'bg-purple-50 text-purple-700',
  },
];

interface StatDefinition {
  label: string;
  value: string;
  icon: string;
  tone: StatTone;
  hint?: string;
  path?: string;
}

function buildStatCards(stats: HmsDashboardStats): StatDefinition[] {
  return [
    {
      label: 'Total Patients',
      value: formatCount(stats.patients_total),
      icon: 'fa-hospital-user',
      tone: 'primary',
      path: '/hospital/patients',
    },
    {
      label: 'New Today',
      value: formatCount(stats.patients_new_today),
      icon: 'fa-user-plus',
      tone: 'emerald',
      hint: 'Registered today',
      path: '/hospital/patients',
    },
    {
      label: 'Appointments Today',
      value: formatCount(stats.appointments_today),
      icon: 'fa-calendar-day',
      tone: 'blue',
      path: '/hospital/appointments/today',
    },
    {
      label: 'Pending',
      value: formatCount(stats.appointments_pending),
      icon: 'fa-hourglass-half',
      tone: 'amber',
      hint: 'Awaiting consultation',
      path: '/hospital/appointments',
    },
    {
      label: 'Completed Today',
      value: formatCount(stats.appointments_completed_today),
      icon: 'fa-circle-check',
      tone: 'emerald',
      path: '/hospital/appointments/today',
    },
    {
      label: 'Revenue Today',
      value: formatMoney(stats.revenue_today),
      icon: 'fa-indian-rupee-sign',
      tone: 'primary',
      path: '/hospital/billing/summary',
    },
    {
      label: 'Revenue This Month',
      value: formatMoney(stats.revenue_month),
      icon: 'fa-chart-line',
      tone: 'purple',
      path: '/hospital/billing/summary',
    },
    {
      label: 'Outstanding',
      value: formatMoney(stats.outstanding_amount),
      icon: 'fa-file-invoice-dollar',
      tone: 'rose',
      hint: 'Unpaid invoices',
      path: '/hospital/billing/outstanding',
    },
    {
      label: 'Pending Lab Orders',
      value: formatCount(stats.lab_orders_pending),
      icon: 'fa-flask',
      tone: 'blue',
      path: '/hospital/lab/worklist',
    },
    {
      label: 'Low Stock Items',
      value: formatCount(stats.low_stock_items),
      icon: 'fa-triangle-exclamation',
      tone: 'amber',
      path: '/hospital/pharmacy/low-stock',
    },
    {
      label: 'Expiring Soon',
      value: formatCount(stats.expiring_soon_items),
      icon: 'fa-calendar-xmark',
      tone: 'rose',
      hint: 'Batches near expiry',
      path: '/hospital/pharmacy/expiring',
    },
  ];
}

export default function HospitalDashboard() {
  const navigate = useNavigate();

  const [stats, setStats] = useState<HmsDashboardStats | null>(null);
  const [queue, setQueue] = useState<HmsAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsResult, queueResult] = await Promise.all([
        hospitalDashboardApi.stats(),
        hospitalAppointmentApi.today({ page: 1, limit: QUEUE_SIZE, includeClosed: true }),
      ]);
      setStats(statsResult);
      setQueue(queueResult.data ?? []);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      setStats(null);
      setQueue([]);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: DataTableColumn<HmsAppointment>[] = [
    {
      key: 'scheduled_at',
      header: 'Time',
      icon: 'fa-clock',
      cell: (item) => (
        <span className="font-semibold text-neutral-900">{formatTime(item.scheduled_at)}</span>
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
            {item.patient_uhid || item.appointment_no}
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
  ];

  if (loading) {
    return (
      <div className="pt-2 sm:p-6">
        <Loader label="Loading hospital dashboard..." embedded />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 pt-2 sm:p-6">
      <PageHeader
        title="Hospital Dashboard"
        subtitle="Patients, OPD queue, revenue and stock at a glance."
        icon="fa-solid fa-hospital"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              icon="fa-solid fa-rotate-right"
              aria-label="Refresh"
              onClick={() => void load()}
            />
            <button
              type="button"
              onClick={() => navigate('/hospital/patients/new')}
              className={PRIMARY_BUTTON_CLASS}
            >
              <i className="fa-solid fa-user-plus text-[11px]" aria-hidden />
              <span>Register Patient</span>
            </button>
          </>
        }
      />

      {error && !stats ? (
        <div className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
          <EmptyState
            icon="fa-triangle-exclamation"
            title="Could not load the dashboard"
            description={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        </div>
      ) : (
        <>
          {stats && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-3">
              {buildStatCards(stats).map((card) => {
                const path = card.path;
                return (
                  <StatCard
                    key={card.label}
                    label={card.label}
                    value={card.value}
                    icon={card.icon}
                    tone={card.tone}
                    hint={card.hint}
                    onClick={path ? () => navigate(path) : undefined}
                  />
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {QUICK_LINKS.map((link) => (
              <button
                key={link.path}
                type="button"
                onClick={() => navigate(link.path)}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-neutral-200/80 bg-white p-3.5 text-left shadow-2xs transition-all hover:border-primary/50 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${link.tone}`}
                  aria-hidden
                >
                  <i className={`fa-solid ${link.icon} text-sm`} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold text-neutral-900">
                    {link.label}
                  </span>
                  <span className="block truncate text-[10px] text-neutral-400">
                    {link.description}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <DataTable<HmsAppointment>
            title="Today's Queue"
            subtitle={`Next ${QUEUE_SIZE} appointments scheduled for today`}
            data={queue}
            columns={columns}
            showSearch={false}
            showItemsPerPageSelector={false}
            defaultItemsPerPage={QUEUE_SIZE}
            onRowClick={(item) => navigate(`/hospital/patients/${item.patient_id}`)}
            headerActions={
              <button
                type="button"
                onClick={() => navigate('/hospital/appointments/today')}
                className={SECONDARY_BUTTON_CLASS}
              >
                <i className="fa-solid fa-list-check text-[11px]" aria-hidden />
                <span>Open queue</span>
              </button>
            }
            emptyState={
              <EmptyState
                icon="fa-calendar-check"
                title="No appointments today"
                description="Book an appointment and it will show up in the queue straight away."
                actionLabel="Book Appointment"
                onAction={() => navigate('/hospital/appointments')}
              />
            }
          />
        </>
      )}
    </div>
  );
}
