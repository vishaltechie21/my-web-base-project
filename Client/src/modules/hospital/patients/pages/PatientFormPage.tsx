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
import type { FormEvent } from 'react';
import { EntryField, EntryFieldSpan, EntryGrid, EntrySection } from '@shared/components/workbench';
import { handleErpKeyDown } from '@shared/components/ui/erpKeyboard';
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
      help?: string;
      max?: string;
      autoFocus?: boolean;
      inputMode?: 'text' | 'tel' | 'numeric' | 'email';
    }
  ) => (
    <EntryField
      label={label}
      required={options?.required}
      error={errors[key]}
      help={options?.help}
      htmlFor={`patient-${key}`}
    >
      <input
        id={`patient-${key}`}
        type={options?.type ?? 'text'}
        value={form[key]}
        max={options?.max}
        autoFocus={options?.autoFocus}
        inputMode={options?.inputMode}
        placeholder={options?.placeholder}
        onChange={(event) => setField(key, event.target.value)}
        className={INPUT_CLASS}
      />
    </EntryField>
  );

  const textareaField = (
    key: keyof PatientFormState,
    label: string,
    placeholder?: string,
    rows = 2
  ) => (
    <EntryField label={label} error={errors[key]} htmlFor={`patient-${key}`}>
      <textarea
        id={`patient-${key}`}
        rows={rows}
        value={form[key]}
        placeholder={placeholder}
        onChange={(event) => setField(key, event.target.value)}
        className={`${INPUT_CLASS} resize-y`}
      />
    </EntryField>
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

      <form
        onSubmit={handleSubmit}
        onKeyDown={(event) =>
          handleErpKeyDown(event, {
            onCancel: () =>
              navigate(patientId ? `/hospital/patients/${patientId}` : '/hospital/patients'),
          })
        }
        className="space-y-2"
        noValidate
      >
        <EntrySection title="Identity" icon="fa-solid fa-id-card" help="Who the patient is">
          <EntryGrid columns={3}>
            {textField('full_name', 'Full name', {
              required: true,
              autoFocus: !isEdit,
              placeholder: 'e.g. Ramesh Kumar',
            })}
            {textField('date_of_birth', 'Date of birth', {
              type: 'date',
              max: today,
              help: 'Give either a date of birth or an age',
            })}
            {textField('age_years', 'Age (yrs)', {
              inputMode: 'numeric',
              placeholder: 'e.g. 42',
              help: 'Use only when date of birth is unknown',
            })}

            <EntryField label="Gender" htmlFor="patient-gender" error={errors.gender}>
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
            </EntryField>

            <EntryField label="Blood group" htmlFor="patient-blood_group">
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
            </EntryField>

            <EntryField label="Marital status" htmlFor="patient-marital_status">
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
            </EntryField>

            {textField('occupation', 'Occupation', { placeholder: 'e.g. Teacher' })}
          </EntryGrid>
        </EntrySection>

        <EntrySection title="Contact" icon="fa-solid fa-phone" help="How to reach the patient">
          <EntryGrid columns={3}>
            {textField('mobile', 'Mobile', {
              required: true,
              inputMode: 'tel',
              placeholder: '10-digit number',
            })}
            {textField('alternate_mobile', 'Alt. mobile', { inputMode: 'tel' })}
            {textField('whatsapp_number', 'WhatsApp', { inputMode: 'tel' })}
            {textField('email', 'Email', { type: 'email', inputMode: 'email' })}
          </EntryGrid>
        </EntrySection>

        <EntrySection title="Address" icon="fa-solid fa-location-dot" help="Where the patient lives">
          <EntryGrid columns={3}>
            <EntryFieldSpan>
              {textareaField('address_line', 'Address', 'House / street / landmark', 1)}
            </EntryFieldSpan>
            {textField('city', 'City')}
            {textField('district', 'District')}
            {textField('state', 'State')}
            {textField('postal_code', 'PIN code', { inputMode: 'numeric' })}
            {textField('country', 'Country')}
          </EntryGrid>
        </EntrySection>

        <EntrySection
          title="Medical History"
          icon="fa-solid fa-notes-medical"
          help="History the doctor should see first"
        >
          <EntryGrid columns={2}>
            {textareaField('allergies', 'Allergies', 'Drug, food or environmental', 2)}
            {textareaField('chronic_conditions', 'Chronic cond.', 'Diabetes, hypertension...', 2)}
            {textareaField('current_medications', 'Medications', 'Drug, dose, frequency', 2)}
            {textareaField('previous_surgeries', 'Surgeries', 'Procedure and year', 2)}
            <EntryFieldSpan>
              {textareaField(
                'family_medical_history',
                'Family history',
                'Conditions that run in the family',
                1
              )}
            </EntryFieldSpan>
          </EntryGrid>
        </EntrySection>

        <EntrySection title="Insurance" icon="fa-solid fa-shield-heart" help="Used when raising invoices">
          <EntryGrid columns={2}>
            {textField('insurance_provider', 'Provider')}
            {textField('insurance_policy_number', 'Policy no.')}
          </EntryGrid>
        </EntrySection>

        <EntrySection
          title="Emergency Contacts"
          icon="fa-solid fa-user-shield"
          help="Next of kin to call in an emergency"
          actions={
            <button
              type="button"
              onClick={() => setContacts((prev) => [...prev, newContactRow()])}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-primary/30 bg-white px-2 py-0.5 text-[11px] font-semibold text-primary-700 transition-colors hover:bg-primary-50"
            >
              <i className="fa-solid fa-plus text-[9px]" aria-hidden />
              <span>Add</span>
            </button>
          }
        >
          <div className="space-y-1.5 px-2.5 py-2">
            {contacts.length === 0 && (
              <p className="rounded border border-dashed border-neutral-300 px-2 py-2 text-center text-[11px] text-neutral-400">
                No emergency contacts yet — click &ldquo;Add&rdquo; above.
              </p>
            )}

            {contacts.map((row, index) => (
              <div
                key={row.key}
                className="grid grid-cols-1 items-center gap-1.5 rounded border border-neutral-200 bg-neutral-50/70 px-2 py-1.5 sm:grid-cols-[auto_1fr_1fr_1fr_auto_auto]"
              >
                <span className="text-[10px] font-bold uppercase text-neutral-400">
                  #{index + 1}
                </span>
                <input
                  id={`${row.key}-name`}
                  type="text"
                  placeholder="Name"
                  aria-label={`Contact ${index + 1} name`}
                  value={row.name}
                  onChange={(event) => updateContact(row.key, { name: event.target.value })}
                  className={INPUT_CLASS}
                />
                <input
                  id={`${row.key}-phone`}
                  type="tel"
                  inputMode="tel"
                  placeholder="Phone"
                  aria-label={`Contact ${index + 1} phone`}
                  value={row.phone}
                  onChange={(event) => updateContact(row.key, { phone: event.target.value })}
                  className={INPUT_CLASS}
                />
                <input
                  id={`${row.key}-relation`}
                  type="text"
                  placeholder="Relation (spouse, son...)"
                  aria-label={`Contact ${index + 1} relation`}
                  value={row.relation}
                  onChange={(event) => updateContact(row.key, { relation: event.target.value })}
                  className={INPUT_CLASS}
                />
                <label className="flex cursor-pointer items-center gap-1 whitespace-nowrap text-[11px] font-medium text-neutral-600">
                  <input
                    type="checkbox"
                    checked={row.is_primary}
                    onChange={(event) =>
                      updateContact(row.key, { is_primary: event.target.checked })
                    }
                    className="h-3.5 w-3.5 cursor-pointer rounded border-neutral-300 text-primary outline-none focus:ring-primary/20"
                  />
                  <span>Primary</span>
                </label>
                <button
                  type="button"
                  onClick={() => setContacts((prev) => prev.filter((c) => c.key !== row.key))}
                  aria-label={`Remove contact ${index + 1}`}
                  className="inline-flex cursor-pointer items-center justify-center rounded p-1 text-rose-600 transition-colors hover:bg-rose-50"
                >
                  <i className="fa-solid fa-trash-can text-[11px]" aria-hidden />
                </button>
              </div>
            ))}

            {errors.contacts && (
              <p className="text-[10px] font-medium text-error" role="alert">
                <i className="fa-solid fa-circle-exclamation mr-1 text-[9px]" aria-hidden />
                {errors.contacts}
              </p>
            )}
          </div>
        </EntrySection>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white/95 px-3 py-2 shadow-2xs backdrop-blur-sm">
          <div className="hidden flex-wrap items-center gap-2 text-[10px] text-neutral-500 sm:flex">
            <span>
              <kbd className="rounded border border-neutral-300 bg-neutral-100 px-1 py-0.5 font-mono text-[9px] text-neutral-700">
                Enter
              </kbd>{' '}
              Next field
            </span>
            <span>
              <kbd className="rounded border border-neutral-300 bg-neutral-100 px-1 py-0.5 font-mono text-[9px] text-neutral-700">
                Ctrl+S
              </kbd>{' '}
              Save
            </span>
            <span>
              <kbd className="rounded border border-neutral-300 bg-neutral-100 px-1 py-0.5 font-mono text-[9px] text-neutral-700">
                Esc
              </kbd>{' '}
              Cancel
            </span>
          </div>
          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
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
        </div>
      </form>
    </div>
  );
}
