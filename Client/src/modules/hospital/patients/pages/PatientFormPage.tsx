/**
 * Register a patient, or edit one.
 *
 * The route is `/hospital/patients/new`; an existing patient is edited when the
 * id arrives as `?id=<uuid>` or in the router state, so the page serves both
 * "Register Patient" and "Edit" without a second route.
 *
 * `uhid` is never sent -- the server allocates it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { format } from 'date-fns';
import type { FormEvent, ReactNode } from 'react';
import FormField from '@shared/components/ui/FormField';
import Loader from '@shared/components/Loader';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import { hospitalPatientApi } from '@shared/api/hospitalApi';
import type { HmsGender, HmsPatient, HmsPatientContact } from '@hospital/types';
import {
  errorMessage,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';

interface PatientFormState {
  full_name: string;
  date_of_birth: string;
  age_years: string;
  gender: HmsGender;
  blood_group: string;
  marital_status: string;
  occupation: string;
  mobile: string;
  alternate_mobile: string;
  whatsapp_number: string;
  email: string;
  address_line: string;
  city: string;
  district: string;
  state: string;
  postal_code: string;
  country: string;
  allergies: string;
  chronic_conditions: string;
  current_medications: string;
  previous_surgeries: string;
  family_medical_history: string;
  insurance_provider: string;
  insurance_policy_number: string;
}

interface ContactRow {
  /** Stable key for React; not sent to the API. */
  key: string;
  /** Server id when the row already exists. */
  id: string | null;
  name: string;
  phone: string;
  relation: string;
  is_primary: boolean;
}

type FormErrors = Partial<Record<keyof PatientFormState | 'contacts', string>>;

const EMPTY_FORM: PatientFormState = {
  full_name: '',
  date_of_birth: '',
  age_years: '',
  gender: 'unknown',
  blood_group: '',
  marital_status: '',
  occupation: '',
  mobile: '',
  alternate_mobile: '',
  whatsapp_number: '',
  email: '',
  address_line: '',
  city: '',
  district: '',
  state: '',
  postal_code: '',
  country: 'India',
  allergies: '',
  chronic_conditions: '',
  current_medications: '',
  previous_surgeries: '',
  family_medical_history: '',
  insurance_provider: '',
  insurance_policy_number: '',
};

const GENDER_OPTIONS: Array<{ value: HmsGender; label: string }> = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'unknown', label: 'Prefer not to say' },
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const MARITAL_OPTIONS = ['Single', 'Married', 'Divorced', 'Widowed'];

let contactKeySeed = 0;
function newContactRow(): ContactRow {
  contactKeySeed += 1;
  return {
    key: `contact-${contactKeySeed}`,
    id: null,
    name: '',
    phone: '',
    relation: '',
    is_primary: false,
  };
}

function toContactRow(contact: HmsPatientContact): ContactRow {
  contactKeySeed += 1;
  return {
    key: `contact-${contactKeySeed}`,
    id: contact.id,
    name: contact.name ?? '',
    phone: contact.phone ?? '',
    relation: contact.relation ?? '',
    is_primary: Boolean(contact.is_primary),
  };
}

function trimOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isFilledContact(row: ContactRow): boolean {
  return (
    row.name.trim().length > 0 || row.phone.trim().length > 0 || row.relation.trim().length > 0
  );
}

function Section({
  title,
  icon,
  description,
  children,
}: {
  title: string;
  icon: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
      <header className="flex items-center gap-2.5 border-b border-neutral-100 px-4 py-3">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary"
          aria-hidden
        >
          <i className={`fa-solid ${icon} text-xs`} />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-neutral-900">{title}</h2>
          {description && (
            <p className="truncate text-[11px] text-neutral-500">{description}</p>
          )}
        </div>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export default function PatientFormPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const routeState = location.state as { id?: string | null } | null | undefined;
  const patientId = searchParams.get('id') ?? routeState?.id ?? null;
  const isEdit = Boolean(patientId);

  const [form, setForm] = useState<PatientFormState>(EMPTY_FORM);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [originalContactIds, setOriginalContactIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const today = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  const loadPatient = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const patient = await hospitalPatientApi.getById(patientId);
      setForm({
        full_name: patient.full_name ?? '',
        date_of_birth: patient.date_of_birth ?? '',
        // The form asks for a date of birth OR an age, but the database only
        // requires at least one, so a record can legitimately carry both (an
        // import, or a write from another client). Loading both would open
        // the form in a state its own validation rejects, making the record
        // uneditable. Date of birth is the source of truth and age is only a
        // fallback, so when both are present we keep the date and drop the age.
        age_years:
          patient.date_of_birth || patient.age_years === null
            ? ''
            : String(patient.age_years ?? ''),
        gender: patient.gender ?? 'unknown',
        blood_group: patient.blood_group ?? '',
        marital_status: patient.marital_status ?? '',
        occupation: patient.occupation ?? '',
        mobile: patient.mobile ?? '',
        alternate_mobile: patient.alternate_mobile ?? '',
        whatsapp_number: patient.whatsapp_number ?? '',
        email: patient.email ?? '',
        address_line: patient.address_line ?? '',
        city: patient.city ?? '',
        district: patient.district ?? '',
        state: patient.state ?? '',
        postal_code: patient.postal_code ?? '',
        country: patient.country ?? 'India',
        allergies: patient.allergies ?? '',
        chronic_conditions: patient.chronic_conditions ?? '',
        current_medications: patient.current_medications ?? '',
        previous_surgeries: patient.previous_surgeries ?? '',
        family_medical_history: patient.family_medical_history ?? '',
        insurance_provider: patient.insurance_provider ?? '',
        insurance_policy_number: patient.insurance_policy_number ?? '',
      });
      const rows = (patient.contacts ?? []).map(toContactRow);
      setContacts(rows);
      setOriginalContactIds(rows.map((row) => row.id).filter((id): id is string => Boolean(id)));
    } catch (err) {
      const message = errorMessage(err);
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void loadPatient();
  }, [loadPatient]);

  const setField = (key: keyof PatientFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }) as PatientFormState);
    setErrors((prev) => (prev[key] ? ({ ...prev, [key]: undefined } as FormErrors) : prev));
  };

  const updateContact = (key: string, patch: Partial<Omit<ContactRow, 'key' | 'id'>>) => {
    setContacts((prev) =>
      prev.map((row) => {
        if (row.key === key) return { ...row, ...patch };
        // At most one primary contact per patient is enforced by a unique index.
        if (patch.is_primary === true) return { ...row, is_primary: false };
        return row;
      })
    );
    setErrors((prev) => (prev.contacts ? { ...prev, contacts: undefined } : prev));
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};

    if (!form.full_name.trim()) next.full_name = 'Patient name is required';
    if (!form.mobile.trim()) next.mobile = 'Mobile number is required';

    const hasDob = form.date_of_birth.trim().length > 0;
    const ageText = form.age_years.trim();
    const hasAge = ageText.length > 0;

    if (hasDob && hasAge) {
      const message = 'Give either a date of birth or an age, not both';
      next.date_of_birth = message;
      next.age_years = message;
    } else if (!hasDob && !hasAge) {
      const message = 'Give either a date of birth or an age';
      next.date_of_birth = message;
      next.age_years = message;
    } else if (hasAge) {
      const age = Number(ageText);
      if (!Number.isInteger(age) || age < 0 || age > 130) {
        next.age_years = 'Age must be a whole number between 0 and 130';
      }
    } else if (form.date_of_birth > today) {
      next.date_of_birth = 'Date of birth cannot be in the future';
    }

    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address';
    }

    const filled = contacts.filter(isFilledContact);
    if (filled.some((row) => !row.name.trim() || !row.phone.trim() || !row.relation.trim())) {
      next.contacts = 'Every emergency contact needs a name, a phone number and a relation';
    }

    return next;
  };

  const buildPayload = (): Partial<HmsPatient> => {
    const hasDob = form.date_of_birth.trim().length > 0;
    const ageText = form.age_years.trim();

    return {
      full_name: form.full_name.trim(),
      mobile: form.mobile.trim(),
      gender: form.gender,
      date_of_birth: hasDob ? form.date_of_birth : null,
      age_years: !hasDob && ageText ? Number(ageText) : null,
      blood_group: trimOrNull(form.blood_group),
      marital_status: trimOrNull(form.marital_status),
      occupation: trimOrNull(form.occupation),
      alternate_mobile: trimOrNull(form.alternate_mobile),
      whatsapp_number: trimOrNull(form.whatsapp_number),
      email: trimOrNull(form.email),
      address_line: trimOrNull(form.address_line),
      city: trimOrNull(form.city),
      district: trimOrNull(form.district),
      state: trimOrNull(form.state),
      postal_code: trimOrNull(form.postal_code),
      country: trimOrNull(form.country),
      allergies: trimOrNull(form.allergies),
      chronic_conditions: trimOrNull(form.chronic_conditions),
      current_medications: trimOrNull(form.current_medications),
      previous_surgeries: trimOrNull(form.previous_surgeries),
      family_medical_history: trimOrNull(form.family_medical_history),
      insurance_provider: trimOrNull(form.insurance_provider),
      insurance_policy_number: trimOrNull(form.insurance_policy_number),
    };
  };

  /**
   * Contacts are written after the patient. Non-primary rows go first so the
   * "one primary per patient" unique index never sees two primaries at once.
   */
  const syncContacts = async (targetId: string) => {
    const rows = contacts.filter(isFilledContact);
    const keptIds = rows.map((row) => row.id).filter((id): id is string => Boolean(id));
    const removedIds = originalContactIds.filter((id) => !keptIds.includes(id));

    for (const id of removedIds) {
      await hospitalPatientApi.removeContact(id);
    }

    const ordered = [...rows].sort((a, b) => Number(a.is_primary) - Number(b.is_primary));
    for (const row of ordered) {
      const body: Partial<HmsPatientContact> = {
        name: row.name.trim(),
        phone: row.phone.trim(),
        relation: row.relation.trim(),
        is_primary: row.is_primary,
      };
      if (row.id) {
        await hospitalPatientApi.updateContact(row.id, body);
      } else {
        await hospitalPatientApi.addContact(targetId, body);
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Please fix the highlighted fields');
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload();
      const saved = patientId
        ? await hospitalPatientApi.update(patientId, payload)
        : await hospitalPatientApi.create(payload);

      try {
        await syncContacts(saved.id);
      } catch (contactError) {
        toast.error(`Patient saved, but contacts failed: ${errorMessage(contactError)}`);
        navigate(`/hospital/patients/${saved.id}`);
        return;
      }

      toast.success(isEdit ? 'Patient updated' : `Patient registered as ${saved.uhid}`);
      navigate(`/hospital/patients/${saved.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const textField = (
    key: keyof PatientFormState,
    label: string,
    options?: {
      required?: boolean;
      type?: string;
      placeholder?: string;
      hint?: string;
      max?: string;
      inputMode?: 'text' | 'tel' | 'numeric' | 'email';
    }
  ) => (
    <FormField
      label={label}
      required={options?.required}
      error={errors[key]}
      hint={options?.hint}
      htmlFor={`patient-${key}`}
    >
      <input
        id={`patient-${key}`}
        type={options?.type ?? 'text'}
        value={form[key]}
        max={options?.max}
        inputMode={options?.inputMode}
        placeholder={options?.placeholder}
        onChange={(event) => setField(key, event.target.value)}
        className={INPUT_CLASS}
      />
    </FormField>
  );

  const textareaField = (key: keyof PatientFormState, label: string, placeholder?: string) => (
    <FormField label={label} error={errors[key]} htmlFor={`patient-${key}`}>
      <textarea
        id={`patient-${key}`}
        rows={3}
        value={form[key]}
        placeholder={placeholder}
        onChange={(event) => setField(key, event.target.value)}
        className={`${INPUT_CLASS} resize-y`}
      />
    </FormField>
  );

  if (loading) {
    return (
      <div className="p-4 sm:p-6">
        <Loader label="Loading patient..." embedded />
      </div>
    );
  }

  if (isEdit && loadError) {
    return (
      <div className="mx-auto max-w-7xl p-4 sm:p-6">
        <PageHeader title="Edit Patient" icon="fa-solid fa-user-pen" />
        <div className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
          <EmptyState
            icon="fa-triangle-exclamation"
            title="Could not load this patient"
            description={loadError}
            actionLabel="Try again"
            onAction={() => void loadPatient()}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <PageHeader
        title={isEdit ? 'Edit Patient' : 'Register Patient'}
        subtitle={
          isEdit
            ? 'Update demographics, medical history and emergency contacts.'
            : 'The UHID is generated automatically once the patient is saved.'
        }
        icon={isEdit ? 'fa-solid fa-user-pen' : 'fa-solid fa-user-plus'}
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Patients', href: '/hospital/patients' },
          { label: isEdit ? 'Edit' : 'Register' },
        ]}
      />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Section title="Identity" icon="fa-id-card" description="Who the patient is">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {textField('full_name', 'Full name', {
              required: true,
              placeholder: 'e.g. Ramesh Kumar',
            })}
            {textField('date_of_birth', 'Date of birth', {
              type: 'date',
              max: today,
              hint: 'Either a date of birth or an age',
            })}
            {textField('age_years', 'Age (years)', {
              inputMode: 'numeric',
              placeholder: 'e.g. 42',
              hint: 'Use only when the date of birth is unknown',
            })}

            <FormField label="Gender" htmlFor="patient-gender" error={errors.gender}>
              <select
                id="patient-gender"
                value={form.gender}
                onChange={(event) => setField('gender', event.target.value)}
                className={INPUT_CLASS}
              >
                {GENDER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Blood group" htmlFor="patient-blood_group">
              <select
                id="patient-blood_group"
                value={form.blood_group}
                onChange={(event) => setField('blood_group', event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Not known</option>
                {BLOOD_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Marital status" htmlFor="patient-marital_status">
              <select
                id="patient-marital_status"
                value={form.marital_status}
                onChange={(event) => setField('marital_status', event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Not specified</option>
                {MARITAL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </FormField>

            {textField('occupation', 'Occupation', { placeholder: 'e.g. Teacher' })}
          </div>
        </Section>

        <Section title="Contact" icon="fa-phone" description="How to reach the patient">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {textField('mobile', 'Mobile', {
              required: true,
              inputMode: 'tel',
              placeholder: '10-digit number',
            })}
            {textField('alternate_mobile', 'Alternate mobile', { inputMode: 'tel' })}
            {textField('whatsapp_number', 'WhatsApp number', { inputMode: 'tel' })}
            {textField('email', 'Email', { type: 'email', inputMode: 'email' })}
          </div>
        </Section>

        <Section title="Address" icon="fa-location-dot" description="Where the patient lives">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3">
              {textareaField('address_line', 'Address', 'House / street / landmark')}
            </div>
            {textField('city', 'City')}
            {textField('district', 'District')}
            {textField('state', 'State')}
            {textField('postal_code', 'PIN code', { inputMode: 'numeric' })}
            {textField('country', 'Country')}
          </div>
        </Section>

        <Section
          title="Medical"
          icon="fa-notes-medical"
          description="History the doctor should see first"
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {textareaField('allergies', 'Allergies', 'Drug, food or environmental allergies')}
            {textareaField('chronic_conditions', 'Chronic conditions', 'Diabetes, hypertension...')}
            {textareaField('current_medications', 'Current medications', 'Drug, dose, frequency')}
            {textareaField('previous_surgeries', 'Previous surgeries', 'Procedure and year')}
            <div className="lg:col-span-2">
              {textareaField(
                'family_medical_history',
                'Family medical history',
                'Conditions that run in the family'
              )}
            </div>
          </div>
        </Section>

        <Section title="Insurance" icon="fa-shield-heart" description="Used when raising invoices">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {textField('insurance_provider', 'Insurance provider')}
            {textField('insurance_policy_number', 'Policy number')}
          </div>
        </Section>

        <Section
          title="Emergency Contacts"
          icon="fa-user-shield"
          description="Next of kin to call in an emergency"
        >
          <div className="space-y-3">
            {contacts.length === 0 && (
              <p className="rounded-lg border border-dashed border-neutral-300 px-3 py-4 text-center text-xs text-neutral-500">
                No emergency contacts yet.
              </p>
            )}

            {contacts.map((row, index) => (
              <div
                key={row.key}
                className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
                    Contact {index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setContacts((prev) => prev.filter((c) => c.key !== row.key))}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                  >
                    <i className="fa-solid fa-trash-can text-[10px]" aria-hidden />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <FormField label="Name" htmlFor={`${row.key}-name`}>
                    <input
                      id={`${row.key}-name`}
                      type="text"
                      value={row.name}
                      onChange={(event) => updateContact(row.key, { name: event.target.value })}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField label="Phone" htmlFor={`${row.key}-phone`}>
                    <input
                      id={`${row.key}-phone`}
                      type="tel"
                      inputMode="tel"
                      value={row.phone}
                      onChange={(event) => updateContact(row.key, { phone: event.target.value })}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField label="Relation" htmlFor={`${row.key}-relation`}>
                    <input
                      id={`${row.key}-relation`}
                      type="text"
                      placeholder="Spouse, son, neighbour..."
                      value={row.relation}
                      onChange={(event) => updateContact(row.key, { relation: event.target.value })}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField label="Primary">
                    <label className="flex h-[34px] cursor-pointer items-center gap-2 text-xs font-medium text-neutral-700">
                      <input
                        type="checkbox"
                        checked={row.is_primary}
                        onChange={(event) =>
                          updateContact(row.key, { is_primary: event.target.checked })
                        }
                        className="h-3.5 w-3.5 cursor-pointer rounded border-neutral-300 text-primary outline-none focus:ring-primary/20"
                      />
                      <span>Call this contact first</span>
                    </label>
                  </FormField>
                </div>
              </div>
            ))}

            {errors.contacts && (
              <p className="text-[11px] font-medium text-error" role="alert">
                <i className="fa-solid fa-circle-exclamation mr-1 text-[10px]" aria-hidden />
                {errors.contacts}
              </p>
            )}

            <button
              type="button"
              onClick={() => setContacts((prev) => [...prev, newContactRow()])}
              className={SECONDARY_BUTTON_CLASS}
            >
              <i className="fa-solid fa-plus text-[11px]" aria-hidden />
              <span>Add contact</span>
            </button>
          </div>
        </Section>

        <div className="sticky bottom-0 flex flex-col gap-2 rounded-2xl border border-neutral-200/80 bg-white/95 p-3 shadow-2xs backdrop-blur-sm sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              navigate(patientId ? `/hospital/patients/${patientId}` : '/hospital/patients')
            }
            className={SECONDARY_BUTTON_CLASS}
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className={PRIMARY_BUTTON_CLASS}>
            {saving && <i className="fa-solid fa-circle-notch fa-spin text-[11px]" aria-hidden />}
            <span>{isEdit ? 'Save changes' : 'Register patient'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
