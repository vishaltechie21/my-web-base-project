/**
 * One lab order: header details, per-test result entry (saved a row at a time)
 * and a printable report that hides the app chrome.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabOrder, HmsLabOrderItem } from '@hospital/types';
import { LabStatusChip, PriorityBadge } from '@hospital/lab/components/LabChips';
import {
  LAB_DETAILS,
  LAB_NEXT_STEP,
  errorMessage,
  formatCount,
  formatDateTime,
  formatMoney,
  priorityMeta,
} from '@hospital/lab/components/labFormat';

interface ResultDraft {
  result_value: string;
  result_unit: string;
  is_abnormal: boolean;
  result_notes: string;
}

function baselineOf(item: HmsLabOrderItem): ResultDraft {
  return {
    result_value: item.result_value ?? '',
    result_unit: item.result_unit ?? '',
    is_abnormal: item.is_abnormal ?? false,
    result_notes: item.result_notes ?? '',
  };
}

function sameDraft(a: ResultDraft, b: ResultDraft): boolean {
  return (
    a.result_value === b.result_value &&
    a.result_unit === b.result_unit &&
    a.is_abnormal === b.is_abnormal &&
    a.result_notes === b.result_notes
  );
}

/** Print rules live with the page: the app shell is global CSS we do not own. */
const PRINT_STYLES = `
@media print {
  body * { visibility: hidden !important; }
  #lab-report-print, #lab-report-print * { visibility: visible !important; }
  #lab-report-print {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    width: 100% !important;
    padding: 0 !important;
    margin: 0 !important;
    background: #ffffff !important;
  }
  #lab-report-print table { page-break-inside: auto; }
  #lab-report-print tr { page-break-inside: avoid; page-break-after: auto; }
  @page { margin: 12mm; }
}
`;

export default function LabOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [order, setOrder] = useState<HmsLabOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, ResultDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!id) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const result = await hospitalLabApi.getOrder(id);
        if (!result) {
          setNotFound(true);
          return;
        }
        setOrder(result);
        setNotFound(false);
      } catch (err) {
        toast.error(errorMessage(err));
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => order?.items ?? [], [order]);

  const draftFor = useCallback(
    (item: HmsLabOrderItem): ResultDraft => drafts[item.id] ?? baselineOf(item),
    [drafts],
  );

  const isDirty = useCallback(
    (item: HmsLabOrderItem) => !sameDraft(draftFor(item), baselineOf(item)),
    [draftFor],
  );

  const patchDraft = (item: HmsLabOrderItem, patch: Partial<ResultDraft>) => {
    setDrafts((current) => ({
      ...current,
      [item.id]: { ...(current[item.id] ?? baselineOf(item)), ...patch },
    }));
  };

  const progress = useMemo(() => {
    const resulted = items.filter((item) => Boolean(item.result_value)).length;
    const abnormal = items.filter((item) => item.is_abnormal).length;
    const pendingEdits = items.filter((item) => isDirty(item)).length;
    return { resulted, abnormal, pendingEdits, total: items.length };
  }, [items, isDirty]);

  const saveResult = async (item: HmsLabOrderItem) => {
    const draft = draftFor(item);
    if (!draft.result_value.trim()) {
      toast.error('Enter a result value before saving this row.');
      return;
    }

    setSavingId(item.id);
    try {
      const updated = await hospitalLabApi.enterResult(item.id, {
        result_value: draft.result_value.trim(),
        result_unit: draft.result_unit.trim() || null,
        is_abnormal: draft.is_abnormal,
        result_notes: draft.result_notes.trim() || null,
      });
      if (updated?.items) {
        setOrder(updated);
      } else {
        await load(true);
      }
      toast.success(`${item.test_name} result saved`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  const advanceStatus = async () => {
    if (!order) return;
    const step = LAB_NEXT_STEP[order.status];
    if (!step) return;
    setStatusBusy(true);
    try {
      const updated = await hospitalLabApi.setOrderStatus(order.id, step.status);
      setOrder((current) =>
        current ? { ...current, ...(updated ?? {}), status: updated?.status ?? step.status } : current,
      );
      toast.success(`Order moved to ${step.label.toLowerCase()}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setStatusBusy(false);
    }
  };

  const columns: DataTableColumn<HmsLabOrderItem>[] = [
    {
      key: 'test_name',
      header: 'Test',
      icon: 'fa-vial',
      widthClassName: 'w-[22%]',
      cell: (item) => (
        <div className="min-w-[140px]">
          <p className="font-semibold text-neutral-900">{item.test_name}</p>
          <p className="text-[11px] text-neutral-500">
            {item.resulted_at ? `Resulted ${formatDateTime(item.resulted_at)}` : 'Awaiting result'}
          </p>
        </div>
      ),
    },
    {
      key: 'reference_range',
      header: 'Reference',
      icon: 'fa-ruler-horizontal',
      widthClassName: 'w-[12%]',
      cell: (item) => (
        <span className="whitespace-nowrap text-[11px] text-neutral-600">
          {item.reference_range || '--'}
        </span>
      ),
    },
    {
      key: 'result_value',
      header: 'Result',
      icon: 'fa-pen-to-square',
      widthClassName: 'w-[16%]',
      cell: (item) => (
        <input
          type="text"
          value={draftFor(item).result_value}
          onChange={(e) => patchDraft(item, { result_value: e.target.value })}
          placeholder="Value"
          aria-label={`Result for ${item.test_name}`}
          className={`w-full min-w-[90px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-primary/20 ${
            draftFor(item).is_abnormal
              ? 'border-rose-300 bg-rose-50 text-rose-700'
              : 'border-neutral-300 bg-white text-neutral-800 focus:border-primary'
          }`}
        />
      ),
    },
    {
      key: 'result_unit',
      header: 'Unit',
      icon: 'fa-flask',
      widthClassName: 'w-[10%]',
      cell: (item) => (
        <input
          type="text"
          value={draftFor(item).result_unit}
          onChange={(e) => patchDraft(item, { result_unit: e.target.value })}
          placeholder="--"
          aria-label={`Unit for ${item.test_name}`}
          className="w-full min-w-[64px] rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-800 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      ),
    },
    {
      key: 'is_abnormal',
      header: 'Flag',
      icon: 'fa-triangle-exclamation',
      align: 'center',
      widthClassName: 'w-[10%]',
      cell: (item) => {
        const abnormal = draftFor(item).is_abnormal;
        return (
          <button
            type="button"
            onClick={() => patchDraft(item, { is_abnormal: !abnormal })}
            aria-pressed={abnormal}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
              abnormal
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : 'border-neutral-300 bg-white text-neutral-500 hover:bg-neutral-50'
            }`}
          >
            <i
              className={`fa-solid ${abnormal ? 'fa-triangle-exclamation' : 'fa-check'} text-[10px]`}
              aria-hidden
            />
            {abnormal ? 'Abnormal' : 'Normal'}
          </button>
        );
      },
    },
    {
      key: 'result_notes',
      header: 'Notes',
      icon: 'fa-note-sticky',
      cell: (item) => (
        <input
          type="text"
          value={draftFor(item).result_notes}
          onChange={(e) => patchDraft(item, { result_notes: e.target.value })}
          placeholder="Optional remark"
          aria-label={`Notes for ${item.test_name}`}
          className="w-full min-w-[120px] rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-800 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      ),
    },
  ];

  const renderRowActions = (item: HmsLabOrderItem) => {
    const dirty = isDirty(item);
    const saving = savingId === item.id;
    return (
      <button
        type="button"
        onClick={() => void saveResult(item)}
        disabled={!dirty || saving}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
          dirty
            ? 'bg-primary text-white shadow-2xs hover:bg-primary-dark'
            : 'border border-neutral-300 bg-white text-neutral-400'
        } disabled:cursor-not-allowed`}
      >
        <i
          className={`fa-solid ${saving ? 'fa-circle-notch fa-spin' : 'fa-floppy-disk'} text-[10px]`}
          aria-hidden
        />
        {saving ? 'Saving' : dirty ? 'Save' : 'Saved'}
      </button>
    );
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl pt-10">
        <Loader embedded label="Loading lab order..." />
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="mx-auto w-full max-w-7xl pt-6">
        <EmptyState
          icon="fa-circle-question"
          title="Lab order not found"
          description="This order may have been removed, or the link is out of date."
          actionLabel="Back to lab orders"
          onAction={() => navigate('/hospital/lab/orders')}
        />
      </div>
    );
  }

  const nextStep = LAB_NEXT_STEP[order.status];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <style>{PRINT_STYLES}</style>

      <div className="print:hidden">
        <PageHeader
          title={`Lab Order ${order.order_no}`}
          subtitle={`${order.patient_name || 'Patient'} · ordered ${formatDateTime(order.ordered_at)}`}
          icon="fa-solid fa-file-waveform"
          breadcrumbs={[
            { label: 'Hospital', href: '/hospital/dashboard' },
            { label: 'Laboratory' },
            { label: 'Orders', href: '/hospital/lab/orders' },
            { label: order.order_no },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/hospital/lab/orders')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                <i className="fa-solid fa-arrow-left text-[11px]" aria-hidden />
                Back
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                <i className="fa-solid fa-print text-[11px]" aria-hidden />
                Print Report
              </button>
              {nextStep && (
                <button
                  type="button"
                  onClick={() => void advanceStatus()}
                  disabled={statusBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:opacity-60"
                >
                  <i
                    className={`fa-solid ${statusBusy ? 'fa-circle-notch fa-spin' : nextStep.icon} text-[11px]`}
                    aria-hidden
                  />
                  {nextStep.label}
                </button>
              )}
            </div>
          }
        />

        <div className="mb-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="rounded-xl border border-neutral-200/80 bg-white p-4 shadow-2xs lg:col-span-2">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Patient
                </p>
                <p className="truncate text-sm font-bold text-neutral-900">
                  {order.patient_name || '--'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Ordered By
                </p>
                <p className="truncate text-sm font-semibold text-neutral-800">
                  {order.doctor_name || '--'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Ordered At
                </p>
                <p className="truncate text-sm font-semibold text-neutral-800">
                  {formatDateTime(order.ordered_at)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Sample Collected
                </p>
                <p className="truncate text-sm font-semibold text-neutral-800">
                  {formatDateTime(order.sample_collected_at)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Completed
                </p>
                <p className="truncate text-sm font-semibold text-neutral-800">
                  {formatDateTime(order.completed_at)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Amount
                </p>
                <p className="truncate text-sm font-bold text-neutral-900">
                  {formatMoney(order.total_amount)}
                </p>
              </div>
            </div>
            {order.notes && (
              <p className="mt-3 rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                <i className="fa-solid fa-note-sticky mr-1.5 text-[10px]" aria-hidden />
                {order.notes}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-neutral-200/80 bg-white p-4 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <LabStatusChip status={order.status} size="md" />
              <PriorityBadge priority={order.priority} size="lg" />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-neutral-600">
                <span>Results entered</span>
                <span>
                  {formatCount(progress.resulted)} / {formatCount(progress.total)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{
                    width: `${progress.total === 0 ? 0 : (progress.resulted / progress.total) * 100}%`,
                  }}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700">
                <i className="fa-solid fa-triangle-exclamation text-[10px]" aria-hidden />
                {formatCount(progress.abnormal)} abnormal
              </span>
              {progress.pendingEdits > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800">
                  <i className="fa-solid fa-pen text-[10px]" aria-hidden />
                  {formatCount(progress.pendingEdits)} unsaved
                </span>
              )}
            </div>
          </div>
        </div>

        <DataTable<HmsLabOrderItem>
          title="Result Entry"
          subtitle="Each row saves on its own, so partial results are safe to record"
          data={items}
          columns={columns}
          rowActions={renderRowActions}
          rowActionsHeader="Save"
          rowActionsClassName="text-right"
          rowClassName={(item) => (draftFor(item).is_abnormal ? 'bg-rose-50/50' : '')}
          showSearch={false}
          showItemsPerPageSelector={false}
          defaultItemsPerPage={100}
          stickyHeader
          emptyState={
            <EmptyState
              icon="fa-vial"
              title="This order has no tests"
              description="Line items are added when the order is raised."
            />
          }
        />
      </div>

      {/* Printable report -- hidden on screen, the only thing visible on paper. */}
      <section id="lab-report-print" className="hidden bg-white p-6 text-neutral-900 print:block">
        <header className="flex items-start justify-between gap-6 border-b-2 border-neutral-800 pb-3">
          <div>
            <h1 className="text-xl font-bold">{LAB_DETAILS.name}</h1>
            <p className="text-xs font-semibold">{LAB_DETAILS.department}</p>
            <p className="text-[11px]">{LAB_DETAILS.addressLine}</p>
            <p className="text-[11px]">
              {LAB_DETAILS.phone} · {LAB_DETAILS.email}
            </p>
          </div>
          <div className="text-right">
            <h2 className="text-base font-bold uppercase tracking-wide">Laboratory Report</h2>
            <p className="font-mono text-xs font-bold">{order.order_no}</p>
            <p className="text-[11px] uppercase">{priorityMeta(order.priority).label} priority</p>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-x-8 gap-y-1 border-b border-neutral-300 py-3 text-xs">
          <p>
            <span className="font-semibold">Patient: </span>
            {order.patient_name || '--'}
          </p>
          <p>
            <span className="font-semibold">Referred by: </span>
            {order.doctor_name || '--'}
          </p>
          <p>
            <span className="font-semibold">Ordered: </span>
            {formatDateTime(order.ordered_at)}
          </p>
          <p>
            <span className="font-semibold">Sample collected: </span>
            {formatDateTime(order.sample_collected_at)}
          </p>
          <p>
            <span className="font-semibold">Reported: </span>
            {formatDateTime(order.completed_at) === '--'
              ? formatDateTime(new Date().toISOString())
              : formatDateTime(order.completed_at)}
          </p>
          <p>
            <span className="font-semibold">Status: </span>
            {order.status.replace(/_/g, ' ')}
          </p>
        </div>

        <table className="mt-4 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-400 text-left uppercase">
              <th className="py-1.5 pr-2 font-bold">Test</th>
              <th className="py-1.5 pr-2 font-bold">Result</th>
              <th className="py-1.5 pr-2 font-bold">Unit</th>
              <th className="py-1.5 pr-2 font-bold">Reference Range</th>
              <th className="py-1.5 font-bold">Flag</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-neutral-200 align-top">
                <td className="py-1.5 pr-2 font-semibold">
                  {item.test_name}
                  {item.result_notes && (
                    <span className="block text-[10px] font-normal italic">
                      {item.result_notes}
                    </span>
                  )}
                </td>
                <td
                  className={`py-1.5 pr-2 font-bold ${item.is_abnormal ? 'text-rose-700' : ''}`}
                >
                  {item.result_value || '--'}
                </td>
                <td className="py-1.5 pr-2">{item.result_unit || '--'}</td>
                <td className="py-1.5 pr-2">{item.reference_range || '--'}</td>
                <td className="py-1.5 font-bold">
                  {item.result_value ? (item.is_abnormal ? 'ABNORMAL' : 'Normal') : 'Pending'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="mt-10 flex items-end justify-between text-[10px]">
          <p>
            Printed {formatDateTime(new Date().toISOString())}. Results relate only to the sample
            tested and should be read with the clinical picture.
          </p>
          <p className="border-t border-neutral-600 pt-1 text-center font-semibold">
            Authorised Signatory
          </p>
        </footer>
      </section>
    </div>
  );
}
