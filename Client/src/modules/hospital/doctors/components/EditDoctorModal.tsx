import { useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import type { HmsDoctor } from '@hospital/types';
import ClinicalProfileFields from './ClinicalProfileFields';
import { clinicalFormFromDoctor, clinicalFormToPayload } from './clinicalProfileForm';
import { doctorIdentity } from './doctorFormat';
import { Form } from '@shared/components/ui/FormLayout';

/** Edits a doctor's clinical profile without leaving the screen that asked. */
export default function EditDoctorModal({
  doctor,
  onClose,
  onSaved,
}: {
  doctor: HmsDoctor;
  onClose: () => void;
  onSaved: (doctor: HmsDoctor) => void;
}) {
  const [form, setForm] = useState(() => clinicalFormFromDoctor(doctor));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const result = clinicalFormToPayload(form);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setSaving(true);
    try {
      const saved = await hospitalDoctorApi.update(doctor.id, result.payload);
      toast.success('Clinical profile updated');
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Edit ${doctorIdentity(doctor).name}`}
      icon="fa-solid fa-user-doctor"
      size="lg"
      disableDismiss={saving}
      closeOnBackdrop={false}
      footer={
        <FormActions
          formId="edit-doctor-form"
          submitLabel="Save changes"
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form unstyled id="edit-doctor-form" onSubmit={handleSubmit}>
        <ClinicalProfileFields
          value={form}
          onChange={setForm}
          idPrefix="edit-doctor"
          disabled={saving}
        />
      </Form>
    </Modal>
  );
}
