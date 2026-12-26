import { useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { FormField, Input, Modal } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import {
  hospitalStaffApi,
  type HospitalStaffMember,
  type HospitalStaffRole,
} from '@shared/api/hospitalStaffApi';
import { errorMessage } from '@shared/utils/formatters';
import ClinicalProfileFields from '@hospital/doctors/components/ClinicalProfileFields';
import {
  clinicalFormToPayload,
  EMPTY_CLINICAL_FORM,
} from '@hospital/doctors/components/clinicalProfileForm';
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { staffLoginSchema } from '@hospital/shared/validation/schemas';

const DOCTOR = 'doctor';

interface StaffLoginFormProps {
  /** Null creates a login, otherwise this one is edited. */
  member: HospitalStaffMember | null;
  roles: HospitalStaffRole[];
  onClose: () => void;
  onSaved: () => void;
}

export default function StaffLoginForm({ member, roles, onClose, onSaved }: StaffLoginFormProps) {
  const [form, setForm] = useState({
    role: member?.role ?? '',
    name: member?.name ?? '',
    email: member?.email ?? '',
    phone: member?.phone ?? '',
    password: '',
  });
  const [clinical, setClinical] = useState(EMPTY_CLINICAL_FORM);
  const [saving, setSaving] = useState(false);

  const isNewDoctor = !member && form.role === DOCTOR;
  const patch = (changes: Partial<typeof form>) => setForm({ ...form, ...changes });

  const save = async () => {
    const { name, phone, role } = form;
    if (member) {
      await hospitalStaffApi.update(member.id, { name, phone, role });
      return true;
    }


    const profile = clinicalFormToPayload(clinical);
    if (isNewDoctor && !profile.ok) {
      toast.error(profile.error);
      return false;
    }
    await hospitalStaffApi.create({
      ...form,
      ...(isNewDoctor && profile.ok ? { doctor: profile.payload } : {}),
    });
    return true;
  };

  const validation = useFormValidation(staffLoginSchema(!member), {
    'staff-role': form.role,
    'staff-name': form.name,
    'staff-phone': form.phone,
    'staff-email': form.email,
    'staff-password': form.password,
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validation.validate()) return;
    setSaving(true);
    try {
      if (await save()) {
        toast.success(member ? 'Login updated' : `Login created for ${form.name}`);
        onSaved();
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // A doctor's appointments hang off their profile, so the role is fixed.
  const roleOptions = member ? roles.filter((role) => role.key !== DOCTOR) : roles;
  const roleLocked = member?.role === DOCTOR;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={member ? `Edit ${member.name}` : 'New staff login'}
      subtitle="The role decides which hospital screens this person can open."
      icon="fa-solid fa-id-badge"
      size="xl"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="staff-login-form"
          submitLabel={member ? 'Save changes' : 'Create login'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form unstyled errors={validation.errors}
        id="staff-login-form"
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-4"
        autoComplete="off"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField
            label="Role"
            htmlFor="staff-role"
            required
            hint={roleLocked ? 'A doctor login keeps its role' : undefined}
          >
            {roleLocked ? (
              <Input id="staff-role" value={member.role_label} disabled />
            ) : (
              <CreatableSelect
                id="staff-role"
                size="md"
                value={form.role}
                onChange={(role) => patch({ role })}
                placeholder="Choose a role"
                options={roleOptions.map((role) => ({ value: role.key, label: role.label }))}
              />
            )}
          </FormField>
          <FormField label="Full name" htmlFor="staff-name" required>
            <Input
              id="staff-name"
              required
              value={form.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </FormField>
          <FormField label="Mobile" htmlFor="staff-phone">
            <Input
              id="staff-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => patch({ phone: e.target.value })}
            />
          </FormField>
          <FormField
            label="Email"
            htmlFor="staff-email"
            required
            hint={member ? 'Used to sign in, cannot be changed' : 'Used to sign in'}
          >
            <Input
              id="staff-email"
              type="email"
              required
              disabled={Boolean(member)}
              value={form.email}
              onChange={(e) => patch({ email: e.target.value.toLowerCase() })}
            />
          </FormField>
          {!member && (
            <FormField
              label="Password"
              htmlFor="staff-password"
              required
              hint="8 to 16 characters. Give it to them in person."
            >
              <Input
                id="staff-password"
                type="password"
                autoComplete="new-password"
                required
                value={form.password}
                onChange={(e) => patch({ password: e.target.value })}
              />
            </FormField>
          )}
        </div>

        {isNewDoctor && (
          <section className="space-y-3 border-t border-neutral-200 pt-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">
              Doctor profile
            </h3>
            <ClinicalProfileFields
              value={clinical}
              onChange={setClinical}
              idPrefix="staff-doctor"
              disabled={saving}
            />
          </section>
        )}
      </Form>
    </Modal>
  );
}
