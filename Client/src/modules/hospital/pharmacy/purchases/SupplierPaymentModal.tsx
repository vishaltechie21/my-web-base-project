import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsSupplier } from '@hospital/types';
import { errorMessage, formatMoney, todayInputValue, toNumber } from '../components/pharmacyFormat';
import { SUPPLIER_PAYMENT_METHODS } from './supplierPayment';
import { SUPPLIERS_KEY } from './supplierQueries';

export default function SupplierPaymentModal({ supplier, onClose }: { supplier: HmsSupplier; onClose: () => void }) {
  const client = useQueryClient();
  const [amount, setAmount] = useState(supplier.balance > 0 ? String(supplier.balance) : '');
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(todayInputValue());
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (toNumber(amount) <= 0) return setProblem('Enter the amount paid');
    setSaving(true);
    try {
      await hospitalPharmacyApi.paySupplier(supplier.id, { amount: toNumber(amount), payment_method: method, reference_no: reference, paid_on: paidOn });
      toast.success(`${formatMoney(toNumber(amount))} paid to ${supplier.name}`);
      void client.invalidateQueries({ queryKey: SUPPLIERS_KEY });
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
      title={`Payment to ${supplier.name}`}
      subtitle={`You owe ${formatMoney(supplier.balance)}`}
      icon="fa-solid fa-indian-rupee-sign"
      disableDismiss={saving}
      footer={<FormActions formId="supplier-payment-form" submitLabel="Record payment" onCancel={onClose} saving={saving} />}
    >
      <Form id="supplier-payment-form" onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Amount" required htmlFor="supplier-amount">
            <Input id="supplier-amount" autoFocus type="number" min={0} step="0.01" prefix="₹" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </FormField>
          <FormField label="Paid by" htmlFor="supplier-method">
            <Select id="supplier-method" value={method} options={SUPPLIER_PAYMENT_METHODS} onChange={(event) => setMethod(event.target.value)} />
          </FormField>
          <FormField label="Date" htmlFor="supplier-paid-on">
            <Input id="supplier-paid-on" type="date" max={todayInputValue()} value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
          </FormField>
          <FormField label="Reference no." htmlFor="supplier-reference">
            <Input id="supplier-reference" maxLength={80} placeholder="Cheque or UPI number" value={reference} onChange={(event) => setReference(event.target.value)} />
          </FormField>
        </FormGrid>
      </Form>
    </Modal>
  );
}
