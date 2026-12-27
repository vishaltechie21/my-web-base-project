import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Checkbox, Form, FormField, FormGrid, Input, Modal } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsSupplier } from '@hospital/types';
import { errorMessage } from '../components/pharmacyFormat';
import { SUPPLIERS_KEY } from './supplierQueries';

const text = (value: unknown) => (value === null || value === undefined ? '' : String(value));

export default function SupplierFormModal({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: HmsSupplier | null;
  onClose: () => void;
  onSaved: (supplier: HmsSupplier) => void;
}) {
  const client = useQueryClient();
  const [form, setForm] = useState({
    name: text(supplier?.name),
    phone: text(supplier?.phone),
    gstin: text(supplier?.gstin),
    drug_license_no: text(supplier?.drug_license_no),
    address: text(supplier?.address),
    credit_days: text(supplier?.credit_days),
    opening_balance: text(supplier?.opening_balance),
    is_active: supplier?.is_active ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const field = (key: Exclude<keyof typeof form, 'is_active'>) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return setProblem('Enter the supplier name');
    setSaving(true);
    try {
      const body = {
        ...form,
        gstin: form.gstin.trim().toUpperCase(),
        credit_days: Number(form.credit_days || 0),
        opening_balance: Number(form.opening_balance || 0),
      };
      const saved = await (supplier ? hospitalPharmacyApi.updateSupplier(supplier.id, body) : hospitalPharmacyApi.createSupplier(body));
      toast.success(`${saved.name} saved`);
      await client.invalidateQueries({ queryKey: SUPPLIERS_KEY });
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
      title={supplier ? 'Edit supplier' : 'New supplier'}
      icon="fa-solid fa-truck"
      disableDismiss={saving}
      footer={<FormActions formId="supplier-form" submitLabel="Save supplier" onCancel={onClose} saving={saving} />}
    >
      <Form id="supplier-form" onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Name" required htmlFor="supplier-name"><Input id="supplier-name" autoFocus maxLength={160} {...field('name')} /></FormField>
          <FormField label="WhatsApp number" htmlFor="supplier-phone"><Input id="supplier-phone" type="tel" maxLength={20} {...field('phone')} /></FormField>
          <FormField label="GSTIN" htmlFor="supplier-gstin"><Input id="supplier-gstin" maxLength={15} className="uppercase" {...field('gstin')} /></FormField>
          <FormField label="Drug licence no." htmlFor="supplier-licence"><Input id="supplier-licence" maxLength={80} {...field('drug_license_no')} /></FormField>
          <FormField label="Address" htmlFor="supplier-address"><Input id="supplier-address" maxLength={300} {...field('address')} /></FormField>
          <FormField label="Credit days" htmlFor="supplier-credit"><Input id="supplier-credit" type="number" min={0} step={1} {...field('credit_days')} /></FormField>
          <FormField label="Already owed" htmlFor="supplier-opening" hint="What you owed before using this screen">
            <Input id="supplier-opening" type="number" step="0.01" prefix="₹" {...field('opening_balance')} />
          </FormField>
          {supplier && (
            <Checkbox label="Still buying from them" checked={form.is_active} onChange={(event) => setForm((current) => ({ ...current, is_active: event.target.checked }))} />
          )}
        </FormGrid>
      </Form>
    </Modal>
  );
}
