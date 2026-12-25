import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import PageHeader from '@shared/components/ui/PageHeader';
import { EntryPanel } from '@shared/components/workbench';
import EmptyState from '@shared/components/ui/EmptyState';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import Loader from '@shared/components/Loader';
import { hospitalBillingApi } from '@shared/api/hospitalApi';
import type { HmsInvoice, HmsInvoiceItem, HmsPayment } from '@hospital/types';
import InvoiceStatusBadge from '../components/InvoiceStatusBadge';
import PaymentModal, { type PaymentModalMode } from '../components/PaymentModal';
import InvoicePrintStyles, {
  INVOICE_PRINT_ROOT_ID,
  PRINT_HIDE_CLASS,
  PRINT_SHOW_CLASS,
} from '../components/InvoicePrintStyles';
import {
  CLINIC_DETAILS,
  encounterLabel,
  errorMessage,
  formatDate,
  formatDateTime,
  formatMoney,
  itemTypeLabel,
  paymentMethodLabel,
} from '../components/billingFormat';

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [invoice, setInvoice] = useState<HmsInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [paymentMode, setPaymentMode] = useState<PaymentModalMode | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  /** Server message for a refused cancellation (409 when payments exist). */
  const [cancelError, setCancelError] = useState<string | null>(null);

  const loadInvoice = useCallback(async () => {
    if (!id) {
      setLoading(false);
      setLoadError('No invoice id in the URL');
      return;
    }
    setLoading(true);
    try {
      const result = await hospitalBillingApi.getInvoice(id);
      setInvoice(result);
      setLoadError(null);
    } catch (err) {
      const message = errorMessage(err);
      setInvoice(null);
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadInvoice();
  }, [loadInvoice]);

  const handleCancelInvoice = async () => {
    if (!invoice || cancelling) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await hospitalBillingApi.cancelInvoice(invoice.id, cancelReason.trim() || undefined);
      toast.success(`Invoice ${invoice.invoice_no} cancelled`);
      setCancelOpen(false);
      setCancelReason('');
      await loadInvoice();
    } catch (err) {
      // e.g. 409 "Invoice has payments recorded against it" -- show it verbatim.
      const message = errorMessage(err);
      setCancelError(message);
      toast.error(message);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <Loader embedded label="Loading invoice..." />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-3 sm:p-6">
        <PageHeader
          title="Invoice"
          icon="fa-solid fa-file-invoice-dollar"
          breadcrumbs={[
            { label: 'Hospital', href: '/hospital/dashboard' },
            { label: 'Billing' },
            { label: 'Invoice' },
          ]}
        />
        <div className="rounded-xl border border-neutral-200 bg-white">
          <EmptyState
            icon="fa-file-circle-exclamation"
            title="Invoice could not be loaded"
            description={loadError ?? 'This invoice may have been removed.'}
            actionLabel="Back to invoices"
            onAction={() => navigate('/hospital/billing/invoices')}
          />
        </div>
      </div>
    );
  }

  const items: HmsInvoiceItem[] = invoice.items ?? [];
  const payments: HmsPayment[] = invoice.payments ?? [];
  const isCancelled = invoice.payment_status === 'cancelled' || Boolean(invoice.cancelled_at);
  const canRecordPayment = !isCancelled && invoice.amount_due > 0;
  const canRefund = !isCancelled && invoice.amount_paid > 0;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-3 sm:p-6">
      <InvoicePrintStyles />

      <PageHeader
        title={`Invoice ${invoice.invoice_no}`}
        subtitle={`${encounterLabel(invoice.encounter_type)} · ${formatDate(invoice.invoice_date)}`}
        icon="fa-solid fa-file-invoice-dollar"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Billing' },
          { label: 'Invoices', href: '/hospital/billing/invoices' },
          { label: invoice.invoice_no },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/billing/invoices')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary"
            >
              <i className="fa-solid fa-arrow-left text-[11px]" aria-hidden />
              Back
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary"
            >
              <i className="fa-solid fa-print text-[11px]" aria-hidden />
              Print
            </button>
            {canRefund && (
              <button
                type="button"
                onClick={() => setPaymentMode('refund')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-700 transition-colors hover:bg-purple-100"
              >
                <i className="fa-solid fa-rotate-left text-[11px]" aria-hidden />
                Refund
              </button>
            )}
            {!isCancelled && (
              <button
                type="button"
                onClick={() => {
                  setCancelError(null);
                  setCancelOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-error/30 bg-error-light px-3 py-2 text-xs font-semibold text-error transition-colors hover:bg-error/10"
              >
                <i className="fa-solid fa-ban text-[11px]" aria-hidden />
                Cancel Invoice
              </button>
            )}
            <button
              type="button"
              onClick={() => setPaymentMode('payment')}
              disabled={!canRecordPayment}
              title={
                canRecordPayment
                  ? undefined
                  : isCancelled
                    ? 'This invoice is cancelled'
                    : 'Nothing is outstanding on this invoice'
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-40"
            >
              <i className="fa-solid fa-indian-rupee-sign text-[11px]" aria-hidden />
              Record Payment
            </button>
          </>
        }
      />

      <EntryPanel open={paymentMode !== null}>
        <PaymentModal
          open={paymentMode !== null}
          mode={paymentMode ?? 'payment'}
          invoice={invoice}
          onClose={() => setPaymentMode(null)}
          onSaved={loadInvoice}
        />
      </EntryPanel>

      {isCancelled && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-neutral-300 bg-neutral-100 px-3.5 py-3 text-xs text-neutral-700"
        >
          <i className="fa-solid fa-ban mt-0.5 shrink-0 text-neutral-500" aria-hidden />
          <span>
            <strong className="font-bold">This invoice is cancelled.</strong>{' '}
            {invoice.cancelled_at ? `Cancelled on ${formatDateTime(invoice.cancelled_at)}.` : ''}{' '}
            {invoice.cancelled_reason ? `Reason: ${invoice.cancelled_reason}` : ''}
          </span>
        </div>
      )}

      {/* ---- Printable sheet ------------------------------------------------ */}
      <div
        id={INVOICE_PRINT_ROOT_ID}
        className="space-y-5 rounded-xl border border-neutral-200 bg-white p-4 shadow-2xs sm:p-6"
      >
        {/* Clinic masthead */}
        <header className="hms-print-block flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-neutral-900 sm:text-lg">
              {CLINIC_DETAILS.name}
            </h2>
            <p className="hms-print-muted mt-0.5 text-[11px] leading-relaxed text-neutral-500 sm:text-xs">
              {CLINIC_DETAILS.addressLine}
              <br />
              {CLINIC_DETAILS.phone} · {CLINIC_DETAILS.email}
              <br />
              {CLINIC_DETAILS.gstin}
            </p>
          </div>
          <div className="shrink-0 sm:text-right">
            <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400">
              Tax Invoice
            </p>
            <p className="font-mono text-sm font-bold text-primary">{invoice.invoice_no}</p>
            <p className="hms-print-muted mt-0.5 text-[11px] text-neutral-500 sm:text-xs">
              Dated {formatDate(invoice.invoice_date)}
              {invoice.due_date ? ` · Due ${formatDate(invoice.due_date)}` : ''}
            </p>
            <div className="mt-1.5 flex sm:justify-end">
              <InvoiceStatusBadge status={invoice.payment_status} size="md" />
            </div>
          </div>
        </header>

        {/* Patient + encounter */}
        <section className="hms-print-block grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-neutral-200 bg-neutral-50/60 p-3">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Billed to
            </h3>
            <p className="mt-1 text-sm font-bold text-neutral-900">
              {invoice.patient_name || 'Unknown patient'}
            </p>
            <p className="hms-print-muted font-mono text-[11px] text-neutral-500">
              UHID {invoice.patient_uhid || '--'}
            </p>
          </div>

          <div className="rounded-lg border border-neutral-200 bg-neutral-50/60 p-3">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Encounter
            </h3>
            <dl className="mt-1 space-y-0.5 text-[11px] sm:text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="hms-print-muted text-neutral-500">Type</dt>
                <dd className="font-semibold text-neutral-800">
                  {encounterLabel(invoice.encounter_type)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="hms-print-muted text-neutral-500">Doctor</dt>
                <dd className="truncate font-semibold text-neutral-800">
                  {invoice.doctor_name || '--'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="hms-print-muted text-neutral-500">Raised on</dt>
                <dd className="font-semibold text-neutral-800">
                  {formatDate(invoice.created_at)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Line items */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
            Line items
          </h3>

          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300">
              <EmptyState
                compact
                icon="fa-list-ul"
                title="No line items on this invoice"
                description="The invoice was saved without any charges against it."
              />
            </div>
          ) : (
            <>
              {/* Tabular view: desktop and print */}
              <div
                className={`hidden overflow-x-auto rounded-lg border border-neutral-200 md:block ${PRINT_SHOW_CLASS}`}
              >
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                      <th className="px-3 py-2 w-10">#</th>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">Discount</th>
                      <th className="px-3 py-2 text-right">GST %</th>
                      <th className="px-3 py-2 text-right">Tax</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {items.map((item, index) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 text-neutral-400">{item.line_no || index + 1}</td>
                        <td className="px-3 py-2 font-semibold text-neutral-800">
                          {item.description}
                        </td>
                        <td className="hms-print-muted px-3 py-2 text-neutral-500">
                          {itemTypeLabel(item.item_type)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(item.unit_price)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(item.discount_amount)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.gst_rate}%</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(item.tax_amount)}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-neutral-900">
                          {formatMoney(item.line_total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Stacked view: narrow screens only */}
              <ul className={`space-y-2 md:hidden ${PRINT_HIDE_CLASS}`}>
                {items.map((item, index) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-neutral-200 bg-white p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-neutral-800">{item.description}</p>
                        <p className="text-[11px] text-neutral-400">
                          #{item.line_no || index + 1} · {itemTypeLabel(item.item_type)}
                        </p>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-neutral-900">
                        {formatMoney(item.line_total)}
                      </span>
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-neutral-100 pt-2 text-[11px] text-neutral-500">
                      <div className="flex justify-between gap-2">
                        <dt>Qty</dt>
                        <dd className="tabular-nums text-neutral-700">{item.quantity}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Rate</dt>
                        <dd className="tabular-nums text-neutral-700">
                          {formatMoney(item.unit_price)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Discount</dt>
                        <dd className="tabular-nums text-neutral-700">
                          {formatMoney(item.discount_amount)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Tax ({item.gst_rate}%)</dt>
                        <dd className="tabular-nums text-neutral-700">
                          {formatMoney(item.tax_amount)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Totals -- every figure here is the server's */}
        <section className="hms-print-block flex justify-end">
          <dl className="w-full space-y-1.5 rounded-lg border border-neutral-200 bg-neutral-50/60 p-3.5 text-xs sm:max-w-sm sm:text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="hms-print-muted text-neutral-500">Subtotal</dt>
              <dd className="font-semibold tabular-nums text-neutral-800">
                {formatMoney(invoice.subtotal)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="hms-print-muted text-neutral-500">
                Discount
                {invoice.discount_percent > 0 ? ` (${invoice.discount_percent}%)` : ''}
              </dt>
              <dd className="font-semibold tabular-nums text-neutral-800">
                -{formatMoney(invoice.discount_amount)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="hms-print-muted text-neutral-500">Tax</dt>
              <dd className="font-semibold tabular-nums text-neutral-800">
                {formatMoney(invoice.tax_amount)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="hms-print-muted text-neutral-500">Round off</dt>
              <dd className="font-semibold tabular-nums text-neutral-800">
                {formatMoney(invoice.round_off)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-neutral-300 pt-2">
              <dt className="font-bold text-neutral-900">Grand total</dt>
              <dd className="text-base font-bold tabular-nums text-neutral-900">
                {formatMoney(invoice.grand_total)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="hms-print-muted text-neutral-500">Amount paid</dt>
              <dd className="font-semibold tabular-nums text-emerald-700">
                {formatMoney(invoice.amount_paid)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="font-bold text-neutral-900">Amount due</dt>
              <dd
                className={`text-base font-bold tabular-nums ${
                  invoice.amount_due > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {formatMoney(invoice.amount_due)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Payment history */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
            Payment history
          </h3>

          {payments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300">
              <EmptyState
                compact
                icon="fa-receipt"
                title="No payments recorded yet"
                description={
                  canRecordPayment
                    ? 'Use Record Payment to collect against this invoice.'
                    : 'Nothing has been collected against this invoice.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-neutral-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                    <th className="px-3 py-2">Receipt</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Method</th>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-3 py-2">
                        <span className="font-mono text-[11px] font-semibold text-primary">
                          {payment.receipt_no}
                        </span>
                        {payment.is_refund && (
                          <span className="ml-1.5 inline-flex items-center rounded-full bg-purple-50 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">
                            Refund
                          </span>
                        )}
                      </td>
                      <td className="hms-print-muted whitespace-nowrap px-3 py-2 text-neutral-600">
                        {formatDateTime(payment.paid_at)}
                      </td>
                      <td className="px-3 py-2 text-neutral-700">
                        {paymentMethodLabel(payment.payment_method)}
                      </td>
                      <td className="hms-print-muted px-3 py-2 text-neutral-500">
                        {payment.reference_no || '--'}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums ${
                          payment.is_refund ? 'text-purple-700' : 'text-emerald-700'
                        }`}
                      >
                        {payment.is_refund ? '-' : ''}
                        {formatMoney(Math.abs(payment.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {invoice.notes && (
          <section className="hms-print-block rounded-lg border border-neutral-200 bg-neutral-50/60 p-3">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Notes
            </h3>
            <p className="hms-print-muted mt-1 whitespace-pre-line text-[11px] leading-relaxed text-neutral-600 sm:text-xs">
              {invoice.notes}
            </p>
          </section>
        )}

        <p className="hms-print-muted border-t border-neutral-200 pt-3 text-center text-[10px] text-neutral-400">
          This is a computer generated invoice and does not require a signature.
        </p>
      </div>


      <ConfirmDialog
        isOpen={cancelOpen}
        title={`Cancel invoice ${invoice.invoice_no}?`}
        variant="danger"
        confirmLabel={cancelling ? 'Cancelling...' : 'Cancel invoice'}
        cancelLabel="Keep invoice"
        loading={cancelling}
        onCancel={() => {
          if (cancelling) return;
          setCancelOpen(false);
          setCancelError(null);
        }}
        onConfirm={() => void handleCancelInvoice()}
        message={
          <div className="space-y-2.5">
            <p>
              The invoice stays on record but stops counting towards revenue and outstanding. An
              invoice that already has payments against it cannot be cancelled.
            </p>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-neutral-700">
                Reason (optional)
              </span>
              <textarea
                rows={2}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="e.g. Raised against the wrong patient"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
            {cancelError && (
              <p
                role="alert"
                className="flex items-start gap-1.5 rounded-lg border border-error/30 bg-error-light px-2.5 py-2 text-[11px] font-medium leading-relaxed text-error"
              >
                <i className="fa-solid fa-circle-exclamation mt-0.5 shrink-0" aria-hidden />
                <span>{cancelError}</span>
              </p>
            )}
          </div>
        }
      />
    </div>
  );
}
