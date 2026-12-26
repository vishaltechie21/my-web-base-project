import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
import { errorMessage } from '@shared/utils/errorMessage';
import { PatientEntry } from '@hospital/patients/entry/PatientEntry';
import { usePatientForm } from '@hospital/patients/entry/usePatientForm';
import type { HmsPatient } from '@hospital/types';
import { Form } from '@shared/components/ui/FormLayout';

/** Registers or edits a patient in a popup, with the same fields as the register. */
export default function PatientFormModal({
  patientId,
  onClose,
  onSaved,
}: {
  /** Null registers a new patient. */
  patientId: string | null;
  onClose: () => void;
  onSaved: (patient: HmsPatient) => void;
}) {
  const form = usePatientForm(patientId);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const result = await form.save();
      if (!result) {
        toast.error('Check the highlighted fields');
        return;
      }
      if (result.contactError) {
        toast.warn(`Patient saved, but contacts were not: ${result.contactError}`);
      } else {
        toast.success(patientId ? 'Patient updated' : 'Patient registered');
      }
      onSaved(result.patient);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={patientId ? 'Edit patient' : 'New patient'}
      icon="fa-solid fa-user-plus"
      size="xl"
      disableDismiss={form.saving}
      closeOnBackdrop={false}
      footer={
        <FormActions
          formId="patient-quick-form"
          submitLabel={patientId ? 'Save changes' : 'Register patient'}
          onCancel={onClose}
          saving={form.saving}
        />
      }
    >
      <Form unstyled id="patient-quick-form" onSubmit={handleSubmit}>
        {form.loading ? (
          <p className="py-6 text-center text-xs text-neutral-500">Loading patient...</p>
        ) : form.loadError ? (
          <p className="py-6 text-center text-xs text-error">{form.loadError}</p>
        ) : (
          <PatientEntry form={form} />
        )}
      </Form>
    </Modal>
  );
}
