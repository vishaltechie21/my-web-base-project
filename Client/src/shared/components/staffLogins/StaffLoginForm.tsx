import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { FormField, Input, Modal } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import type { StaffApi, StaffMember, StaffRole } from '@shared/api/staffApi';
import { errorMessage } from '@shared/utils/formatters';
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { staffLoginSchema } from './staffLoginSchemas';

export interface StaffLoginFormProps {
  api: StaffApi;
  /** What the role decides, in one line. */
  subtitle: string;
  /** Null creates a login, otherwise this one is edited. */
  member: StaffMember | null;
  roles: StaffRole[];
  onClose: () => void;
  onSaved: () => void;
  /** A role that needs more than a login: its extra fields, and a role it stays for good. */
  special?: {
    role: string;
    lockedHint: string;
    fields: (saving: boolean) => ReactNode;
    /** What to send for it, or null when a field is wrong and the person was told. */
    payload: () => object | null;
  };
}

export default function StaffLoginForm({ api, subtitle, member, roles, onClose, onSaved, special }: StaffLoginFormProps) {
  const [form, setForm] = useState({
    role: member?.role ?? '',
    name: member?.name ?? '',
    email: member?.email ?? '',
    phone: member?.phone ?? '',
    password: '',
  });
  const [saving, setSaving] = useState(false);

  const extra = !member && special?.role === form.role ? special : undefined;
  const patch = (changes: Partial<typeof form>) => setForm({ ...form, ...changes });

  const save = async () => {
    const { name, phone, role } = form;
    if (member) {
      await api.update(member.id, { name, phone, role });
      return true;
    }
    const profile = extra ? extra.payload() : {};
    if (!profile) return false;
    await api.create(form, profile);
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

  const roleOptions = member ? roles.filter((role) => role.key !== special?.role) : roles;
  const roleLocked = member !== null && member.role === special?.role;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={member ? `Edit ${member.name}` : 'New staff login'}
      subtitle={subtitle}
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
            hint={roleLocked ? special?.lockedHint : roles.find((role) => role.key === form.role)?.description}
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

        {extra?.fields(saving)}
      </Form>
    </Modal>
  );
}
