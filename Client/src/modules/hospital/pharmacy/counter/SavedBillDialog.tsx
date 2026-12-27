/** After a bill is saved: change to give back, print, send, start the next one. */
import { useEffect } from 'react';
import { toast } from 'react-toastify';
import { usePermissions } from '@core/auth/permissions-context';
import { Button, Checkbox, Modal, WhatsAppButton } from '@shared/components/ui';
import { printReceipt, usePrintFormat } from '@shared/print';
import type { HmsInvoice } from '@hospital/types';
import { errorMessage, formatMoney } from '../components/pharmacyFormat';
import { billMessage, toReceipt } from './billText';

export default function SavedBillDialog({
  invoice,
  change,
  autoPrint,
  onAutoPrint,
  onClose,
}: {
  invoice: HmsInvoice;
  /** Cash to hand back. */
  change: number;
  autoPrint: boolean;
  onAutoPrint: (on: boolean) => void;
  onClose: () => void;
}) {
  const format = usePrintFormat('hospital_receipt');
  const canOpenInvoice = usePermissions().hasPermission('access_hospital_billing');
  const print = () => {
    printReceipt(format, toReceipt(invoice, format)).catch((err: unknown) => toast.error(errorMessage(err)));
  };

  useEffect(() => {
    if (autoPrint) print();
    // Once per saved bill, not again when a setting changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice.id]);

  return (
    <Modal isOpen onClose={onClose} title={`Bill ${invoice.invoice_no} saved`} icon="fa-solid fa-circle-check" size="sm">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg bg-neutral-50 p-3">
            <p className="text-xs text-neutral-500">{invoice.amount_due > 0 ? 'Pending' : 'Paid'}</p>
            <p className="text-xl font-bold tabular-nums text-neutral-900">
              {formatMoney(invoice.amount_due > 0 ? invoice.amount_due : invoice.amount_paid)}
            </p>
          </div>
          <div className="rounded-lg bg-primary-50 p-3">
            <p className="text-xs text-neutral-500">Give back</p>
            <p className="text-xl font-bold tabular-nums text-primary-800">{formatMoney(change)}</p>
          </div>
        </div>
        <Button autoFocus fullWidth size="lg" icon="fa-solid fa-plus" onClick={onClose}>
          Next bill (Enter)
        </Button>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="secondary" size="sm" icon="fa-solid fa-print" onClick={print}>Print receipt</Button>
          <WhatsAppButton phone={invoice.patient_mobile} message={() => billMessage(invoice, format.name)} />
          {canOpenInvoice && (
            <Button variant="secondary" size="sm" icon="fa-solid fa-file-invoice" to={`/hospital/billing/invoices/${invoice.id}`}>Full invoice</Button>
          )}
        </div>
        <Checkbox label="Print every bill by itself" checked={autoPrint} onChange={(event) => onAutoPrint(event.target.checked)} />
      </div>
    </Modal>
  );
}
