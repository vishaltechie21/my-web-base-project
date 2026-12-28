/** Correct what is on the shelf, with the reason on record. */
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryBatch } from '@hospital/types';
import { stockChanged } from '../counter/useCounterCatalog';
import { errorMessage, formatCount, toNumber } from './pharmacyFormat';

const REASONS = [
  { value: 'Stock count', label: 'Stock count does not match' },
  { value: 'Damaged', label: 'Damaged or broken' },
  { value: 'Expired', label: 'Expired, thrown away' },
  { value: 'Opening stock', label: 'Opening stock added' },
  { value: 'Customer return', label: 'Returned by a customer' },
];
/** These bring stock in; the others take it out. A stock count sets it. */
const ADDS = ['Opening stock', 'Customer return'];

export default function StockAdjustModal({
  batch,
  itemName,
  unit,
  onClose,
  onSaved,
}: {
  batch: HmsInventoryBatch;
  itemName: string;
  unit: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const client = useQueryClient();
  const onHand = toNumber(batch.quantity_on_hand);
  const isExpired = batch.status === 'expired';
  const [reason, setReason] = useState(isExpired ? 'Expired' : 'Stock count');
  const [quantity, setQuantity] = useState(isExpired ? String(onHand) : '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const isCount = reason === 'Stock count';
  const entered = toNumber(quantity);
  const change = isCount ? entered - onHand : ADDS.includes(reason) ? entered : -entered;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (quantity.trim() === '' || entered < 0 || (!isCount && entered === 0)) return setProblem('Enter the quantity');
    if (change === 0) return setProblem('The count matches, so there is nothing to change');
    if (onHand + change < 0) return setProblem(`Only ${formatCount(onHand)} ${unit} are in this batch`);
    setSaving(true);
    try {
      await hospitalPharmacyApi.adjustStock({
        batch_id: batch.id,
        quantity: change,
        notes: [reason, note.trim()].filter(Boolean).join(': '),
        is_expired: reason === 'Expired',
      });
      toast.success(`${itemName}: stock is now ${formatCount(onHand + change)} ${unit}`);
      stockChanged(client);
      onSaved();
      onClose();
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
      title="Adjust stock"
      subtitle={`${itemName}, batch ${batch.batch_number}: ${formatCount(onHand)} ${unit} on record`}
      icon="fa-solid fa-sliders"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="stock-adjust-form"
          submitLabel="Save"
          onCancel={onClose}
          saving={saving}
          summary={quantity !== '' && <>Stock after this: <strong>{formatCount(Math.max(0, onHand + change))} {unit}</strong></>}
        />
      }
    >
      <Form id="stock-adjust-form" onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Reason" required>
            <Select
              value={reason}
              options={REASONS}
              onChange={(event) => {
                setReason(event.target.value);
                setQuantity(event.target.value === 'Expired' ? String(onHand) : '');
                setProblem(null);
              }}
            />
          </FormField>
          <FormField label={isCount ? 'Counted on the shelf' : ADDS.includes(reason) ? 'Quantity added' : 'Quantity removed'} required>
            <Input type="number" min={0} step="any" inputMode="decimal" trailing={unit} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </FormField>
          <FormField label="Note">
            <Input value={note} maxLength={200} placeholder="Optional" onChange={(event) => setNote(event.target.value)} />
          </FormField>
        </FormGrid>
      </Form>
    </Modal>
  );
}
