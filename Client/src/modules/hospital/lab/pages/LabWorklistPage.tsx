/**
 * Every open order, most urgent first, split by what has to be done next. It
 * refreshes itself, because the bench leaves it open all day.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { usePermissions } from '@core/auth/permissions-context';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import { Button } from '@shared/components/ui/Button';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import EmptyState from '@shared/components/ui/EmptyState';
import PageHeader from '@shared/components/ui/PageHeader';
import { ScrollableTabs } from '@shared/components/ui/ScrollableTabs';
import type { HmsLabOrder } from '@hospital/types';
import { LabBillChip, LabStatusChip, PriorityBadge } from '@hospital/lab/components/LabChips';
import ReasonDialog from '@hospital/lab/components/ReasonDialog';
import { WORKLIST_KEY, useKeepLabOrder } from '@hospital/lab/useLabOrder';
import {
  errorMessage,
  formatDateTime,
  isReadyToApprove,
  nextStep,
  priorityMeta,
  testNames,
  waitingFor,
  waitingMinutes,
} from '@hospital/lab/components/labFormat';

const REFRESH_MS = 60_000;
/** Anything waiting longer than this is called out in the waiting column. */
const OVERDUE_MINUTES = 120;

type Stage = 'all' | 'sample' | 'results' | 'approve';
const stageOf = (order: HmsLabOrder): Stage =>
  order.status === 'ordered' ? 'sample' : isReadyToApprove(order) ? 'approve' : 'results';

export default function LabWorklistPage() {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission('manage_hospital_lab');
  const keep = useKeepLabOrder();
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: WORKLIST_KEY,
    queryFn: hospitalLabApi.worklist,
    staleTime: 0,
    refetchInterval: REFRESH_MS,
  });
  const orders = useMemo(() => data ?? [], [data]);

  const [stage, setStage] = useState<Stage>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<HmsLabOrder | null>(null);

  const open = (order: HmsLabOrder) => navigate(`/hospital/lab/orders/${order.id}`);

  const takeStep = async (order: HmsLabOrder) => {
    if (order.status !== 'ordered') {
      open(order);
      return;
    }
    setBusyId(order.id);
    try {
      keep(await hospitalLabApi.collectSample(order.id));
      toast.success(`Sample of ${order.patient_name ?? order.order_no} collected`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const count = (wanted: Stage) => orders.filter((order) => stageOf(order) === wanted).length;
  const tabs: Array<{ key: Stage; label: string }> = [
    { key: 'all', label: `All (${orders.length})` },
    { key: 'sample', label: `Collect sample (${count('sample')})` },
    { key: 'results', label: `Enter results (${count('results')})` },
    { key: 'approve', label: `To approve (${count('approve')})` },
  ];
  const shown = stage === 'all' ? orders : orders.filter((order) => stageOf(order) === stage);

  const columns: DataTableColumn<HmsLabOrder>[] = [
    {
      key: 'patient_name',
      header: 'Patient',
      icon: 'fa-user',
      cell: (order) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-neutral-900">{order.patient_name || '--'}</p>
          <p className="truncate text-[11px] text-neutral-500">
            {[order.patient_age, order.patient_gender, order.patient_uhid].filter(Boolean).join(' · ')}
          </p>
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Tests',
      icon: 'fa-vials',
      phone: true,
      cell: (order) => (
        <span className="line-clamp-2 min-w-[140px] text-neutral-800" title={testNames(order)}>{testNames(order)}</span>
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
      key: 'ordered_at',
      header: 'Waiting',
      icon: 'fa-hourglass-half',
      widthClassName: 'w-[110px]',
      phone: true,
      cell: (order) => (
        <span
          className={`whitespace-nowrap text-[12px] font-semibold ${
            waitingMinutes(order.ordered_at) >= OVERDUE_MINUTES ? 'text-rose-600' : 'text-neutral-700'
          }`}
        >
          {waitingFor(order.ordered_at)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-circle-half-stroke',
      widthClassName: 'w-[150px]',
      cell: (order) => <LabStatusChip order={order} />,
    },
    {
      key: 'bill',
      header: 'Bill',
      icon: 'fa-indian-rupee-sign',
      widthClassName: 'w-[100px]',
      phone: true,
      cell: (order) => <LabBillChip order={order} />,
    },
    {
      key: 'order_no',
      header: 'Order No',
      icon: 'fa-hashtag',
      cell: (order) => (
        <div>
          <p className="font-mono text-[12px] font-bold text-primary">{order.order_no}</p>
          <p className="whitespace-nowrap text-[11px] text-neutral-500">{formatDateTime(order.ordered_at)}</p>
        </div>
      ),
    },
  ];

  const renderRowActions = (order: HmsLabOrder) => {
    const step = nextStep(order);
    return (
      <div className="flex items-center gap-1.5" onClick={(event) => event.stopPropagation()}>
        {(order.status !== 'ordered' || canManage) && (
          <Button
            size="xs"
            icon={`fa-solid ${step.icon}`}
            loading={busyId === order.id}
            disabled={busyId !== null}
            onClick={() => void takeStep(order)}
          >
            {step.label}
          </Button>
        )}
        {canManage && !order.report_version && (
          <Button
            variant="secondary"
            size="xs"
            iconOnly
            icon="fa-solid fa-ban"
            aria-label={`Cancel order ${order.order_no}`}
            onClick={() => setCancelling(order)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader
        title="Lab Worklist"
        subtitle="Open orders, most urgent first"
        icon="fa-solid fa-flask-vial"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              icon={`fa-solid fa-rotate ${isFetching ? 'fa-spin' : ''}`}
              aria-label="Refresh"
              disabled={isFetching}
              onClick={() => void refetch()}
            />
            {canManage && (
              <Button size="sm" icon="fa-solid fa-plus" to="/hospital/lab/orders?mode=entry">
                New order
              </Button>
            )}
          </>
        }
      />

      <ScrollableTabs tabs={tabs} activeTab={stage} onChange={setStage} sticky={false} />

      <DataTable<HmsLabOrder>
        title="Open lab orders"
        data={shown}
        columns={columns}
        loading={isLoading}
        onRowClick={open}
        rowActions={renderRowActions}
        rowActionsHeader="Next step"
        rowClassName={(order) => priorityMeta(order.priority).rowClass}
        searchPlaceholder="Search order no, patient or doctor..."
        searchKeys={['order_no', 'patient_name', 'patient_uhid', 'doctor_name']}
        defaultItemsPerPage={25}
        itemsPerPageOptions={[10, 25, 50, 100]}
        stickyHeader
        striped
        emptyState={
          <EmptyState
            icon="fa-flask-vial"
            title={error ? 'The worklist could not be loaded' : 'Nothing waiting here'}
            description={error ? errorMessage(error) : 'New orders appear here by themselves.'}
          />
        }
      />

      {cancelling && (
        <ReasonDialog
          danger
          title={`Cancel ${cancelling.order_no}?`}
          message={`The order of ${cancelling.patient_name ?? 'this patient'} and its bill will be cancelled. Both stay on record.`}
          confirmLabel="Cancel order"
          placeholder="e.g. Patient left"
          onConfirm={async (reason) => {
            keep(await hospitalLabApi.cancelOrder(cancelling.id, reason));
            toast.success(`${cancelling.order_no} cancelled`);
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </div>
  );
}
