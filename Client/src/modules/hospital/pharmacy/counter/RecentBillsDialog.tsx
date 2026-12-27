/** The latest counter bills: print again, send, or cancel a wrong one. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { usePermissions } from '@core/auth/permissions-context';
import { Button, ConfirmDialog, EmptyState, FormField, Input, Modal, WhatsAppButton } from '@shared/components/ui';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import { printReceipt, usePrintFormat } from '@shared/print';
import type { HmsInvoice } from '@hospital/types';
import InvoiceStatusBadge from '@hospital/billing/components/InvoiceStatusBadge';
import { errorMessage, formatDateTime, formatMoney } from '../components/pharmacyFormat';
import { billMessage, toReceipt } from './billText';
import { CATALOG_KEY } from './useCounterCatalog';

const SALES_KEY = ['hms-counter-sales'];

export default function RecentBillsDialog({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const format = usePrintFormat('hospital_receipt');
  const canCancel = usePermissions().hasPermission('adjust_hospital_stock');
  const [search, setSearch] = useState('');
  const [cancelling, setCancelling] = useState<HmsInvoice | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const sales = useQuery({
    queryKey: [...SALES_KEY, search.trim()],
    queryFn: () => hospitalPharmacyApi.counterSales({ limit: 20, search: search.trim() }),
    staleTime: 0,
  });
  const rows = sales.data?.data ?? [];

  const print = async (id: string) => {
    try {
      await printReceipt(format, toReceipt(await hospitalPharmacyApi.counterSale(id), format));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const cancelBill = async () => {
    if (!cancelling) return;
    setBusy(true);
    try {
      await hospitalPharmacyApi.voidSale(cancelling.id, reason);
      toast.success(`Bill ${cancelling.invoice_no} cancelled. The medicines are back in stock.`);
      setCancelling(null);
      setReason('');
      void client.invalidateQueries({ queryKey: SALES_KEY });
      void client.invalidateQueries({ queryKey: CATALOG_KEY });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal isOpen={!cancelling} onClose={onClose} title="Recent bills" icon="fa-solid fa-clock-rotate-left" size="lg">
        <Input icon="fa-solid fa-magnifying-glass" aria-label="Search by bill number" placeholder="Bill number" value={search} onChange={(event) => setSearch(event.target.value)} />
        {rows.length === 0 ? (
          <EmptyState
            compact
            icon={sales.isError ? 'fa-triangle-exclamation' : 'fa-receipt'}
            title={sales.isPending ? 'Loading bills...' : sales.isError ? 'Bills could not be loaded' : 'No bills found'}
            description={sales.isError ? errorMessage(sales.error) : undefined}
          />
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100">
            {rows.map((bill) => (
              <li key={bill.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-sm font-semibold text-neutral-900">{bill.patient_name || 'Walk-in customer'}</p>
                  <p className="text-[11px] text-neutral-500">{bill.invoice_no} · {formatDateTime(bill.created_at)}</p>
                </div>
                <InvoiceStatusBadge status={bill.payment_status} />
                <span className="text-sm font-bold tabular-nums">{formatMoney(bill.grand_total)}</span>
                <div className="flex gap-1">
                  <Button variant="secondary" size="sm" iconOnly icon="fa-solid fa-print" aria-label={`Print ${bill.invoice_no}`} onClick={() => void print(bill.id)} />
                  <WhatsAppButton iconOnly phone={bill.patient_mobile} label={`Send ${bill.invoice_no} on WhatsApp`} message={() => billMessage(bill, format.name)} />
                  {canCancel && !bill.cancelled_at && (
                    <Button variant="danger-soft" size="sm" iconOnly icon="fa-solid fa-ban" aria-label={`Cancel ${bill.invoice_no}`} onClick={() => setCancelling(bill)} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>
      <ConfirmDialog
        isOpen={cancelling !== null}
        title={`Cancel bill ${cancelling?.invoice_no}?`}
        variant="danger"
        confirmLabel="Cancel bill"
        cancelLabel="Keep bill"
        loading={busy}
        onCancel={() => setCancelling(null)}
        onConfirm={() => void cancelBill()}
        message={
          <div className="space-y-2.5">
            <p>
              The medicines go back into stock
              {cancelling && cancelling.amount_paid > 0 ? ` and ${formatMoney(cancelling.amount_paid)} is recorded as refunded.` : '.'}
            </p>
            <FormField label="Reason" required>
              <Input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Wrong medicine billed" />
            </FormField>
          </div>
        }
      />
    </>
  );
}
