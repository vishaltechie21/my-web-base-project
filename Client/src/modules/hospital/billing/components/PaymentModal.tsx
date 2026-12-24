import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import FormField from '@shared/components/ui/FormField';
import { hospitalBillingApi } from '@shared/api/hospitalApi';
import type { HmsInvoice, HmsPayment, HmsPaymentMethod } from '@hospital/types';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  errorMessage,
  formatMoney,
  round2,
  toNumber,
} from './billingFormat';

export type PaymentModalMode = 'payment' | 'refund';

export interface PaymentModalProps {
  open: boolean;
  mode: PaymentModalMode;
  invoice: HmsInvoice;
  onClose: () => void;
  /** Parent re-fetches the invoice so every money figure comes from the server. */
  onSaved: () => Promise<void> | void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-xs sm:text-sm bg-white border border-neutral-300 rounded-lg text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all';
const SELECT_CLASS = `${INPUT_CLASS} cursor-pointer`;

export default function PaymentModal({
  open,
  mode,
  invoice,
  onClose,
  onSaved,
}: PaymentModalProps) {
  const isRefund = mode === 'refund';
  const suggested = round2(isRefund ? invoice.amount_paid : invoice.amount_due);

  const [amount, setAmount] = useState(String(suggested));
  const [method, setMethod] = useState<HmsPaymentMethod>('cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [amountError, setAmountError] = useState<string | null>(null);
  /** Message straight from the server (422 over-payment, 409 conflicts, ...). */
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmount(String(suggested));
    setMethod('cash');
    setReferenceNo('');
    setNotes('');
    setAmountError(null);
    setServerError(null);
  }, [open, suggested]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, saving, onClose]);

  if (!open) return null;

  const parsedAmount = round2(toNumber(amount));
  const ceiling = round2(isRefund ? invoice.amount_paid : invoice.amount_due);
  // Non-blocking: the server is the authority and its 422 message is what we show.
  const overCeiling = parsedAmount > ceiling;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    setServerError(null);
    if (parsedAmount <= 0) {
      setAmountError('Enter an amount greater than zero');
      return;
    }
    setAmountError(null);

    const body: Partial<HmsPayment> = {
      amount: parsedAmount,
      payment_method: method,
      reference_no: referenceNo.trim() || null,
      notes: notes.trim() || null,
    };

    setSaving(true);
    try {
      if (isRefund) {
        await hospitalBillingApi.refund(invoice.id, body);
        toast.success(`Refund of ${formatMoney(parsedAmount)} recorded`);
      } else {
        await hospitalBillingApi.addPayment(invoice.id, body);
        toast.success(`Payment of ${formatMoney(parsedAmount)} recorded`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      const message = errorMessage(err);
      setServerError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const title = isRefund ? 'Record Refund' : 'Record Payment';
  const headerClass = isRefund ? 'bg-purple-600' : 'bg-primary';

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
        aria-labelledby="payment-modal-title"
        className="relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl"
      >
        <div
          className={`flex flex-shrink-0 items-start justify-between gap-3 px-4 py-3.5 text-white sm:px-5 ${headerClass}`}
        >
          <div className="min-w-0">
            <h2 id="payment-modal-title" className="truncate text-base font-bold">
              {title}
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-white/90">
              Invoice {invoice.invoice_no}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={`Close ${title.toLowerCase()} dialog`}
            className="flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/20 disabled:opacity-50"
          >
            <i className="fa-solid fa-xmark" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
            <dl className="grid grid-cols-3 gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-center">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Total
                </dt>
                <dd className="mt-0.5 text-xs font-bold tabular-nums text-neutral-800">
                  {formatMoney(invoice.grand_total)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Paid
                </dt>
                <dd className="mt-0.5 text-xs font-bold tabular-nums text-emerald-700">
                  {formatMoney(invoice.amount_paid)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  Due
                </dt>
                <dd className="mt-0.5 text-xs font-bold tabular-nums text-rose-700">
                  {formatMoney(invoice.amount_due)}
                </dd>
              </div>
            </dl>

            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-error/30 bg-error-light px-3 py-2.5 text-[11px] font-medium leading-relaxed text-error sm:text-xs"
              >
                <i className="fa-solid fa-circle-exclamation mt-0.5 shrink-0" aria-hidden />
                <span>{serverError}</span>
              </div>
            )}

            <FormField
              label={isRefund ? 'Refund amount' : 'Amount received'}
              htmlFor="payment-amount"
              required
              error={amountError}
              hint={
                isRefund
                  ? `Refundable so far ${formatMoney(ceiling)}`
                  : `Outstanding ${formatMoney(ceiling)}`
              }
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-400">
                  ₹
                </span>
                <input
                  id="payment-amount"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className={`${INPUT_CLASS} pl-7 text-right tabular-nums`}
                  autoFocus
                />
              </div>
            </FormField>

            {overCeiling && (
              <p className="flex items-start gap-1.5 text-[11px] font-medium leading-relaxed text-amber-700">
                <i className="fa-solid fa-triangle-exclamation mt-0.5 text-[10px]" aria-hidden />
                <span>
                  That is more than the {isRefund ? 'amount paid' : 'amount due'} of{' '}
                  {formatMoney(ceiling)}. The server will reject it.
                </span>
              </p>
            )}

            <FormField label="Payment method" htmlFor="payment-method" required>
              <select
                id="payment-method"
                value={method}
                onChange={(event) => setMethod(event.target.value as HmsPaymentMethod)}
                className={SELECT_CLASS}
              >
                {PAYMENT_METHODS.map((option) => (
                  <option key={option} value={option}>
                    {PAYMENT_METHOD_LABELS[option]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="Reference no"
              htmlFor="payment-reference"
              hint="Transaction / cheque / approval number"
            >
              <input
                id="payment-reference"
                type="text"
                value={referenceNo}
                onChange={(event) => setReferenceNo(event.target.value)}
                placeholder="Optional"
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField label="Notes" htmlFor="payment-notes">
              <textarea
                id="payment-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Optional"
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <div className="flex flex-shrink-0 items-center justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-5">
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
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-all disabled:opacity-50 ${
                isRefund ? 'bg-purple-600 hover:bg-purple-700' : 'bg-primary hover:bg-primary-dark'
              }`}
            >
              {saving && <i className="fa-solid fa-circle-notch fa-spin text-xs" aria-hidden />}
              <span>{saving ? 'Saving...' : title}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
