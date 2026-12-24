import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import FormField from '@shared/components/ui/FormField';
import EmptyState from '@shared/components/ui/EmptyState';
import { hospitalDoctorApi, hospitalPatientApi, hospitalBillingApi } from '@shared/api/hospitalApi';
import type {
  HmsDoctor,
  HmsEncounterType,
  HmsInvoice,
  HmsInvoiceItemType,
  HmsPatient,
} from '@hospital/types';
import {
  ENCOUNTER_TYPES,
  ENCOUNTER_TYPE_LABELS,
  INVOICE_ITEM_TYPES,
  INVOICE_ITEM_TYPE_LABELS,
  errorMessage,
  formatMoney,
  previewInvoiceTotals,
  previewLineTotals,
  toNumber,
  todayInputValue,
} from './billingFormat';

/**
 * The create payload. Deliberately narrow: `subtotal`, `tax_amount`,
 * `grand_total` are recomputed by the server from the line items and
 * `amount_due` is a generated column, so none of them are ever sent.
 */
interface NewInvoiceLine {
  line_no: number;
  item_type: HmsInvoiceItemType;
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  gst_rate: number;
}

interface BuilderLine {
  key: string;
  item_type: HmsInvoiceItemType;
  description: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  gst_rate: string;
}

export interface InvoiceBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (invoice: HmsInvoice) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-xs sm:text-sm bg-white border border-neutral-300 rounded-lg text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all';
const SELECT_CLASS = `${INPUT_CLASS} cursor-pointer`;
const NUMBER_CLASS = `${INPUT_CLASS} text-right tabular-nums`;

function makeLine(key: string): BuilderLine {
  return {
    key,
    item_type: 'consultation',
    description: '',
    quantity: '1',
    unit_price: '',
    discount_amount: '0',
    gst_rate: '0',
  };
}

export default function InvoiceBuilderModal({
  open,
  onClose,
  onCreated,
}: InvoiceBuilderModalProps) {
  const lineSeq = useRef(1);

  const [patients, setPatients] = useState<HmsPatient[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const [doctors, setDoctors] = useState<HmsDoctor[]>([]);

  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [encounterType, setEncounterType] = useState<HmsEncounterType>('opd');
  const [invoiceDate, setInvoiceDate] = useState(todayInputValue);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [discountMode, setDiscountMode] = useState<'percent' | 'amount'>('amount');
  const [discountValue, setDiscountValue] = useState('0');
  const [roundOff, setRoundOff] = useState('0');
  const [lines, setLines] = useState<BuilderLine[]>([makeLine('line-0')]);

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const resetForm = useCallback(() => {
    lineSeq.current = 1;
    setPatientId('');
    setDoctorId('');
    setEncounterType('opd');
    setInvoiceDate(todayInputValue());
    setDueDate('');
    setNotes('');
    setDiscountMode('amount');
    setDiscountValue('0');
    setRoundOff('0');
    setLines([makeLine('line-0')]);
    setErrors({});
    setPatientSearch('');
  }, []);

  // Close on Escape and lock background scroll while open.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open) resetForm();
  }, [open, resetForm]);

  // Patient lookup, debounced so typing does not hammer the API.
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      const load = async () => {
        setPatientsLoading(true);
        try {
          const result = await hospitalPatientApi.list({
            limit: 50,
            search: patientSearch.trim() || undefined,
          });
          if (active) setPatients(result.data ?? []);
        } catch (err) {
          if (active) setPatients([]);
          toast.error(errorMessage(err));
        } finally {
          if (active) setPatientsLoading(false);
        }
      };
      void load();
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, patientSearch]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      try {
        const result = await hospitalDoctorApi.list({ limit: 100 });
        if (active) setDoctors(result.data ?? []);
      } catch (err) {
        if (active) setDoctors([]);
        toast.error(errorMessage(err));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [open]);

  const totals = useMemo(
    () =>
      previewInvoiceTotals({
        lines: lines.map((line) => ({
          quantity: toNumber(line.quantity),
          unit_price: toNumber(line.unit_price),
          discount_amount: toNumber(line.discount_amount),
          gst_rate: toNumber(line.gst_rate),
        })),
        discountPercent: discountMode === 'percent' ? toNumber(discountValue) : 0,
        discountAmount: discountMode === 'amount' ? toNumber(discountValue) : 0,
        roundOff: toNumber(roundOff),
      }),
    [lines, discountMode, discountValue, roundOff],
  );

  const updateLine = (key: string, patch: Partial<Omit<BuilderLine, 'key'>>) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  };

  const addLine = () => {
    const key = `line-${lineSeq.current}`;
    lineSeq.current += 1;
    setLines((current) => [...current, makeLine(key)]);
  };

  const removeLine = (key: string) => {
    setLines((current) => current.filter((line) => line.key !== key));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!patientId) next.patient = 'Select a patient';
    if (!invoiceDate) next.invoiceDate = 'Invoice date is required';
    if (dueDate && invoiceDate && dueDate < invoiceDate) {
      next.dueDate = 'Due date cannot be before the invoice date';
    }

    const usableLines = lines.filter(
      (line) => line.description.trim() !== '' || toNumber(line.unit_price) > 0,
    );
    if (usableLines.length === 0) {
      next.lines = 'Add at least one line item with a description and a price';
    }
    usableLines.forEach((line, index) => {
      if (!line.description.trim()) {
        next.lines = `Line ${index + 1} needs a description`;
      } else if (toNumber(line.quantity) <= 0) {
        next.lines = `Line ${index + 1} needs a quantity greater than zero`;
      } else if (toNumber(line.unit_price) < 0) {
        next.lines = `Line ${index + 1} cannot have a negative unit price`;
      }
    });

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!validate()) return;

    const items: NewInvoiceLine[] = lines
      .filter((line) => line.description.trim() !== '')
      .map((line, index) => ({
        line_no: index + 1,
        item_type: line.item_type,
        description: line.description.trim(),
        quantity: toNumber(line.quantity),
        unit_price: toNumber(line.unit_price),
        discount_amount: toNumber(line.discount_amount),
        gst_rate: toNumber(line.gst_rate),
      }));

    // Header + items only. No subtotal / tax_amount / grand_total / amount_due:
    // the server recomputes them and returns the authoritative invoice.
    const payload = {
      patient_id: patientId,
      doctor_id: doctorId || null,
      encounter_type: encounterType,
      invoice_date: invoiceDate,
      due_date: dueDate || null,
      discount_percent: discountMode === 'percent' ? toNumber(discountValue) : 0,
      discount_amount: discountMode === 'amount' ? toNumber(discountValue) : 0,
      round_off: toNumber(roundOff),
      notes: notes.trim() || null,
      items,
    };

    setSaving(true);
    try {
      // `createInvoice` is typed against the full invoice row; the create shape
      // is a strict subset of it plus the nested line items.
      const created = await hospitalBillingApi.createInvoice(payload as Partial<HmsInvoice>);
      toast.success(`Invoice ${created.invoice_no} created`);
      onCreated(created);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const selectedPatient = patients.find((patient) => patient.id === patientId) ?? null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-sm"
        onClick={saving ? undefined : onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-builder-title"
        className="relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-h-[90vh] sm:max-w-5xl sm:rounded-2xl"
      >
        <div className="flex flex-shrink-0 items-start justify-between gap-3 border-b border-neutral-200 bg-primary px-4 py-3.5 text-white sm:px-6">
          <div className="min-w-0">
            <h2 id="invoice-builder-title" className="truncate text-base font-bold sm:text-lg">
              New Invoice
            </h2>
            <p className="mt-0.5 text-[11px] text-white/90 sm:text-xs">
              Totals below are a preview -- the server recalculates and returns the final amounts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close invoice builder"
            className="flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/20 disabled:opacity-50"
          >
            <i className="fa-solid fa-xmark" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Header fields */}
            <section className="space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                Invoice details
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <FormField
                  label="Find patient"
                  htmlFor="invoice-patient-search"
                  hint={patientsLoading ? 'Searching...' : 'Search by name, UHID or mobile'}
                >
                  <input
                    id="invoice-patient-search"
                    type="search"
                    value={patientSearch}
                    onChange={(event) => setPatientSearch(event.target.value)}
                    placeholder="Type to search patients"
                    className={INPUT_CLASS}
                  />
                </FormField>

                <FormField label="Patient" htmlFor="invoice-patient" required error={errors.patient}>
                  <select
                    id="invoice-patient"
                    value={patientId}
                    onChange={(event) => setPatientId(event.target.value)}
                    className={SELECT_CLASS}
                  >
                    <option value="">Select a patient</option>
                    {patients.map((patient) => (
                      <option key={patient.id} value={patient.id}>
                        {patient.full_name} ({patient.uhid})
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Doctor" htmlFor="invoice-doctor" hint="Optional">
                  <select
                    id="invoice-doctor"
                    value={doctorId}
                    onChange={(event) => setDoctorId(event.target.value)}
                    className={SELECT_CLASS}
                  >
                    <option value="">No doctor</option>
                    {doctors.map((doctor) => (
                      <option key={doctor.id} value={doctor.id}>
                        {doctor.user?.name || doctor.registration_no || 'Doctor'}
                        {doctor.specialization ? ` -- ${doctor.specialization}` : ''}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Encounter type" htmlFor="invoice-encounter" required>
                  <select
                    id="invoice-encounter"
                    value={encounterType}
                    onChange={(event) =>
                      setEncounterType(event.target.value as HmsEncounterType)
                    }
                    className={SELECT_CLASS}
                  >
                    {ENCOUNTER_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {ENCOUNTER_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  label="Invoice date"
                  htmlFor="invoice-date"
                  required
                  error={errors.invoiceDate}
                >
                  <input
                    id="invoice-date"
                    type="date"
                    value={invoiceDate}
                    onChange={(event) => setInvoiceDate(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </FormField>

                <FormField label="Due date" htmlFor="invoice-due-date" error={errors.dueDate}>
                  <input
                    id="invoice-due-date"
                    type="date"
                    value={dueDate}
                    min={invoiceDate || undefined}
                    onChange={(event) => setDueDate(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </FormField>
              </div>

              {selectedPatient && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-primary-100 bg-primary-50 px-3 py-2 text-[11px] text-neutral-700 sm:text-xs">
                  <span className="font-bold text-neutral-900">{selectedPatient.full_name}</span>
                  <span className="font-mono text-primary">{selectedPatient.uhid}</span>
                  <span>
                    <i className="fa-solid fa-phone mr-1 text-[10px] text-neutral-400" aria-hidden />
                    {selectedPatient.mobile}
                  </span>
                  {selectedPatient.computed_age != null && (
                    <span>{selectedPatient.computed_age} yrs</span>
                  )}
                </div>
              )}
            </section>

            {/* Line items */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Line items
                </h3>
                <button
                  type="button"
                  onClick={addLine}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-primary/30 bg-primary-50 px-2.5 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary-100 sm:text-xs"
                >
                  <i className="fa-solid fa-plus text-[10px]" aria-hidden />
                  Add line
                </button>
              </div>

              {errors.lines && (
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-error" role="alert">
                  <i className="fa-solid fa-circle-exclamation text-[10px]" aria-hidden />
                  {errors.lines}
                </p>
              )}

              <div className="space-y-3">
                {lines.map((line, index) => {
                  const lineTotals = previewLineTotals({
                    quantity: toNumber(line.quantity),
                    unit_price: toNumber(line.unit_price),
                    discount_amount: toNumber(line.discount_amount),
                    gst_rate: toNumber(line.gst_rate),
                  });

                  return (
                    <div
                      key={line.key}
                      className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3 sm:p-3.5"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                          Line {index + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          aria-label={`Remove line ${index + 1}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-error-light hover:text-error"
                        >
                          <i className="fa-solid fa-trash-can text-xs" aria-hidden />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-12">
                        <div className="col-span-2 sm:col-span-2 lg:col-span-3">
                          <FormField label="Type" htmlFor={`${line.key}-type`}>
                            <select
                              id={`${line.key}-type`}
                              value={line.item_type}
                              onChange={(event) =>
                                updateLine(line.key, {
                                  item_type: event.target.value as HmsInvoiceItemType,
                                })
                              }
                              className={SELECT_CLASS}
                            >
                              {INVOICE_ITEM_TYPES.map((type) => (
                                <option key={type} value={type}>
                                  {INVOICE_ITEM_TYPE_LABELS[type]}
                                </option>
                              ))}
                            </select>
                          </FormField>
                        </div>

                        <div className="col-span-2 sm:col-span-2 lg:col-span-4">
                          <FormField label="Description" htmlFor={`${line.key}-description`} required>
                            <input
                              id={`${line.key}-description`}
                              type="text"
                              value={line.description}
                              onChange={(event) =>
                                updateLine(line.key, { description: event.target.value })
                              }
                              placeholder="e.g. Consultation -- Dr. Rao"
                              className={INPUT_CLASS}
                            />
                          </FormField>
                        </div>

                        <div className="lg:col-span-1">
                          <FormField label="Qty" htmlFor={`${line.key}-quantity`}>
                            <input
                              id={`${line.key}-quantity`}
                              type="number"
                              min={0}
                              step="any"
                              inputMode="decimal"
                              value={line.quantity}
                              onChange={(event) =>
                                updateLine(line.key, { quantity: event.target.value })
                              }
                              className={NUMBER_CLASS}
                            />
                          </FormField>
                        </div>

                        <div className="lg:col-span-2">
                          <FormField label="Unit price" htmlFor={`${line.key}-unit-price`}>
                            <input
                              id={`${line.key}-unit-price`}
                              type="number"
                              min={0}
                              step="0.01"
                              inputMode="decimal"
                              value={line.unit_price}
                              onChange={(event) =>
                                updateLine(line.key, { unit_price: event.target.value })
                              }
                              placeholder="0.00"
                              className={NUMBER_CLASS}
                            />
                          </FormField>
                        </div>

                        <div className="lg:col-span-1">
                          <FormField label="Discount" htmlFor={`${line.key}-discount`}>
                            <input
                              id={`${line.key}-discount`}
                              type="number"
                              min={0}
                              step="0.01"
                              inputMode="decimal"
                              value={line.discount_amount}
                              onChange={(event) =>
                                updateLine(line.key, { discount_amount: event.target.value })
                              }
                              className={NUMBER_CLASS}
                            />
                          </FormField>
                        </div>

                        <div className="lg:col-span-1">
                          <FormField label="GST %" htmlFor={`${line.key}-gst`}>
                            <input
                              id={`${line.key}-gst`}
                              type="number"
                              min={0}
                              max={100}
                              step="0.01"
                              inputMode="decimal"
                              value={line.gst_rate}
                              onChange={(event) =>
                                updateLine(line.key, { gst_rate: event.target.value })
                              }
                              className={NUMBER_CLASS}
                            />
                          </FormField>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 border-t border-neutral-200 pt-2 text-[11px] text-neutral-500 sm:text-xs">
                        <span>
                          Taxable{' '}
                          <span className="font-semibold tabular-nums text-neutral-700">
                            {formatMoney(lineTotals.taxable)}
                          </span>
                        </span>
                        <span>
                          Tax{' '}
                          <span className="font-semibold tabular-nums text-neutral-700">
                            {formatMoney(lineTotals.tax)}
                          </span>
                        </span>
                        <span className="font-bold text-neutral-900">
                          Line total{' '}
                          <span className="tabular-nums">{formatMoney(lineTotals.total)}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {lines.length === 0 && (
                <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50/60">
                  <EmptyState
                    compact
                    icon="fa-list-ul"
                    title="No line items yet"
                    description="An invoice needs at least one charge before it can be saved."
                    actionLabel="Add line"
                    onAction={addLine}
                  />
                </div>
              )}
            </section>

            {/* Invoice-level adjustments + preview */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Adjustments
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Discount type" htmlFor="invoice-discount-mode">
                    <select
                      id="invoice-discount-mode"
                      value={discountMode}
                      onChange={(event) =>
                        setDiscountMode(event.target.value === 'percent' ? 'percent' : 'amount')
                      }
                      className={SELECT_CLASS}
                    >
                      <option value="amount">Flat amount (₹)</option>
                      <option value="percent">Percent of subtotal (%)</option>
                    </select>
                  </FormField>

                  <FormField
                    label={discountMode === 'percent' ? 'Discount %' : 'Discount ₹'}
                    htmlFor="invoice-discount-value"
                  >
                    <input
                      id="invoice-discount-value"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      value={discountValue}
                      onChange={(event) => setDiscountValue(event.target.value)}
                      className={NUMBER_CLASS}
                    />
                  </FormField>

                  <FormField label="Round off" htmlFor="invoice-round-off" hint="May be negative">
                    <input
                      id="invoice-round-off"
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      value={roundOff}
                      onChange={(event) => setRoundOff(event.target.value)}
                      className={NUMBER_CLASS}
                    />
                  </FormField>
                </div>

                <FormField label="Notes" htmlFor="invoice-notes">
                  <textarea
                    id="invoice-notes"
                    rows={3}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Anything that should appear on the invoice"
                    className={INPUT_CLASS}
                  />
                </FormField>
              </div>

              <div className="space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Running total (preview)
                </h3>
                <dl className="space-y-1.5 rounded-xl border border-neutral-200 bg-white p-3.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-neutral-500">Subtotal</dt>
                    <dd className="font-semibold tabular-nums text-neutral-800">
                      {formatMoney(totals.subtotal)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-neutral-500">Invoice discount</dt>
                    <dd className="font-semibold tabular-nums text-neutral-800">
                      -{formatMoney(totals.discount)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-neutral-500">Tax</dt>
                    <dd className="font-semibold tabular-nums text-neutral-800">
                      {formatMoney(totals.tax)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-neutral-500">Round off</dt>
                    <dd className="font-semibold tabular-nums text-neutral-800">
                      {formatMoney(totals.roundOff)}
                    </dd>
                  </div>
                  <div className="mt-1 flex items-center justify-between border-t border-neutral-200 pt-2">
                    <dt className="text-sm font-bold text-neutral-900">Grand total</dt>
                    <dd className="text-base font-bold tabular-nums text-primary">
                      {formatMoney(totals.grandTotal)}
                    </dd>
                  </div>
                </dl>
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-400">
                  <i className="fa-solid fa-circle-info mt-0.5 text-[10px]" aria-hidden />
                  <span>
                    Preview only. The server recomputes the subtotal, tax and grand total from the
                    line items when the invoice is saved.
                  </span>
                </p>
              </div>
            </section>
          </div>

          <div className="flex flex-shrink-0 flex-col gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="text-xs text-neutral-500">
              Grand total (preview){' '}
              <strong className="tabular-nums text-neutral-900">
                {formatMoney(totals.grandTotal)}
              </strong>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-200/70 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-all hover:bg-primary-dark disabled:opacity-50"
              >
                {saving && <i className="fa-solid fa-circle-notch fa-spin text-xs" aria-hidden />}
                <span>{saving ? 'Saving...' : 'Create invoice'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
