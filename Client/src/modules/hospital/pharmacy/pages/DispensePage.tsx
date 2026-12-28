/**
 * Hands out what is still outstanding on a prescription and leaves the bill for
 * the billing desk. Sales with payment are made at the Billing Counter.
 *
 * The server dispenses first-expiry-first-out and refuses the whole request
 * when any line is short, so nothing here is marked dispensed optimistically:
 * the screen only changes after the server says it did.
 */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import PageHeader from '@shared/components/ui/PageHeader';
import { Button } from '@shared/components/ui/Button';
import FormField from '@shared/components/ui/FormField';
import EmptyState from '@shared/components/ui/EmptyState';
import {
  hospitalPharmacyApi,
  hospitalPrescriptionApi,
  type DispenseRequest,
} from '@shared/api/hospitalApi';
import type {
  HmsInventoryItem,
  HmsPrescription,
  HmsDispenseResult,
} from '@hospital/types';
import ItemPicker from '@hospital/pharmacy/components/ItemPicker';
import PrescriptionPicker from '@hospital/pharmacy/components/PrescriptionPicker';
import { dispenseBlock, matchPrescribed, pendingMedicines } from '@hospital/pharmacy/counter/cart';
import {
  errorMessage,
  formatCount,
  formatDate,
  formatMoney,
  shortId,
  toNumber,
} from '@hospital/pharmacy/components/pharmacyFormat';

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

export default function DispensePage() {
  const [items, setItems] = useState<HmsInventoryItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);

  const [prescription, setPrescription] = useState<HmsPrescription | null>(null);
  const [lines, setLines] = useState<DispenseLine[]>([newLine()]);

  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [lastDispense, setLastDispense] = useState<HmsDispenseResult | null>(null);

  const loadItems = useCallback(async () => {
    setItemsLoading(true);
    try {
      setItems(await hospitalPharmacyApi.allItems());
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

  const linesFromPrescription = useCallback(
    (source: HmsPrescription): DispenseLine[] => {
      if (dispenseBlock(source)) return [newLine()];
      const pending = pendingMedicines(source).map(({ entry, quantity, prescribedAs, instructions }) =>
        newLine({
          item_id: matchPrescribed(items, entry.drug_name, entry.inventory_item_id)?.id ?? '',
          quantity: quantity > 0 ? String(quantity) : '',
          prescribedAs,
          instructions: instructions || undefined,
        }),
      );
      return pending.length > 0 ? pending : [newLine()];
    },
    [items],
  );

  const selectPrescription = (loaded: HmsPrescription) => {
    setFailure(null);
    setLastDispense(null);
    setPrescription(loaded);
    setLines(linesFromPrescription(loaded));
  };

  const clearPrescription = () => {
    setPrescription(null);
    setLines([newLine()]);
    setFailure(null);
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
    if (!prescription) {
      setFailure('Choose the prescription first.');
      return;
    }

    const body: DispenseRequest = {
      patient_id: prescription.patient_id,
      prescription_id: prescription.id,
      items: filledLines.map((line) => ({
        item_id: line.item_id,
        quantity: toNumber(line.quantity),
      })),
    };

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
      try {
        const refreshed = await hospitalPrescriptionApi.getById(prescription.id);
        setPrescription(refreshed);
        setLines(linesFromPrescription(refreshed));
      } catch {
        // The dispense itself succeeded; a stale prescription view is not worth
        // a second error toast.
        setLines([newLine()]);
      }
    } catch (err) {
      const message = errorMessage(err);
      setFailure(message);
      toast.error(message);
      // Another desk may have dispensed it, or the doctor cancelled it, since it was loaded.
      const latest = await hospitalPrescriptionApi.getById(prescription.id).catch(() => null);
      if (latest && dispenseBlock(latest)) {
        setPrescription(latest);
        setLines(linesFromPrescription(latest));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const blocked = prescription && dispenseBlock(prescription);
  const dispenseAllocations = lastDispense?.allocations ?? [];
  const movementsValue = lastDispense?.total_value ?? 0;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Dispense Medicine"
        subtitle="Hand out medicines on a prescription; the billing desk takes the payment"
        icon="fa-solid fa-prescription-bottle-medical"
        actions={
          <Button variant="secondary" size="sm" icon="fa-solid fa-cash-register" to="/hospital/pharmacy/pos">
            Billing counter
          </Button>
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
        {prescription ? (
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
          <FormField label="Prescription" required htmlFor="rx-search">
            <PrescriptionPicker inputId="rx-search" onPick={selectPrescription} />
          </FormField>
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
            disabled={Boolean(blocked)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <i className="fa-solid fa-plus text-[11px]" aria-hidden />
            Add Line
          </button>
        </div>

        {blocked ? (
          <EmptyState
            icon={prescription.status === 'cancelled' ? 'fa-ban' : 'fa-circle-check'}
            title={blocked.title}
            description={blocked.description}
            compact
          />
        ) : lines.length === 0 ? (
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
                        onChange={(itemId) => {
                          updateLine(line.key, { item_id: itemId });
                          document.getElementById(`quantity-${line.key}`)?.focus();
                        }}
                        disabled={submitting}
                      />
                    </div>
                    <div className="w-full sm:w-36">
                      <input
                        id={`quantity-${line.key}`}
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
          disabled={submitting || Boolean(blocked) || filledLines.length === 0 || totals.shortLines > 0}
          title={blocked ? blocked.title : totals.shortLines > 0 ? 'Fix short-stock lines before dispensing' : undefined}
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
