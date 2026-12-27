/**
 * The pharmacy counter. Either load a prescription and dispense what is still
 * outstanding on it, or build a free list of items.
 *
 * The server dispenses first-expiry-first-out and refuses the whole request
 * when any line is short, so nothing here is marked dispensed optimistically:
 * the screen only changes after the server says it did.
 */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import PageHeader from '@shared/components/ui/PageHeader';
import FormField from '@shared/components/ui/FormField';
import EmptyState from '@shared/components/ui/EmptyState';
import {
  hospitalPharmacyApi,
  hospitalPrescriptionApi,
  type DispenseRequest,
} from '@shared/api/hospitalApi';
import type {
  HmsInventoryItem,
  HmsPatient,
  HmsPrescription,
  HmsDispenseResult,
} from '@hospital/types';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import ItemPicker from '@hospital/pharmacy/components/ItemPicker';
import {
  errorMessage,
  formatCount,
  formatDate,
  formatMoney,
  shortId,
  toNumber,
} from '@hospital/pharmacy/components/pharmacyFormat';

type DispenseMode = 'prescription' | 'counter';

interface DispenseLine {
  key: string;
  item_id: string;
  quantity: string;
  /** What the prescription called it, when the line came from one. */
  prescribedAs?: string;
  instructions?: string;
}

let lineCounter = 0;
function newLine(partial: Partial<DispenseLine> = {}): DispenseLine {
  lineCounter += 1;
  return { key: `line-${lineCounter}`, item_id: '', quantity: '', ...partial };
}

const SEARCH_DEBOUNCE_MS = 350;

export default function DispensePage() {
  const [mode, setMode] = useState<DispenseMode>('prescription');

  const [items, setItems] = useState<HmsInventoryItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);

  const [rxQuery, setRxQuery] = useState('');
  const [rxResults, setRxResults] = useState<HmsPrescription[]>([]);
  const [rxSearching, setRxSearching] = useState(false);
  const [prescription, setPrescription] = useState<HmsPrescription | null>(null);
  const [rxLoading, setRxLoading] = useState(false);

  const [patient, setPatient] = useState<HmsPatient | null>(null);
  const [lines, setLines] = useState<DispenseLine[]>([newLine()]);

  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [lastDispense, setLastDispense] = useState<HmsDispenseResult | null>(null);

  const loadItems = useCallback(async () => {
    setItemsLoading(true);
    try {
      const result = await hospitalPharmacyApi.listItems({
        limit: 500,
        sortBy: 'name',
        sortOrder: 'asc',
      });
      setItems(result?.data ?? []);
    } catch (err) {
      toast.error(errorMessage(err));
      setItems([]);
    } finally {
      setItemsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  // Prescription type-ahead: by prescription number or patient.
  useEffect(() => {
    if (mode !== 'prescription' || prescription) return;
    const trimmed = rxQuery.trim();
    if (trimmed.length < 2) {
      setRxResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setRxSearching(true);
      hospitalPrescriptionApi
        .list({ search: trimmed, limit: 8, sortBy: 'prescribed_on', sortOrder: 'desc' })
        .then((result) => {
          if (!cancelled) setRxResults(result?.data ?? []);
        })
        .catch((err: unknown) => {
          if (!cancelled) toast.error(errorMessage(err));
        })
        .finally(() => {
          if (!cancelled) setRxSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [rxQuery, mode, prescription]);

  /** Best-effort match of a prescribed drug to something on the shelf. */
  const matchItem = useCallback(
    (drugName: string | null | undefined, inventoryItemId: string | null): string => {
      if (inventoryItemId && items.some((item) => item.id === inventoryItemId)) {
        return inventoryItemId;
      }
      if (!drugName) return '';
      const needle = drugName.trim().toLowerCase();
      if (!needle) return '';
      const exact = items.find((item) => item.name.trim().toLowerCase() === needle);
      if (exact) return exact.id;
      const partial = items.find(
        (item) =>
          item.name.toLowerCase().includes(needle) || needle.includes(item.name.toLowerCase()),
      );
      return partial?.id ?? '';
    },
    [items],
  );

  const linesFromPrescription = useCallback(
    (source: HmsPrescription): DispenseLine[] => {
      const pending = (source.items ?? []).filter((entry) => !entry.is_dispensed);
      if (pending.length === 0) return [];
      return pending.map((entry) => {
        const remaining =
          typeof entry.remaining_quantity === 'number' && entry.remaining_quantity > 0
            ? entry.remaining_quantity
            : entry.quantity
              ? Number(entry.quantity)
              : 0;
        const alreadyDispensed =
          typeof entry.dispensed_quantity === 'number' && entry.dispensed_quantity > 0
            ? entry.dispensed_quantity
            : 0;
        return newLine({
          item_id: matchItem(entry.drug_name, entry.inventory_item_id),
          quantity: remaining > 0 ? String(remaining) : '',
          prescribedAs: [
            entry.drug_name,
            entry.strength,
            entry.form,
            alreadyDispensed > 0 && entry.quantity
              ? `(${alreadyDispensed}/${entry.quantity} already dispensed)`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
          instructions:
            [entry.dosage, entry.frequency, entry.duration_days ? `${entry.duration_days} days` : '']
              .filter(Boolean)
              .join(' · ') || undefined,
        });
      });
    },
    [matchItem],
  );

  const selectPrescription = async (summary: HmsPrescription) => {
    setRxLoading(true);
    setFailure(null);
    setLastDispense(null);
    try {
      const full = await hospitalPrescriptionApi.getById(summary.id);
      const loaded = full ?? summary;
      setPrescription(loaded);
      setRxResults([]);
      setRxQuery('');
      const prefilled = linesFromPrescription(loaded);
      setLines(prefilled.length > 0 ? prefilled : [newLine()]);
      if (prefilled.length === 0) {
        toast.info('Every medicine on this prescription is already dispensed.');
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRxLoading(false);
    }
  };

  const clearPrescription = () => {
    setPrescription(null);
    setLines([newLine()]);
    setFailure(null);
  };

  const switchMode = (next: DispenseMode) => {
    setMode(next);
    setFailure(null);
    setLastDispense(null);
    setPrescription(null);
    setPatient(null);
    setLines([newLine()]);
    setRxQuery('');
    setRxResults([]);
  };

  const updateLine = (key: string, patch: Partial<DispenseLine>) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  };

  const removeLine = (key: string) => {
    setLines((current) => {
      const next = current.filter((line) => line.key !== key);
      return next.length > 0 ? next : [newLine()];
    });
  };

  const itemById = useCallback(
    (itemId: string) => items.find((item) => item.id === itemId) ?? null,
    [items],
  );

  const filledLines = useMemo(
    () => lines.filter((line) => line.item_id && toNumber(line.quantity) > 0),
    [lines],
  );

  const totals = useMemo(() => {
    const units = filledLines.reduce((sum, line) => sum + toNumber(line.quantity), 0);
    const shortLines = filledLines.filter((line) => {
      const item = itemById(line.item_id);
      return item ? toNumber(line.quantity) > (Number(item.total_quantity) || 0) : false;
    }).length;
    return { units, shortLines };
  }, [filledLines, itemById]);

  const patientIdForRequest = prescription?.patient_id ?? patient?.id ?? '';

  const handleDispense = async () => {
    setFailure(null);

    if (filledLines.length === 0) {
      setFailure('Add at least one item with a quantity before dispensing.');
      return;
    }
    const incomplete = lines.filter(
      (line) => (line.item_id && toNumber(line.quantity) <= 0) || (!line.item_id && line.quantity),
    );
    if (incomplete.length > 0) {
      setFailure('Every line needs both an item and a quantity greater than zero.');
      return;
    }
    const seen = new Set<string>();
    const duplicate = filledLines.find((line) => {
      if (seen.has(line.item_id)) return true;
      seen.add(line.item_id);
      return false;
    });
    if (duplicate) {
      setFailure(
        `${itemById(duplicate.item_id)?.name ?? 'An item'} is on more than one line. Merge those lines into a single quantity.`,
      );
      return;
    }
    if (mode === 'counter' && !patientIdForRequest) {
      setFailure('Pick the patient this stock is going to.');
      return;
    }

    const body: DispenseRequest = {
      items: filledLines.map((line) => ({
        item_id: line.item_id,
        quantity: toNumber(line.quantity),
      })),
    };
    if (patientIdForRequest) body.patient_id = patientIdForRequest;
    if (prescription?.id) body.prescription_id = prescription.id;

    setSubmitting(true);
    try {
      const result = await hospitalPharmacyApi.dispense(body);
      setLastDispense(result ?? null);
      toast.success(
        `Dispensed ${filledLines.length} item${filledLines.length === 1 ? '' : 's'}`,
      );

      // Only now does anything on screen change: refresh stock, and re-read the
      // prescription so dispensed flags come from the server, not from here.
      await loadItems();
      if (prescription?.id) {
        try {
          const refreshed = await hospitalPrescriptionApi.getById(prescription.id);
          if (refreshed) {
            setPrescription(refreshed);
            const remaining = linesFromPrescription(refreshed);
            setLines(remaining.length > 0 ? remaining : [newLine()]);
          }
        } catch {
          // The dispense itself succeeded; a stale prescription view is not worth
          // a second error toast.
          setLines([newLine()]);
        }
      } else {
        setLines([newLine()]);
        setPatient(null);
      }
    } catch (err) {
      const message = errorMessage(err);
      setFailure(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const dispenseAllocations = lastDispense?.allocations ?? [];
  const movementsValue = lastDispense?.total_value ?? 0;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Dispense Medicine"
        subtitle="Hand out stock against a prescription, or straight over the counter"
        icon="fa-solid fa-prescription-bottle-medical"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Pharmacy' },
          { label: 'Dispense' },
        ]}
        actions={
          <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5">
            {(
              [
                { value: 'prescription', label: 'From Prescription', icon: 'fa-file-prescription' },
                { value: 'counter', label: 'Counter Sale', icon: 'fa-cash-register' },
              ] as Array<{ value: DispenseMode; label: string; icon: string }>
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => switchMode(option.value)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                  mode === option.value
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <i className={`fa-solid ${option.icon} text-[11px]`} aria-hidden />
                {option.label}
              </button>
            ))}
          </div>
        }
      />

      {failure && (
        <div
          className="rounded-xl border border-rose-300 bg-rose-50 p-4 shadow-2xs"
          role="alert"
          aria-live="assertive"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <i className="fa-solid fa-triangle-exclamation text-sm" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-rose-800">Nothing was dispensed</p>
              <p className="mt-0.5 text-xs font-medium text-rose-700">{failure}</p>
              <p className="mt-1.5 text-[11px] text-rose-600">
                Stock is issued first-expiry-first-out and the whole request is rejected if any
                line is short, so no batch was touched. Fix the line and try again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFailure(null)}
              aria-label="Dismiss"
              className="ml-auto shrink-0 rounded-lg p-1 text-rose-500 transition-colors hover:bg-rose-100"
            >
              <i className="fa-solid fa-xmark text-sm" aria-hidden />
            </button>
          </div>
        </div>
      )}

      {dispenseAllocations.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <i className="fa-solid fa-circle-check text-sm" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-emerald-800">
                Dispensed from {dispenseAllocations.length} batch
                {dispenseAllocations.length === 1 ? '' : 'es'} · {formatMoney(movementsValue)}
                {lastDispense?.is_partially_dispensed && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                    Partially Dispensed
                  </span>
                )}
              </p>
              {lastDispense?.invoice_no && lastDispense.invoice_id && (
                <p className="mt-1 text-xs text-emerald-800">
                  Draft invoice created:{' '}
                  <a
                    href={`/hospital/billing/invoices/${lastDispense.invoice_id}`}
                    className="font-mono font-bold underline hover:text-emerald-950"
                  >
                    {lastDispense.invoice_no}
                  </a>
                </p>
              )}
              <ul className="mt-2 space-y-1">
                {dispenseAllocations.map((allocation) => (
                  <li
                    key={allocation.movement_id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900"
                  >
                    <span className="min-w-0 truncate font-semibold">
                      {allocation.item_name || itemById(allocation.item_id)?.name || 'Item'}
                      <span className="ml-1.5 font-mono text-[10px] font-normal text-emerald-700">
                        batch {allocation.batch_number || shortId(allocation.batch_id)}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono font-bold">
                      {formatCount(Math.abs(Number(allocation.quantity) || 0))} @{' '}
                      {formatMoney(allocation.unit_price)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setLastDispense(null)}
              aria-label="Dismiss"
              className="shrink-0 rounded-lg p-1 text-emerald-600 transition-colors hover:bg-emerald-100"
            >
              <i className="fa-solid fa-xmark text-sm" aria-hidden />
            </button>
          </div>
        </div>
      )}

      {/* Who it is for */}
      <div className="rounded-xl border border-neutral-200/80 bg-white p-4 shadow-2xs">
        {mode === 'prescription' ? (
          prescription ? (
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-primary">
                    {prescription.prescription_no}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      prescription.is_partially_dispensed
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-neutral-100 text-neutral-600'
                    }`}
                  >
                    {prescription.is_partially_dispensed ? 'Partially Dispensed' : prescription.status}
                  </span>
                </div>
                {(prescription.patient_allergies ||
                  (prescription.allergy_alerts && prescription.allergy_alerts.length > 0)) && (
                  <div className="mt-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    <p className="font-bold flex items-center gap-1.5">
                      <i className="fa-solid fa-triangle-exclamation text-rose-600" aria-hidden />
                      Allergy Alert: {prescription.patient_allergies}
                    </p>
                    {prescription.allergy_alerts && prescription.allergy_alerts.length > 0 && (
                      <p className="mt-0.5 font-semibold text-rose-700">
                        Matches prescribed medicine(s): {prescription.allergy_alerts.join(', ')}
                      </p>
                    )}
                  </div>
                )}
                <p className="mt-1 text-sm font-bold text-neutral-900">
                  {prescription.patient_name || 'Patient'}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {[
                    prescription.doctor_name,
                    formatDate(prescription.prescribed_on),
                    prescription.diagnosis,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={clearPrescription}
                className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Load a different one
              </button>
            </div>
          ) : (
            <FormField
              label="Prescription"
              required
              htmlFor="rx-search"
              hint="Search by prescription number or patient name"
            >
              <div className="relative">
                <i
                  className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400"
                  aria-hidden
                />
                <input
                  id="rx-search"
                  type="text"
                  value={rxQuery}
                  onChange={(e) => setRxQuery(e.target.value)}
                  placeholder="RX-2026-0001 or patient name..."
                  autoComplete="off"
                  className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-8 pr-8 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                {(rxSearching || rxLoading) && (
                  <i
                    className="fa-solid fa-circle-notch fa-spin absolute right-3 top-1/2 -translate-y-1/2 text-xs text-primary"
                    aria-hidden
                  />
                )}
              </div>

              {rxResults.length > 0 && (
                <ul className="mt-2 max-h-56 divide-y divide-neutral-100 overflow-y-auto rounded-lg border border-neutral-200">
                  {rxResults.map((result) => (
                    <li key={result.id}>
                      <button
                        type="button"
                        onClick={() => void selectPrescription(result)}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-primary-50"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold text-neutral-900">
                            {result.prescription_no}
                            <span className="ml-2 font-normal text-neutral-600">
                              {result.patient_name || ''}
                            </span>
                          </span>
                          <span className="block truncate text-[11px] text-neutral-500">
                            {[result.doctor_name, formatDate(result.prescribed_on)]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-600">
                          {result.status}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </FormField>
          )
        ) : (
          <div className="space-y-2.5">
            <FormField
              label="Patient"
              required
              htmlFor="dispense-patient"
              hint="Counter sales are still recorded against a patient"
            >
              <PatientPicker inputId="dispense-patient" value={patient} onChange={setPatient} />
            </FormField>
            {patient?.allergies && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                <p className="font-bold flex items-center gap-1.5">
                  <i className="fa-solid fa-triangle-exclamation text-rose-600" aria-hidden />
                  Allergy Alert: {patient.allergies}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* What is going out */}
      <div className="rounded-xl border border-neutral-200/80 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-4 py-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-neutral-900">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
              Items to Dispense
            </h2>
            <p className="text-xs font-medium text-neutral-600">
              {itemsLoading
                ? 'Loading the shelf...'
                : `${formatCount(items.length)} items available · stock shown per item`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLines((current) => [...current, newLine()])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            <i className="fa-solid fa-plus text-[11px]" aria-hidden />
            Add Line
          </button>
        </div>

        {lines.length === 0 ? (
          <EmptyState
            icon="fa-pills"
            title="Nothing on this dispense yet"
            description="Add a line, or load a prescription to pull its outstanding medicines in."
            compact
          />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {lines.map((line, index) => {
              const item = itemById(line.item_id);
              const available = Number(item?.total_quantity) || 0;
              const wanted = toNumber(line.quantity);
              const short = Boolean(item) && wanted > available;

              return (
                <li key={line.key} className="px-4 py-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-400">
                      Line {index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeLine(line.key)}
                      aria-label={`Remove line ${index + 1}`}
                      className="rounded-lg p-1 text-neutral-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <i className="fa-solid fa-trash text-[11px]" aria-hidden />
                    </button>
                  </div>

                  {line.prescribedAs && (
                    <p className="mb-2 rounded-lg bg-neutral-50 px-2.5 py-1.5 text-[11px] text-neutral-600">
                      <i className="fa-solid fa-file-prescription mr-1.5 text-[10px]" aria-hidden />
                      <span className="font-semibold text-neutral-800">{line.prescribedAs}</span>
                      {line.instructions ? ` · ${line.instructions}` : ''}
                      {!line.item_id && (
                        <span className="ml-1.5 font-semibold text-amber-700">
                          -- pick the matching item
                        </span>
                      )}
                    </p>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <ItemPicker
                        items={items}
                        value={line.item_id}
                        onChange={(itemId) => updateLine(line.key, { item_id: itemId })}
                        disabled={submitting}
                      />
                    </div>
                    <div className="w-full sm:w-36">
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={line.quantity}
                        onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                        disabled={submitting}
                        placeholder="Qty"
                        aria-label={`Quantity for line ${index + 1}`}
                        className={`w-full rounded-lg border px-3 py-2 text-sm font-semibold transition-all focus:outline-none focus:ring-2 ${
                          short
                            ? 'border-rose-300 bg-rose-50 text-rose-700 focus:ring-rose-500/20'
                            : 'border-neutral-300 bg-white text-neutral-800 focus:border-primary focus:ring-primary/20'
                        }`}
                      />
                      {item && (
                        <p
                          className={`mt-1 text-[11px] font-semibold ${
                            short ? 'text-rose-600' : 'text-neutral-500'
                          }`}
                        >
                          {short ? (
                            <>
                              <i
                                className="fa-solid fa-triangle-exclamation mr-1 text-[10px]"
                                aria-hidden
                              />
                              Only {formatCount(available)} {item.unit} in stock
                            </>
                          ) : (
                            `${formatCount(available)} ${item.unit} available`
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Lines ready" value={formatCount(filledLines.length)} icon="fa-list-check" />
        <StatTile
          label="Units going out"
          value={formatCount(totals.units)}
          icon="fa-boxes-packing"
          accentClass="bg-sky-50 text-sky-600"
        />
        <StatTile
          label="Short on stock"
          value={formatCount(totals.shortLines)}
          icon="fa-triangle-exclamation"
          accentClass={
            totals.shortLines > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
          }
          hint={totals.shortLines > 0 ? 'The server will reject these' : 'All lines look covered'}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white px-4 py-3 shadow-2xs">
        <p className="text-xs text-neutral-600">
          Stock is issued first-expiry-first-out. If any line is short, nothing is dispensed.
        </p>
        <button
          type="button"
          onClick={() => void handleDispense()}
          disabled={submitting || filledLines.length === 0 || totals.shortLines > 0}
          title={totals.shortLines > 0 ? 'Fix short-stock lines before dispensing' : undefined}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          <i
            className={`fa-solid ${submitting ? 'fa-circle-notch fa-spin' : 'fa-prescription-bottle-medical'} text-xs`}
            aria-hidden
          />
          {submitting ? 'Dispensing...' : 'Dispense'}
        </button>
      </div>
    </div>
  );
}
