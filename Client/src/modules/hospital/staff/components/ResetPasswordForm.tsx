import { useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { FormField, Input, Modal } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalStaffApi, type HospitalStaffMember } from '@shared/api/hospitalStaffApi';
import { errorMessage } from '@shared/utils/formatters';
import { validatePasswordLength } from '@shared/utils/inputSanitizers';

interface ResetPasswordFormProps {
  member: HospitalStaffMember;
  onClose: () => void;
}

export default function ResetPasswordForm({ member, onClose }: ResetPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = validatePasswordLength(password);
    setError(problem);
    if (problem) return;

    setSaving(true);
    try {
      await hospitalStaffApi.resetPassword(member.id, password);
      toast.success(`Password changed. ${member.name} has been signed out everywhere.`);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`New password for ${member.name}`}
      subtitle={member.email}
      icon="fa-solid fa-key"
      size="sm"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="staff-password-form"
          submitLabel="Change password"
          icon="fa-solid fa-key"
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <form id="staff-password-form" onSubmit={(event) => void handleSubmit(event)}>
        <FormField
          label="New password"
          htmlFor="staff-new-password"
          required
          hint="8 to 16 characters. Their other sessions are signed out."
          error={error ?? undefined}
        >
          <Input
            id="staff-new-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>
      </form>
    </Modal>
  );
}
