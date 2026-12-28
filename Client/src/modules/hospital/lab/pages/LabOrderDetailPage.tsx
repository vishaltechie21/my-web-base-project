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
import { WhatsAppButton } from '@shared/components/ui/WhatsAppButton';
import { labReportCheckUrl } from '@shared/api/publicLabReportApi';
import { usePrintFormat } from '@shared/print';
import PaymentModal from '@hospital/billing/components/PaymentModal';
import ApproveDialog from '@hospital/lab/components/ApproveDialog';
import { FlagChip, LabBillChip, LabStatusChip, PriorityBadge } from '@hospital/lab/components/LabChips';
import LabReport from '@hospital/lab/components/LabReport';
import LabTubeLabelsModal from '@hospital/lab/components/LabTubeLabelsModal';
import ReasonDialog from '@hospital/lab/components/ReasonDialog';
import ResultEntry from '@hospital/lab/components/ResultEntry';
import {
  errorMessage,
  formatDateTime,
  formatMoney,
  isBeingRevised,
  isCritical,
  isReadyToApprove,
  isSampleRejected,
} from '@hospital/lab/components/labFormat';
import { useKeepLabOrder, useLabOrder } from '@hospital/lab/useLabOrder';
import type { HmsLabCriticalMethod, HmsLabOrder, HmsLabResultHistoryEntry } from '@hospital/types';

type OpenDialog = 'approve' | 'cancel' | 'reopen' | 'pay' | 'reject' | 'labels' | null;

const HISTORY_LABELS: Record<HmsLabResultHistoryEntry['action'], string> = {
  sample_collected: 'Sample collected',
  sample_rejected: 'Sample rejected',
  results_saved: 'Results saved',
  approved: 'Report approved',
  reopened: 'Reopened for correction',
  cancelled: 'Order cancelled',
};

const CRITICAL_METHODS: Array<{ value: HmsLabCriticalMethod; label: string }> = [
  { value: 'phone', label: 'Phone call' },
  { value: 'in_person', label: 'In person' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'sms', label: 'SMS' },
  { value: 'other', label: 'Other' },
];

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
  const sampleRejected = isSampleRejected(order);
  const due = Number(order.bill?.amount_due ?? 0);
  const canCollect = due > 0 && hasPermission('collect_hospital_payment');
  const criticalResults = (order.items ?? []).flatMap((item) =>
    item.results
      .filter((result) => isCritical(result.flag))
      .map((result) => ({
        itemId: item.id,
        testName: item.test_name,
        parameterName: result.name,
        value: `${result.value}${result.unit ? ` ${result.unit}` : ''}`,
        flag: result.flag as 'LL' | 'HH',
      })),
  );
  const criticalLogs = order.critical_logs ?? [];
  const history = order.history ?? [];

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
            {isOpen && canManage && !sampleRejected && (
              <Button variant="secondary" size="sm" icon="fa-solid fa-vial-circle-check" onClick={() => setDialog('reject')}>
                Reject sample
              </Button>
            )}
            {order.status !== 'cancelled' && (
              <Button variant="secondary" size="sm" icon="fa-solid fa-barcode" onClick={() => setDialog('labels')}>
                Tube stickers
              </Button>
            )}
            {(order.status === 'ordered' || sampleRejected) && canManage && (
              <Button size="sm" icon="fa-solid fa-vial" loading={collecting} onClick={() => void collectSample()}>
                {sampleRejected ? 'Recollect sample' : 'Collect sample'}
              </Button>
            )}
            {reportShown && order.patient_mobile && (
              <WhatsAppButton
                phone={order.patient_mobile}
                name={order.patient_name}
                label="Send on WhatsApp"
                size="sm"
                message={() =>
                  [
                    `Hello ${order.patient_name || 'Patient'},`,
                    `Your lab report ${order.order_no}${format.name ? ` from ${format.name}` : ''} is ready.`,
                    `Verify report: ${labReportCheckUrl(order.report_token)}`,
                  ].join('\n')
                }
              />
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
      {sampleRejected && (
        <Alert
          tone="error"
          action={
            canManage && (
              <Button size="xs" icon="fa-solid fa-vial" loading={collecting} onClick={() => void collectSample()}>
                Recollect sample
              </Button>
            )
          }
        >
          Sample rejected{order.sample_rejected_at ? ` on ${formatDateTime(order.sample_rejected_at)}` : ''}. Reason:{' '}
          <strong>{order.sample_rejection_reason ?? 'not written'}</strong>. Collect a fresh sample before entering results or approving.
        </Alert>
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

      {(criticalResults.length > 0 || criticalLogs.length > 0) && (
        <CriticalValuesPanel
          orderId={order.id}
          criticalResults={criticalResults}
          logs={criticalLogs}
          canRecord={canEnter || canApprove}
          onSaved={keep}
        />
      )}

      {history.length > 0 && <OrderHistoryPanel entries={history} />}

      {dialog === 'labels' && <LabTubeLabelsModal order={order} onClose={closeDialog} />}
      {dialog === 'reject' && (
        <ReasonDialog
          danger
          title={`Reject sample for ${order.order_no}?`}
          message="Write why the sample was rejected (e.g. Hemolyzed, Clotted, Insufficient quantity, Wrong tube, Unlabelled)."
          confirmLabel="Reject sample"
          placeholder="e.g. Hemolyzed sample"
          onConfirm={async (reason) => {
            keep(await hospitalLabApi.rejectSample(order.id, reason));
            toast.success('Sample marked as rejected');
          }}
          onClose={closeDialog}
        />
      )}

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

interface CriticalResultOption {
  itemId: string;
  testName: string;
  parameterName: string;
  value: string;
  flag: 'LL' | 'HH';
}

function CriticalValuesPanel({
  orderId,
  criticalResults,
  logs,
  canRecord,
  onSaved,
}: {
  orderId: string;
  criticalResults: CriticalResultOption[];
  logs: NonNullable<HmsLabOrder['critical_logs']>;
  canRecord: boolean;
  onSaved: (order: HmsLabOrder) => void;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [informedTo, setInformedTo] = useState('');
  const [method, setMethod] = useState<HmsLabCriticalMethod>('phone');
  const [informedAt, setInformedAt] = useState(() => localInputValue(new Date().toISOString()));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const chosen = criticalResults[selectedIndex] ?? criticalResults[0];

  const submit = async () => {
    if (!chosen || !informedTo.trim()) {
      toast.error('Enter who was informed about this critical value');
      return;
    }
    setSaving(true);
    try {
      const updated = await hospitalLabApi.addCriticalLog(orderId, {
        lab_order_item_id: chosen.itemId,
        parameter_name: chosen.parameterName,
        value: chosen.value,
        flag: chosen.flag,
        informed_to: informedTo.trim(),
        method,
        informed_at: new Date(informedAt).toISOString(),
        notes: notes.trim() || undefined,
      });
      onSaved(updated);
      setInformedTo('');
      setNotes('');
      toast.success('Critical value notification recorded');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-rose-300 bg-rose-50/70 p-3 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-bold text-rose-800">
          <i className="fa-solid fa-bell text-rose-600" aria-hidden />
          Critical Values ({criticalResults.length})
        </h3>
        <span className="text-[11px] font-medium text-rose-700">
          {logs.length > 0 ? `${logs.length} notification${logs.length === 1 ? '' : 's'} logged` : 'Not logged yet'}
        </span>
      </div>

      {criticalResults.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {criticalResults.map((entry, idx) => (
            <span
              key={`${entry.itemId}-${entry.parameterName}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-2 py-1"
            >
              <span className="font-semibold text-neutral-800">{entry.parameterName}:</span>
              <span className="font-bold text-rose-700">{entry.value}</span>
              <FlagChip flag={entry.flag} />
            </span>
          ))}
        </div>
      )}

      {canRecord && chosen && (
        <div className="grid grid-cols-1 gap-2 rounded-md border border-rose-200 bg-white p-2.5 sm:grid-cols-5">
          {criticalResults.length > 1 && (
            <Select
              aria-label="Critical value"
              value={String(selectedIndex)}
              onChange={(event) => setSelectedIndex(Number(event.target.value))}
              options={criticalResults.map((entry, idx) => ({
                value: String(idx),
                label: `${entry.parameterName} (${entry.value})`,
              }))}
            />
          )}
          <Input
            value={informedTo}
            onChange={(event) => setInformedTo(event.target.value)}
            placeholder="Who was informed (e.g. Dr. Mehta)"
            aria-label="Who was informed"
          />
          <Select
            aria-label="Notification method"
            value={method}
            onChange={(event) => setMethod(event.target.value as HmsLabCriticalMethod)}
            options={CRITICAL_METHODS}
          />
          <Input
            type="datetime-local"
            aria-label="Informed at"
            value={informedAt}
            onChange={(event) => setInformedAt(event.target.value)}
          />
          <div className="flex gap-1.5">
            <Input
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Note (optional)"
              aria-label="Notification note"
            />
            <Button size="xs" loading={saving} onClick={() => void submit()}>
              Log
            </Button>
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <ul className="divide-y divide-rose-200/70 rounded-md border border-rose-200 bg-white">
          {logs.map((log) => (
            <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
              <div className="min-w-0">
                <span className="font-bold text-neutral-900">{log.parameter_name} ({log.value})</span>{' '}
                <FlagChip flag={log.flag} />{' '}
                <span className="text-neutral-700">
                  → informed <strong>{log.informed_to}</strong> via {log.method.replace('_', ' ')}
                </span>
                {log.notes && <span className="text-neutral-500"> · {log.notes}</span>}
              </div>
              <span className="shrink-0 text-neutral-500">
                {formatDateTime(log.informed_at)}
                {log.recorded_by_name ? ` · logged by ${log.recorded_by_name}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function OrderHistoryPanel({ entries }: { entries: HmsLabResultHistoryEntry[] }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-lg border border-neutral-200 bg-white text-xs">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left font-bold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <i className="fa-solid fa-clock-rotate-left text-neutral-500" aria-hidden />
          Edit & Sample History ({entries.length})
        </span>
        <i className={`fa-solid fa-chevron-${open ? 'up' : 'down'} text-[10px] text-neutral-500`} aria-hidden />
      </button>
      {open && (
        <ul className="divide-y divide-neutral-100 border-t border-neutral-200">
          {entries.map((entry) => (
            <li key={entry.id} className="space-y-1 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-neutral-900">
                  {HISTORY_LABELS[entry.action] ?? entry.action}
                  {entry.changed_by_name && (
                    <span className="font-normal text-neutral-600"> by {entry.changed_by_name}</span>
                  )}
                </span>
                <span className="text-[11px] text-neutral-500">{formatDateTime(entry.changed_at)}</span>
              </div>
              {entry.reason && (
                <p className="text-[11px] text-neutral-700">Reason: {entry.reason}</p>
              )}
              {entry.changes && entry.changes.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-[11px] text-neutral-600">
                  {entry.changes.map((chg, idx) => (
                    <li key={idx}>
                      <span className="font-medium text-neutral-800">{chg.test_name} · {chg.field}:</span>{' '}
                      <span className="line-through text-neutral-400">{chg.from ?? '(empty)'}</span> →{' '}
                      <span className="font-semibold text-neutral-900">{chg.to ?? '(empty)'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
