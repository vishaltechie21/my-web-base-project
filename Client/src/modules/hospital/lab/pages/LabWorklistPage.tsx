/**
 * Lab bench worklist: every order that still needs something done to it,
 * loudest priority first. Auto-refreshes so the bench screen stays live.
 */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabOrder } from '@hospital/types';
import { LabStatusChip, PriorityBadge } from '@hospital/lab/components/LabChips';
import {
  LAB_NEXT_STEP,
  errorMessage,
  formatCount,
  formatDateTime,
  formatMoney,
  isOpenLabStatus,
  priorityMeta,
  waitingFor,
  waitingMinutes,
} from '@hospital/lab/components/labFormat';

/** The bench screen is left open all day, so it polls. */
const REFRESH_MS = 60_000;
/** Anything waiting longer than this is called out in the waiting column. */
const OVERDUE_MINUTES = 120;

export default function LabWorklistPage() {
  const navigate = useNavigate();

  const [orders, setOrders] = useState<HmsLabOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<HmsLabOrder | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await hospitalLabApi.worklist({ limit: 200 });
      if (!mounted.current) return;
      setOrders(result?.data ?? []);
      setLastUpdated(new Date());
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll the worklist, and clear the timer when the bench screen unmounts.
  useEffect(() => {
    const timer = setInterval(() => void load(true), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const sorted = useMemo(() => {
    return [...orders]
      .filter((order) => isOpenLabStatus(order.status))
      .sort((a, b) => {
        const byPriority = priorityMeta(a.priority).rank - priorityMeta(b.priority).rank;
        if (byPriority !== 0) return byPriority;
        // Same priority: whoever has waited longest goes first.
        return waitingMinutes(b.ordered_at) - waitingMinutes(a.ordered_at);
      });
  }, [orders]);

  const stats = useMemo(() => {
    const statCount = sorted.filter((order) => order.priority === 'stat').length;
    const urgentCount = sorted.filter((order) => order.priority === 'urgent').length;
    const awaitingSample = sorted.filter((order) => order.status === 'ordered').length;
    const longestWait = sorted.reduce(
      (max, order) => Math.max(max, waitingMinutes(order.ordered_at)),
      0,
    );
    const longest = sorted.find((order) => waitingMinutes(order.ordered_at) === longestWait);
    return { statCount, urgentCount, awaitingSample, longest };
  }, [sorted]);

  const advance = async (order: HmsLabOrder) => {
    const step = LAB_NEXT_STEP[order.status];
    if (!step) return;
    setBusyId(order.id);
    try {
      const updated = await hospitalLabApi.setOrderStatus(order.id, step.status);
      const nextStatus = updated?.status ?? step.status;
      setOrders((current) =>
        isOpenLabStatus(nextStatus)
          ? current.map((row) =>
              row.id === order.id ? { ...row, ...(updated ?? {}), status: nextStatus } : row,
            )
          : current.filter((row) => row.id !== order.id),
      );
      toast.success(`${order.order_no} moved to ${step.label.toLowerCase()}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await hospitalLabApi.setOrderStatus(cancelTarget.id, 'cancelled');
      setOrders((current) => current.filter((row) => row.id !== cancelTarget.id));
      toast.success(`${cancelTarget.order_no} cancelled`);
      setCancelTarget(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const columns: DataTableColumn<HmsLabOrder>[] = [
    {
      key: 'priority',
      header: 'Priority',
      icon: 'fa-bolt',
      widthClassName: 'w-[110px]',
      cell: (order) => <PriorityBadge priority={order.priority} size="lg" />,
    },
    {
      key: 'order_no',
      header: 'Order No',
      icon: 'fa-hashtag',
      cell: (order) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-[12px] font-bold text-primary">{order.order_no}</p>
          <p className="truncate text-[11px] text-neutral-500">
            {formatDateTime(order.ordered_at)}
          </p>
        </div>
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
      header: 'Ordered By',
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
      key: 'ordered_at',
      header: 'Waiting',
      icon: 'fa-hourglass-half',
      widthClassName: 'w-[110px]',
      cell: (order) => {
        const minutes = waitingMinutes(order.ordered_at);
        const overdue = minutes >= OVERDUE_MINUTES;
        return (
          <span
            className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${
              overdue ? 'text-rose-600' : 'text-neutral-700'
            }`}
          >
            {overdue && <i className="fa-solid fa-clock-rotate-left text-[10px]" aria-hidden />}
            {waitingFor(order.ordered_at)}
          </span>
        );
      },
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
      widthClassName: 'w-[110px]',
      cell: (order) => (
        <span className="font-semibold text-neutral-800">{formatMoney(order.total_amount)}</span>
      ),
    },
  ];

  const renderRowActions = (order: HmsLabOrder) => {
    const step = LAB_NEXT_STEP[order.status];
    const busy = busyId === order.id;

    return (
      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {step && (
          <button
            type="button"
            onClick={() => void advance(order)}
            disabled={busy}
            title={step.label}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            <i
              className={`fa-solid ${busy ? 'fa-circle-notch fa-spin' : step.icon} text-[10px]`}
              aria-hidden
            />
            <span className="hidden sm:inline">{step.label}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate(`/hospital/lab/orders/${order.id}`)}
          title="Open order"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-primary"
        >
          <i className="fa-solid fa-arrow-up-right-from-square text-[11px]" aria-hidden />
          <span className="sr-only">Open order {order.order_no}</span>
        </button>
        <button
          type="button"
          onClick={() => setCancelTarget(order)}
          disabled={busy}
          title="Cancel order"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
        >
          <i className="fa-solid fa-ban text-[11px]" aria-hidden />
          <span className="sr-only">Cancel order {order.order_no}</span>
        </button>
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Lab Worklist"
        subtitle="Open orders on the bench, highest priority first"
        icon="fa-solid fa-flask-vial"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Laboratory' },
          { label: 'Worklist' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] font-medium text-neutral-500 sm:inline">
              {lastUpdated
                ? `Updated ${lastUpdated.toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : 'Auto-refreshes every 60s'}
            </span>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-60"
            >
              <i
                className={`fa-solid fa-rotate text-[11px] ${refreshing ? 'fa-spin' : ''}`}
                aria-hidden
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate('/hospital/lab/orders')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-primary-dark"
            >
              <i className="fa-solid fa-list-check text-[11px]" aria-hidden />
              All Orders
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="On the bench"
          value={formatCount(sorted.length)}
          icon="fa-vials"
          hint="Open lab orders"
        />
        <StatTile
          label="STAT"
          value={formatCount(stats.statCount)}
          icon="fa-bolt"
          accentClass="bg-rose-50 text-rose-600"
          hint="Run these first"
        />
        <StatTile
          label="Urgent"
          value={formatCount(stats.urgentCount)}
          icon="fa-triangle-exclamation"
          accentClass="bg-amber-50 text-amber-600"
          hint="Ahead of routine"
        />
        <StatTile
          label="Longest wait"
          value={stats.longest ? waitingFor(stats.longest.ordered_at) : '--'}
          icon="fa-hourglass-half"
          accentClass="bg-sky-50 text-sky-600"
          hint={
            stats.longest
              ? `${stats.longest.order_no} - ${stats.awaitingSample} awaiting sample`
              : 'Nothing waiting'
          }
        />
      </div>

      <DataTable<HmsLabOrder>
        title="Pending Lab Orders"
        data={sorted}
        columns={columns}
        loading={loading}
        onRowClick={(order) => navigate(`/hospital/lab/orders/${order.id}`)}
        rowActions={renderRowActions}
        rowActionsHeader="Bench Actions"
        rowActionsClassName="text-right"
        rowClassName={(order) => priorityMeta(order.priority).rowClass}
        showSearch
        searchPlaceholder="Search order no, patient or doctor..."
        searchKeys={['order_no', 'patient_name', 'doctor_name', 'status', 'priority']}
        defaultItemsPerPage={25}
        itemsPerPageOptions={[10, 25, 50, 100]}
        stickyHeader
        striped
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-flask-vial"
            title="The worklist is clear"
            description="No ordered, collected or in-progress lab orders right now. New orders appear here automatically."
            actionLabel="Create a lab order"
            onAction={() => navigate('/hospital/lab/orders')}
          />
        }
      />

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        title="Cancel lab order?"
        message={
          <span>
            Order <strong>{cancelTarget?.order_no}</strong> for{' '}
            <strong>{cancelTarget?.patient_name || 'this patient'}</strong> will be marked
            cancelled and removed from the worklist.
          </span>
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep it"
        variant="danger"
        loading={cancelling}
        onConfirm={() => void confirmCancel()}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
