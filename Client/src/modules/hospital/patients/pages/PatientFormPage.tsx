/**
 * Register a patient, or edit one.
 *
 * The route is `/hospital/patients/new`; an existing patient is edited when the
 * id arrives as `?id=<uuid>` or in the router state, so the page serves both
 * "Register Patient" and "Edit" without a second route.
 *
 * The fields and their rules are the register's own (`usePatientForm`,
 * `PatientEntry`), so a patient is checked the same way wherever typed.
 */
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { handleErpKeyDown } from '@shared/components/ui/erpKeyboard';
import { Button } from '@shared/components/ui/Button';
import { Form } from '@shared/components/ui/FormLayout';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import { errorMessage } from '@shared/utils/errorMessage';
import { PatientEntry } from '@hospital/patients/entry/PatientEntry';
import { usePatientForm } from '@hospital/patients/entry/usePatientForm';

export default function PatientFormPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const routeState = location.state as { id?: string | null } | null | undefined;
  const patientId = searchParams.get('id') ?? routeState?.id ?? null;
  const isEdit = Boolean(patientId);
  const form = usePatientForm(patientId);

  const cancel = () =>
    navigate(patientId ? `/hospital/patients/${patientId}` : '/hospital/patients');

  const handleSubmit = async () => {
    try {
      const result = await form.save();
      if (!result) {
        toast.error('Please fix the highlighted fields');
        return;
      }
      if (result.contactError) {
        toast.error(`Patient saved, but contacts failed: ${result.contactError}`);
      } else {
        toast.success(isEdit ? 'Patient updated' : `Patient registered as ${result.patient.uhid}`);
      }
      navigate(`/hospital/patients/${result.patient.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (form.loading) {
    return (
      <div className="p-4 sm:p-6">
        <Loader label="Loading patient..." embedded />
      </div>
    );
  }

  if (isEdit && form.loadError) {
    return (
      <div className="mx-auto max-w-7xl p-4 sm:p-6">
        <PageHeader title="Edit Patient" icon="fa-solid fa-user-pen" />
        <EmptyState
          icon="fa-triangle-exclamation"
          title="Could not load this patient"
          description={form.loadError}
          actionLabel="Try again"
          onAction={() => void form.reload()}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-2.5 p-3 sm:p-4">
      <PageHeader
        title={isEdit ? 'Edit Patient' : 'Register Patient'}
        subtitle={
          isEdit
            ? 'Update demographics, medical history and emergency contacts.'
            : 'UHID is generated automatically on save.'
        }
        icon={isEdit ? 'fa-solid fa-user-pen' : 'fa-solid fa-user-plus'}
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Patients', href: '/hospital/patients' },
          { label: isEdit ? 'Edit' : 'Register' },
        ]}
      />

      <Form
        onSubmit={() => void handleSubmit()}
        onKeyDown={(event) => handleErpKeyDown(event, { onCancel: cancel })}
      >
        <PatientEntry form={form} />
        <div className="sticky bottom-0 z-10 flex justify-end gap-2 rounded-lg border border-neutral-200 bg-white/95 px-3 py-2 backdrop-blur-sm">
          <Button type="button" variant="secondary" size="sm" onClick={cancel} disabled={form.saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={form.saving}>
            {isEdit ? 'Save changes' : 'Register patient'}
          </Button>
        </div>
      </Form>
    </div>
  );
}
