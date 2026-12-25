/**
 * "New lab order" composer: pick a patient, tick tests off the catalogue and
 * send the header plus its line items in one POST.
 */
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import FormField from '@shared/components/ui/FormField';
import { hospitalDoctorApi, hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsDoctor, HmsLabOrder, HmsLabPriority, HmsLabTest, HmsPatient } from '@hospital/types';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import { LAB_PRIORITIES, errorMessage, formatMoney, priorityMeta } from './labFormat';

export interface NewLabOrderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (order: HmsLabOrder) => void;
  /** Pre-selected patient, when the order is raised from a patient screen. */
  initialPatient?: HmsPatient | null;
}

/** Line item shape the create endpoint accepts. The API client types
 *  `createOrder` against the read model, so the payload is narrowed on send. */
interface NewLabOrderLine {
  lab_test_id: string;
  line_no: number;
  test_name: string;
  price: number;
}

export default function NewLabOrderModal({
  open,
  onClose,
  onCreated,
  initialPatient = null,
}: NewLabOrderModalProps) {
  const [patient, setPatient] = useState<HmsPatient | null>(initialPatient);
  const [doctorId, setDoctorId] = useState('');
  const [priority, setPriority] = useState<HmsLabPriority>('routine');
  const [notes, setNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [tests, setTests] = useState<HmsLabTest[]>([]);
  const [doctors, setDoctors] = useState<HmsDoctor[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [testQuery, setTestQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPatient(initialPatient);
    setDoctorId('');
    setPriority('routine');
    setNotes('');
    setSelectedIds([]);
    setTestQuery('');
    setError(null);

    let cancelled = false;
    setCatalogLoading(true);
    Promise.all([
      hospitalLabApi.listTests({ limit: 300, sortBy: 'name', sortOrder: 'asc' }),
      hospitalDoctorApi.list({ limit: 200 }),
    ])
      .then(([testResult, doctorResult]) => {
        if (cancelled) return;
        setTests((testResult?.data ?? []).filter((test) => test.is_active !== false));
        setDoctors(doctorResult?.data ?? []);
      })
      .catch((err: unknown) => {
        if (!cancelled) toast.error(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, initialPatient]);

  const selectedTests = useMemo(
    () =>
      selectedIds
        .map((id) => tests.find((test) => test.id === id))
        .filter((test): test is HmsLabTest => Boolean(test)),
    [selectedIds, tests],
  );

  const runningTotal = useMemo(
    () => selectedTests.reduce((sum, test) => sum + (Number(test.price) || 0), 0),
    [selectedTests],
  );

  const visibleTests = useMemo(() => {
    const query = testQuery.trim().toLowerCase();
    if (!query) return tests;
    return tests.filter((test) =>
      [test.name, test.code, test.category, test.sample_type]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query)),
    );
  }, [tests, testQuery]);

  const toggleTest = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!patient) {
      setError('Pick the patient this order is for.');
      return;
    }
    if (selectedTests.length === 0) {
      setError('Add at least one test to the order.');
      return;
    }

    const items: NewLabOrderLine[] = selectedTests.map((test, index) => ({
      lab_test_id: test.id,
      line_no: index + 1,
      test_name: test.name,
      price: Number(test.price) || 0,
    }));

    const payload = {
      patient_id: patient.id,
      doctor_id: doctorId || null,
      priority,
      notes: notes.trim() || null,
      total_amount: runningTotal,
      items,
    } as Partial<HmsLabOrder>;

    setSubmitting(true);
    setError(null);
    try {
      const created = await hospitalLabApi.createOrder(payload);
      toast.success(`Lab order ${created?.order_no ?? ''} created`.trim());
      onCreated(created);
      onClose();
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9000] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-lab-order-title"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary">
              <i className="fa-solid fa-vials text-sm" aria-hidden />
            </span>
            <div>
              <h2 id="new-lab-order-title" className="text-base font-bold text-neutral-900">
                New Lab Order
              </h2>
              <p className="text-[11px] text-neutral-500">
                Patient, tests and priority -- billed at catalogue prices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
            className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <i className="fa-solid fa-xmark text-base" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                <i className="fa-solid fa-circle-exclamation mt-0.5 text-[11px]" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Patient" required htmlFor="lab-order-patient">
                <PatientPicker
                  inputId="lab-order-patient"
                  value={patient}
                  onChange={setPatient}
                  disabled={submitting}
                />
              </FormField>

              <FormField label="Ordering Doctor" htmlFor="lab-order-doctor">
                <select
                  id="lab-order-doctor"
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Not specified</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.user?.name || doctor.registration_no || 'Doctor'}
                      {doctor.specialization ? ` - ${doctor.specialization}` : ''}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <FormField label="Priority" required>
              <div className="flex flex-wrap gap-2">
                {LAB_PRIORITIES.map((value) => {
                  const meta = priorityMeta(value);
                  const active = priority === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPriority(value)}
                      disabled={submitting}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all ${
                        active
                          ? `${meta.chipClass} ring-2 ring-primary/20`
                          : 'border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50'
                      }`}
                    >
                      <i className={`fa-solid ${meta.icon} text-[10px]`} aria-hidden />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </FormField>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-700">
                  Tests <span className="text-error">*</span>
                </span>
                <div className="relative w-full sm:w-64">
                  <i
                    className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-neutral-400"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={testQuery}
                    onChange={(e) => setTestQuery(e.target.value)}
                    placeholder="Filter catalogue..."
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 py-1.5 pl-8 pr-3 text-xs text-neutral-800 transition-all focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-lg border border-neutral-200">
                {catalogLoading ? (
                  <p className="flex items-center justify-center gap-2 px-3 py-8 text-xs text-neutral-500">
                    <i className="fa-solid fa-circle-notch fa-spin text-primary" aria-hidden />
                    Loading the test catalogue...
                  </p>
                ) : visibleTests.length === 0 ? (
                  <p className="px-3 py-8 text-center text-xs text-neutral-500">
                    {tests.length === 0
                      ? 'No active tests in the catalogue yet.'
                      : 'No tests matched that filter.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-neutral-100">
                    {visibleTests.map((test) => {
                      const checked = selectedIds.includes(test.id);
                      return (
                        <li key={test.id}>
                          <label
                            className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors ${
                              checked ? 'bg-primary-50/60' : 'hover:bg-neutral-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTest(test.id)}
                              disabled={submitting}
                              className="h-4 w-4 shrink-0 cursor-pointer rounded border-neutral-300 text-primary focus:ring-primary/30"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-neutral-900">
                                {test.name}
                              </span>
                              <span className="block truncate text-[11px] text-neutral-500">
                                {[test.code, test.category, test.sample_type]
                                  .filter(Boolean)
                                  .join(' · ') || 'No catalogue details'}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-bold text-neutral-800">
                              {formatMoney(test.price)}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            {selectedTests.length > 0 && (
              <div className="rounded-lg border border-primary-200 bg-primary-50/50 p-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                  {selectedTests.length} test{selectedTests.length === 1 ? '' : 's'} on this order
                </p>
                <ul className="space-y-1">
                  {selectedTests.map((test, index) => (
                    <li
                      key={test.id}
                      className="flex items-center justify-between gap-2 text-xs text-neutral-700"
                    >
                      <span className="min-w-0 truncate">
                        <span className="mr-1.5 font-mono text-[10px] text-neutral-400">
                          {index + 1}.
                        </span>
                        {test.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="font-semibold">{formatMoney(test.price)}</span>
                        <button
                          type="button"
                          onClick={() => toggleTest(test.id)}
                          aria-label={`Remove ${test.name}`}
                          className="rounded p-0.5 text-neutral-400 transition-colors hover:text-rose-600"
                        >
                          <i className="fa-solid fa-xmark text-[11px]" aria-hidden />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <FormField label="Notes" htmlFor="lab-order-notes">
              <textarea
                id="lab-order-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                disabled={submitting}
                placeholder="Sample handling, clinical history, fasting status..."
                className="w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-5">
            <div className="text-xs font-semibold text-neutral-600">
              Running total
              <span className="ml-2 text-base font-bold text-neutral-900">
                {formatMoney(runningTotal)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-lg px-3.5 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-200/70 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !patient || selectedTests.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                <i
                  className={`fa-solid ${submitting ? 'fa-circle-notch fa-spin' : 'fa-check'} text-[11px]`}
                  aria-hidden
                />
                {submitting ? 'Creating...' : 'Create Order'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
