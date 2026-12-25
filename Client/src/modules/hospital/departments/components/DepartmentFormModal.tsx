import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalDepartmentApi } from '@shared/api/hospitalApi';
import type { HmsDepartment, HmsDoctor } from '@hospital/types';
import FormField from '@shared/components/ui/FormField';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';

interface DepartmentFormModalProps {
  isOpen: boolean;
  /** Null creates a department, otherwise the modal edits this one. */
  department: HmsDepartment | null;
  doctors: HmsDoctor[];
  onClose: () => void;
  onSaved: (department: HmsDepartment) => void;
}

interface DepartmentFormState {
  name: string;
  code: string;
  description: string;
  phone: string;
  location: string;
  head_doctor_id: string;
  consultation_fee: string;
  is_active: boolean;
}

const EMPTY_FORM: DepartmentFormState = {
  name: '',
  code: '',
  description: '',
  phone: '',
  location: '',
  head_doctor_id: '',
  consultation_fee: '0',
  is_active: true,
};

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

function formFromDepartment(department: HmsDepartment): DepartmentFormState {
  return {
    name: department.name,
    code: department.code ?? '',
    description: department.description ?? '',
    phone: department.phone ?? '',
    location: department.location ?? '',
    head_doctor_id: department.head_doctor_id ?? '',
    consultation_fee: String(department.consultation_fee ?? 0),
    is_active: department.is_active,
  };
}

export default function DepartmentFormModal({
  isOpen,
  department,
  doctors,
  onClose,
  onSaved,
}: DepartmentFormModalProps) {
  const [form, setForm] = useState<DepartmentFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm(department ? formFromDepartment(department) : EMPTY_FORM);
    setNameError(null);
  }, [isOpen, department]);

  if (!isOpen) return null;

  const patch = (changes: Partial<DepartmentFormState>) => setForm({ ...form, ...changes });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = form.name.trim();
    if (!name) {
      setNameError('Department name is required');
      return;
    }
    setNameError(null);

    const fee = Number(form.consultation_fee.trim() || '0');
    if (!Number.isFinite(fee) || fee < 0) {
      toast.error('Consultation fee must be 0 or more');
      return;
    }

    const payload: Partial<HmsDepartment> = {
      name,
      code: form.code.trim() || null,
      description: form.description.trim() || null,
      phone: form.phone.trim() || null,
      location: form.location.trim() || null,
      // `head_doctor_id` points at the users table, so it carries a user id.
      head_doctor_id: form.head_doctor_id || null,
      consultation_fee: fee,
    };

    // Only an edit can flip the flag; a new department is always created active.
    if (department) payload.is_active = form.is_active;

    setSaving(true);
    try {
      const saved = department
        ? await hospitalDepartmentApi.update(department.id, payload)
        : await hospitalDepartmentApi.create(payload);
      toast.success(department ? 'Department updated' : 'Department created');
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={department ? 'Edit department' : 'New department'}
      subtitle={'Departments group doctors and set the default consultation fee for the desk.'}
      icon="fa-solid fa-sitemap"
      size="lg"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="department-form"
          submitLabel={department ? 'Save changes' : 'Create department'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <form id="department-form" onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Department name" htmlFor="department-name" required error={nameError}>
              <input
                id="department-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="e.g. Cardiology"
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField label="Code" htmlFor="department-code" hint="Short unique code, e.g. CARD">
              <input
                id="department-code"
                type="text"
                value={form.code}
                onChange={(e) => patch({ code: e.target.value })}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField label="Phone" htmlFor="department-phone">
              <input
                id="department-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => patch({ phone: e.target.value })}
                placeholder="Desk extension or direct line"
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField label="Location" htmlFor="department-location">
              <input
                id="department-location"
                type="text"
                value={form.location}
                onChange={(e) => patch({ location: e.target.value })}
                placeholder="e.g. Block B, 2nd floor"
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField
              label="Head doctor"
              htmlFor="department-head"
              hint="Any registered doctor in this organization"
            >
              <select
                id="department-head"
                value={form.head_doctor_id}
                onChange={(e) => patch({ head_doctor_id: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="">No head assigned</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.user_id}>
                    {doctorIdentity(doctor).name}
                    {doctor.specialization ? ` — ${doctor.specialization}` : ''}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Consultation fee (₹)" htmlFor="department-fee">
              <input
                id="department-fee"
                type="number"
                min={0}
                step="0.01"
                value={form.consultation_fee}
                onChange={(e) => patch({ consultation_fee: e.target.value })}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="department-description">
            <textarea
              id="department-description"
              rows={3}
              value={form.description}
              onChange={(e) => patch({ description: e.target.value })}
              placeholder="What this department treats"
              className={INPUT_CLASS}
            />
          </FormField>

          {department && (
            <label className="flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer w-fit">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => patch({ is_active: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-neutral-300 text-primary focus:ring-primary/40"
              />
              <span>Active — available for new doctors and appointments</span>
            </label>
          )}
      </form>
    </Modal>
  );
}
