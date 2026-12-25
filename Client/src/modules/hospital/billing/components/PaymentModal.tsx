import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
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

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={title}
      subtitle={`Invoice ${invoice.invoice_no}`}
      icon="fa-solid fa-indian-rupee-sign"
      size="md"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="payment-form"
          submitLabel={title}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <form id="payment-form" onSubmit={handleSubmit} className="space-y-3">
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
      </form>
    </Modal>
  );
}
