/** Send stock back to a supplier. It leaves the shelf and comes off what is owed. */
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Form, FormField, FormGrid, Input, Modal } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsPurchase } from '@hospital/types';
import { errorMessage, formatCount, formatDate, formatMoney, toNumber } from '../components/pharmacyFormat';
import { refreshAfterPurchase } from './supplierQueries';
import SupplierSelect from './SupplierSelect';

export interface ReturnBatch {
  id: string;
  name: string;
  batch_number: string;
  expiry_date: string | null;
  quantity_on_hand: number;
  cost_price: number;
}

export default function PurchaseReturnModal({
  batches,
  initialSupplierId = '',
  billNo,
  returnAll = false,
  onClose,
  onSaved,
}: {
  batches: ReturnBatch[];
  initialSupplierId?: string;
  billNo?: string;
  /** Start with the whole of every batch, as for expired stock. */
  returnAll?: boolean;
  onClose: () => void;
  onSaved: (purchase: HmsPurchase) => void;
}) {
  const client = useQueryClient();
  const [supplierId, setSupplierId] = useState(initialSupplierId);
  const [notes, setNotes] = useState('');
  const [quantities, setQuantities] = useState(() => batches.map((batch) => (returnAll ? String(toNumber(batch.quantity_on_hand)) : '')));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [clientRef] = useState(() => crypto.randomUUID());
  const value = batches.reduce((sum, batch, index) => sum + toNumber(quantities[index]) * toNumber(batch.cost_price), 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const items = batches.map((batch, index) => ({ batch_id: batch.id, quantity: toNumber(quantities[index]) })).filter((line) => line.quantity > 0);
    if (!supplierId) return setProblem('Choose the supplier');
    if (items.length === 0) return setProblem('Enter how many are going back');
    setSaving(true);
    try {
      const saved = await hospitalPharmacyApi.savePurchase({ client_ref: clientRef, kind: 'return', supplier_id: supplierId, bill_no: billNo, notes, items });
      toast.success(`Return ${saved.purchase_no} saved. ${formatMoney(saved.grand_total)} is taken off what you owe.`);
      refreshAfterPurchase(client);
      onSaved(saved);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Return to supplier"
      subtitle="Makes a debit note and takes the stock off the shelf"
      icon="fa-solid fa-truck-arrow-right"
      size="lg"
      disableDismiss={saving}
      footer={<FormActions formId="purchase-return-form" submitLabel="Save return" onCancel={onClose} saving={saving} summary={<>Value before tax: <strong>{formatMoney(value)}</strong></>} />}
    >
      <Form id="purchase-return-form" onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Supplier" required><SupplierSelect aria-label="Supplier" value={supplierId} onChange={setSupplierId} /></FormField>
          <FormField label="Reason" htmlFor="return-notes">
            <Input id="return-notes" maxLength={200} placeholder="Expired, damaged, wrong item..." value={notes} onChange={(event) => setNotes(event.target.value)} />
          </FormField>
        </FormGrid>
        <ul className="mt-3 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
          {batches.map((batch, index) => (
            <li key={batch.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-neutral-900">{batch.name}</p>
                <p className="text-[11px] text-neutral-500">
                  Batch {batch.batch_number}, exp {formatDate(batch.expiry_date, 'MM/yy', '--')}, {formatCount(batch.quantity_on_hand)} in stock
                </p>
              </div>
              <Input
                type="number"
                min={0}
                max={toNumber(batch.quantity_on_hand)}
                step="any"
                className="w-24! text-right"
                aria-label={`Quantity of ${batch.name}, batch ${batch.batch_number}`}
                value={quantities[index]}
                onChange={(event) => setQuantities((current) => current.map((quantity, at) => (at === index ? event.target.value : quantity)))}
              />
            </li>
          ))}
        </ul>
      </Form>
    </Modal>
  );
}
