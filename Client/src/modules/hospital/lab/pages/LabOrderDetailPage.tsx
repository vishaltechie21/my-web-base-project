/**
 * One lab order from start to end: sample, results, approval and the report.
 * An approved report is locked; the pathologist can reopen it with a reason.
 */
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { usePermissions } from '@core/auth/permissions-context';
import Loader from '@shared/components/Loader';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import { Alert } from '@shared/components/ui/Alert';
import { Button } from '@shared/components/ui/Button';
import EmptyState from '@shared/components/ui/EmptyState';
import { Input, Select } from '@shared/components/ui/Input';
import PageHeader from '@shared/components/ui/PageHeader';
import { usePrintFormat } from '@shared/print';
import PaymentModal from '@hospital/billing/components/PaymentModal';
import ApproveDialog from '@hospital/lab/components/ApproveDialog';
import { LabBillChip, LabStatusChip, PriorityBadge } from '@hospital/lab/components/LabChips';
import LabReport from '@hospital/lab/components/LabReport';
import ReasonDialog from '@hospital/lab/components/ReasonDialog';
import ResultEntry from '@hospital/lab/components/ResultEntry';
import {
  errorMessage,
  formatDateTime,
  formatMoney,
  isBeingRevised,
  isReadyToApprove,
} from '@hospital/lab/components/labFormat';
import { useKeepLabOrder, useLabOrder } from '@hospital/lab/useLabOrder';
import type { HmsLabOrder } from '@hospital/types';

type OpenDialog = 'approve' | 'cancel' | 'reopen' | 'pay' | null;

export default function LabOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: order, error, isLoading, refetch } = useLabOrder(id);

  if (isLoading) return <Loader embedded label="Loading lab order..." />;
  if (!order) {
    return (
      <EmptyState
        icon="fa-circle-question"
        title="Lab order not found"
        description={error ? errorMessage(error) : 'The link may be out of date.'}
        actionLabel="Back to lab orders"
        onAction={() => navigate('/hospital/lab/orders')}
      />
    );
  }
  return <OrderView key={order.id} order={order} onRefresh={refetch} />;
}

function OrderView({ order, onRefresh }: { order: HmsLabOrder; onRefresh: () => Promise<unknown> }) {
  const navigate = useNavigate();
  const location = useLocation();
  const format = usePrintFormat('hospital_lab_report');
  const keep = useKeepLabOrder();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission('manage_hospital_lab');
  const canEnter = hasPermission('enter_hospital_lab_results');
  const canApprove = hasPermission('approve_hospital_lab_reports');
  const isOpen = order.status !== 'completed' && order.status !== 'cancelled';
  const due = Number(order.bill?.amount_due ?? 0);
  const canCollect = due > 0 && hasPermission('collect_hospital_payment');

  const [dialog, setDialog] = useState<OpenDialog>(
    canCollect && (location.state as { collect?: boolean } | null)?.collect ? 'pay' : null,
  );
  const [collecting, setCollecting] = useState(false);
  const versions = order.versions ?? [];
  /** The newest approved version, unless an older one was picked. */
  const [versionNo, setVersionNo] = useState<number | null>(null);
  const version = versions.find((entry) => entry.version_no === versionNo) ?? versions[0];
  const [showReport, setShowReport] = useState(false);
  const reportShown = version && (!isOpen || showReport);

  const closeDialog = () => {
    setDialog(null);
    // So that Back and Forward do not ask for the money again.
    if (location.state) navigate(location.pathname, { replace: true });
  };

  const collectSample = async (at?: string) => {
    setCollecting(true);
    try {
      keep(await hospitalLabApi.collectSample(order.id, at));
      toast.success(at ? 'Sample time changed' : 'Sample collected');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCollecting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3 pb-6 pt-2">
      <PageHeader
        title={order.patient_name || 'Patient'}
        subtitle={[order.patient_age, order.patient_gender, order.patient_uhid, order.order_no].filter(Boolean).join(' · ')}
        icon="fa-solid fa-file-waveform"
        onBack={() => navigate('/hospital/lab/orders')}
        actions={
          <>
            {isOpen && canManage && !order.report_version && (
              <Button variant="secondary" size="sm" icon="fa-solid fa-ban" onClick={() => setDialog('cancel')}>Cancel order</Button>
            )}
            {order.status === 'completed' && canApprove && (
              <Button variant="secondary" size="sm" icon="fa-solid fa-lock-open" onClick={() => setDialog('reopen')}>Correct report</Button>
            )}
            {canCollect && order.status !== 'cancelled' && (
              <Button variant="secondary" size="sm" icon="fa-solid fa-indian-rupee-sign" onClick={() => setDialog('pay')}>
                Collect {formatMoney(due)}
              </Button>
            )}
            {order.status === 'ordered' && canManage && (
              <Button size="sm" icon="fa-solid fa-vial" loading={collecting} onClick={() => void collectSample()}>Collect sample</Button>
            )}
            {reportShown && (
              <Button size="sm" icon="fa-solid fa-print" onClick={() => window.print()}>Print report</Button>
            )}
          </>
        }
      />

      <OrderFacts order={order} canEditSample={isOpen && canManage && order.status !== 'ordered'} busy={collecting} onSampleTime={collectSample} />

      {order.status === 'cancelled' && (
        <Alert tone="error">This order was cancelled. Reason: {order.cancelled_reason ?? 'not written'}</Alert>
      )}
      {isBeingRevised(order) && (
        <Alert
          tone="warning"
          action={
            <Button variant="secondary" size="xs" onClick={() => setShowReport((shown) => !shown)}>
              {showReport ? 'Back to results' : 'See approved report'}
            </Button>
          }
        >
          The approved report is being corrected. Reason: {order.revision_reason}. It is replaced when the pathologist approves again.
        </Alert>
      )}

      {isOpen && !showReport && (
        <>
          {isReadyToApprove(order) && !canApprove && (
            <Alert tone="info">Every result is in. The pathologist has to approve the report before it can be printed.</Alert>
          )}
          <ResultEntry
            order={order}
            canEnter={canEnter}
            onSaved={keep}
            onReview={canApprove ? () => setDialog('approve') : undefined}
          />
        </>
      )}

      {versions.length > 1 && reportShown && (
        <Select
          aria-label="Version of the report"
          value={String(version.version_no)}
          onChange={(event) => setVersionNo(Number(event.target.value))}
          options={versions.map((entry, index) => ({
            value: String(entry.version_no),
            label: `Version ${entry.version_no}${index === 0 ? ' (latest)' : ''}, approved ${formatDateTime(entry.approved_at)}`,
          }))}
          className="sm:w-96"
        />
      )}
      {reportShown && <LabReport order={order} version={version} format={format} />}

      {dialog === 'approve' && (
        <ApproveDialog
          order={order}
          onApproved={(approved) => {
            setVersionNo(null);
            setShowReport(false);
            keep(approved);
          }}
          onClose={closeDialog}
        />
      )}
      {dialog === 'cancel' && (
        <ReasonDialog
          danger
          title={`Cancel ${order.order_no}?`}
          message="The order and its bill will be cancelled. Both stay on record."
          confirmLabel="Cancel order"
          placeholder="e.g. Patient left"
          onConfirm={async (reason) => {
            keep(await hospitalLabApi.cancelOrder(order.id, reason));
            toast.success('Order cancelled');
          }}
          onClose={closeDialog}
        />
      )}
      {dialog === 'reopen' && (
        <ReasonDialog
          title="Correct this report?"
          message="The results open again for changes. The approved report is kept, and the new one is marked as revised with this reason printed on it."
          confirmLabel="Open for correction"
          placeholder="e.g. Haemoglobin repeated on a fresh sample"
          onConfirm={async (reason) => keep(await hospitalLabApi.reopen(order.id, reason))}
          onClose={closeDialog}
        />
      )}
      {order.bill && (
        <PaymentModal
          open={dialog === 'pay'}
          mode="payment"
          invoice={order.bill}
          onClose={closeDialog}
          onSaved={async () => {
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}

/** What `<input type="datetime-local">` takes, in the time of this computer. */
function localInputValue(value: string): string {
  const time = new Date(value);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

interface OrderFactsProps {
  order: HmsLabOrder;
  canEditSample: boolean;
  busy: boolean;
  onSampleTime: (at: string) => Promise<void>;
}

/** The order in one compact strip. The sample time can be corrected here. */
function OrderFacts({ order, canEditSample, busy, onSampleTime }: OrderFactsProps) {
  const [sampleTime, setSampleTime] = useState<string | null>(null);

  const saveSampleTime = async () => {
    if (sampleTime) await onSampleTime(new Date(sampleTime).toISOString());
    setSampleTime(null);
  };

  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-xs [&_dd]:mt-0.5 [&_dd]:font-semibold [&_dd]:text-neutral-900 [&_dt]:text-[11px] [&_dt]:text-neutral-500">
      <div>
        <dt>Status</dt>
        <dd className="flex gap-1.5">
          <LabStatusChip order={order} />
          {order.priority !== 'routine' && <PriorityBadge priority={order.priority} />}
        </dd>
      </div>
      <div>
        <dt>Bill</dt>
        <dd className="flex flex-wrap items-center gap-1.5">
          <LabBillChip order={order} />
          {order.bill && (
            <span>
              {formatMoney(order.bill.grand_total)}, {order.bill.invoice_no}
            </span>
          )}
        </dd>
      </div>
      <div><dt>Doctor</dt><dd>{order.doctor_name || '--'}</dd></div>
      <div><dt>Mobile</dt><dd>{order.patient_mobile || '--'}</dd></div>
      <div><dt>Ordered</dt><dd>{formatDateTime(order.ordered_at)}</dd></div>
      <div>
        <dt>Sample collected</dt>
        <dd>
          {sampleTime === null ? (
            <>
              {formatDateTime(order.sample_collected_at)}
              {canEditSample && order.sample_collected_at && (
                <button
                  type="button"
                  onClick={() => setSampleTime(localInputValue(order.sample_collected_at!))}
                  className="ml-2 font-semibold text-primary hover:underline"
                >
                  Change
                </button>
              )}
            </>
          ) : (
            <span className="flex items-center gap-1.5">
              <Input
                type="datetime-local"
                aria-label="Sample collected at"
                value={sampleTime}
                max={localInputValue(new Date().toISOString())}
                onChange={(event) => setSampleTime(event.target.value)}
              />
              <Button size="xs" loading={busy} disabled={!sampleTime} onClick={() => void saveSampleTime()}>Save</Button>
              <Button size="xs" variant="ghost" onClick={() => setSampleTime(null)}>Go back</Button>
            </span>
          )}
        </dd>
      </div>
      {order.completed_at && <div><dt>Approved</dt><dd>{formatDateTime(order.completed_at)}</dd></div>}
      {order.notes && <div className="w-full"><dt>Notes</dt><dd>{order.notes}</dd></div>}
    </dl>
  );
}
