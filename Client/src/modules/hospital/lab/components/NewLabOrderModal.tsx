/** New lab order: patient, tests and priority. Its bill is made with it. */
import { useState } from 'react';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
import FormField from '@shared/components/ui/FormField';
import { Form } from '@shared/components/ui/FormLayout';
import { Input } from '@shared/components/ui/Input';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import { useFormValidation } from '@shared/validation/useFormValidation';
import type { HmsLabOrder, HmsLabPriority, HmsPatient } from '@hospital/types';
import DoctorSelect from '@hospital/shared/components/selects/DoctorSelect';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import { useDefaultOwnDoctor } from '@hospital/shared/hooks/useDefaultOwnDoctor';
import { labOrderSchema } from '@hospital/shared/validation/schemas';
import { useLabTests } from '../useLabTests';
import { LAB_PRIORITIES, errorMessage, formatMoney, priorityMeta, toNumber } from './labFormat';
import LabTestPicker from './LabTestPicker';

export interface NewLabOrderModalProps {
  onClose: () => void;
  onCreated: (order: HmsLabOrder) => void;
}

export default function NewLabOrderModal({ onClose, onCreated }: NewLabOrderModalProps) {
  const { byId } = useLabTests();
  const [clientRef] = useState(() => crypto.randomUUID());
  const [patient, setPatient] = useState<HmsPatient | null>(null);
  const [doctorId, setDoctorId] = useState('');
  const [priority, setPriority] = useState<HmsLabPriority>('routine');
  const [testIds, setTestIds] = useState<string[]>([]);
  const [discount, setDiscount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useDefaultOwnDoctor(true, (ownDoctorId) => setDoctorId((current) => current || ownDoctorId));

  const sum = testIds.reduce((total, id) => total + toNumber(byId.get(id)?.price), 0);
  const total = Math.round(sum - (sum * toNumber(discount)) / 100);

  const validation = useFormValidation(labOrderSchema, {
    'lab-order-patient': patient?.id ?? '',
    'lab-order-tests': testIds.length ? 'yes' : '',
    'lab-order-discount': discount,
  });

  const save = async () => {
    if (saving || !validation.validate() || !patient) return;
    setSaving(true);
    try {
      const order = await hospitalLabApi.createOrder({
        client_ref: clientRef,
        patient_id: patient.id,
        doctor_id: doctorId || null,
        priority,
        notes,
        discount_percent: toNumber(discount),
        test_ids: testIds,
      });
      toast.success(`Order ${order.order_no} made${order.bill ? ` with bill ${order.bill.invoice_no}` : ''}`);
      onCreated(order);
    } catch (err) {
      toast.error(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="New lab order"
      icon="fa-solid fa-vials"
      size="xl"
      disableDismiss={saving}
      closeOnBackdrop={false}
      footer={
        <FormActions
          formId="lab-order-form"
          submitLabel="Order and bill"
          onCancel={onClose}
          saving={saving}
          summary={
            <>
              To pay <strong className="text-sm tabular-nums text-neutral-900">{formatMoney(total)}</strong>
              {testIds.length > 0 && ` for ${testIds.length} ${testIds.length === 1 ? 'item' : 'items'}`}
            </>
          }
        />
      }
    >
      <Form unstyled errors={validation.errors} id="lab-order-form" onSubmit={() => void save()} className="space-y-3">
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          <FormField label="Patient" required htmlFor="lab-order-patient">
            <PatientPicker inputId="lab-order-patient" value={patient} onChange={setPatient} disabled={saving} />
          </FormField>
          <FormField label="Doctor" htmlFor="lab-order-doctor">
            <DoctorSelect id="lab-order-doctor" value={doctorId} onChange={setDoctorId} disabled={saving} emptyLabel="Not specified" />
          </FormField>
          <FormField label="Priority" className="sm:col-span-2">
            <div className="flex flex-wrap gap-2">
              {[...LAB_PRIORITIES].reverse().map((value) => {
                const meta = priorityMeta(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={priority === value}
                    onClick={() => setPriority(value)}
                    disabled={saving}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${
                      priority === value
                        ? `${meta.chipClass} ring-2 ring-primary/20`
                        : 'border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    <i className={`fa-solid ${meta.icon} text-[10px]`} aria-hidden />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </FormField>
          <FormField label="Tests" required htmlFor="lab-order-tests" className="sm:col-span-2">
            <LabTestPicker id="lab-order-tests" value={testIds} onChange={setTestIds} disabled={saving} browse />
          </FormField>
          <FormField label="Discount" htmlFor="lab-order-discount">
            <Input id="lab-order-discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" trailing="%" disabled={saving} />
          </FormField>
          <FormField label="Notes" htmlFor="lab-order-notes">
            <Input id="lab-order-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Fasting, on blood thinners" disabled={saving} />
          </FormField>
        </div>
      </Form>
    </Modal>
  );
}
