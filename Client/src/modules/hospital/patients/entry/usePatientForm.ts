import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { hospitalPatientApi } from '@shared/api/hospitalApi';
import { errorMessage } from '@shared/utils/errorMessage';
import type { HmsGender, HmsPatient, HmsPatientContact } from '@hospital/types';

/**
 * Everything the patient entry form knows how to do, minus how it looks.
 *
 * Pulled out of the old `PatientFormPage` so the same rules — validation,
 * payload shape, the order contacts are written in — serve the workbench
 * entry pane without being retyped. The page below is then only layout.
 */

export interface PatientFormState {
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

export interface ContactRow {
  /** Stable key for React; not sent to the API. */
  key: string;
  /** Server id when the row already exists. */
  id: string | null;
  name: string;
  phone: string;
  relation: string;
  is_primary: boolean;
}

export type PatientFormErrors = Partial<Record<keyof PatientFormState | 'contacts', string>>;

export const EMPTY_PATIENT_FORM: PatientFormState = {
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

export const GENDER_OPTIONS: Array<{ value: HmsGender; label: string }> = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'unknown', label: 'Prefer not to say' },
];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const MARITAL_OPTIONS = ['Single', 'Married', 'Divorced', 'Widowed'];

let contactKeySeed = 0;

export function newContactRow(): ContactRow {
  contactKeySeed += 1;
  return { key: `contact-${contactKeySeed}`, id: null, name: '', phone: '', relation: '', is_primary: false };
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
  return row.name.trim().length > 0 || row.phone.trim().length > 0 || row.relation.trim().length > 0;
}

export function usePatientForm(patientId: string | null) {
  const isEdit = Boolean(patientId);

  const [form, setForm] = useState<PatientFormState>(EMPTY_PATIENT_FORM);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [originalContactIds, setOriginalContactIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<PatientFormErrors>({});
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [record, setRecord] = useState<HmsPatient | null>(null);
  const [dirty, setDirty] = useState(false);

  const today = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  const reset = useCallback(() => {
    setForm(EMPTY_PATIENT_FORM);
    setContacts([]);
    setOriginalContactIds([]);
    setErrors({});
    setRecord(null);
    setLoadError(null);
    setDirty(false);
  }, []);

  const loadPatient = useCallback(async () => {
    if (!patientId) {
      reset();
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const patient = await hospitalPatientApi.getById(patientId);
      setRecord(patient);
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
      setDirty(false);
    } catch (err) {
      const message = errorMessage(err);
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [patientId, reset]);

  useEffect(() => {
    void loadPatient();
  }, [loadPatient]);

  const setField = useCallback((key: keyof PatientFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }) as PatientFormState);
    setErrors((prev) => (prev[key] ? ({ ...prev, [key]: undefined } as PatientFormErrors) : prev));
    setDirty(true);
  }, []);

  const addContact = useCallback(() => {
    setContacts((prev) => [...prev, newContactRow()]);
    setDirty(true);
  }, []);

  const removeContact = useCallback((key: string) => {
    setContacts((prev) => prev.filter((row) => row.key !== key));
    setDirty(true);
  }, []);

  const updateContact = useCallback(
    (key: string, patch: Partial<Omit<ContactRow, 'key' | 'id'>>) => {
      setContacts((prev) =>
        prev.map((row) => {
          if (row.key === key) return { ...row, ...patch };
          // At most one primary contact per patient is enforced by a unique index.
          if (patch.is_primary === true) return { ...row, is_primary: false };
          return row;
        })
      );
      setErrors((prev) => (prev.contacts ? { ...prev, contacts: undefined } : prev));
      setDirty(true);
    },
    []
  );

  const validate = useCallback((): PatientFormErrors => {
    const next: PatientFormErrors = {};

    if (!form.full_name.trim()) next.full_name = 'Patient name is required';
    if (!form.mobile.trim()) next.mobile = 'Mobile number is required';

    // A "name" made only of digits and punctuation is a data-entry slip, not
    // a person. Any script's letters satisfy this, so it does not quietly
    // assume English.
    if (form.full_name.trim() && (/\d/.test(form.full_name) || !/\p{L}/u.test(form.full_name))) {
      next.full_name = 'Enter a valid patient name (letters only, no numbers)';
    }

    // Every phone field, not only the required one: a wrong alternate number
    // is exactly as useless as a wrong primary when someone needs calling.
    // Shape is a 10-digit Indian mobile, optionally written with +91 or a
    // leading 0, which is what a registration desk actually types.
    const PHONE_RE = /^(?:\+?91[-\s]?|0)?[6-9]\d{9}$/;
    const phoneFields: Array<[
      'mobile' | 'alternate_mobile' | 'whatsapp_number',
      string,
    ]> = [
      ['mobile', 'Enter a valid 10-digit mobile number'],
      ['alternate_mobile', 'Enter a valid 10-digit alternate number'],
      ['whatsapp_number', 'Enter a valid 10-digit WhatsApp number'],
    ];
    phoneFields.forEach(([field, message]) => {
      const value = form[field].trim().replace(/[\s-]/g, '');
      if (value && !PHONE_RE.test(value)) next[field] = message;
    });

    if (form.postal_code.trim() && !/^\d{6}$/.test(form.postal_code.trim())) {
      next.postal_code = 'PIN code must be 6 digits';
    }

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
  }, [form, contacts, today]);

  const buildPayload = useCallback((): Partial<HmsPatient> => {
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
  }, [form]);

  /**
   * Contacts are written after the patient. Non-primary rows go first so the
   * "one primary per patient" unique index never sees two primaries at once.
   */
  const syncContacts = useCallback(
    async (targetId: string) => {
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
    },
    [contacts, originalContactIds]
  );

  /**
   * Returns the saved patient, or null when validation stopped it. Contact
   * failures are reported separately, because by then the patient itself is
   * already saved and telling the user it failed would be wrong.
   */
  const save = useCallback(async (): Promise<
    { patient: HmsPatient; contactError: string | null } | null
  > => {
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return null;

    setSaving(true);
    try {
      const payload = buildPayload();
      const saved = patientId
        ? await hospitalPatientApi.update(patientId, payload)
        : await hospitalPatientApi.create(payload);

      let contactError: string | null = null;
      try {
        await syncContacts(saved.id);
      } catch (err) {
        contactError = errorMessage(err);
      }

      setRecord(saved);
      setDirty(false);
      return { patient: saved, contactError };
    } finally {
      setSaving(false);
    }
  }, [validate, buildPayload, patientId, syncContacts]);

  return {
    form,
    setField,
    contacts,
    addContact,
    updateContact,
    removeContact,
    errors,
    loading,
    saving,
    loadError,
    record,
    dirty,
    isEdit,
    save,
    reset,
    reload: loadPatient,
  };
}
