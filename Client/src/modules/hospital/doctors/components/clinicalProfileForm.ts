import type { HmsDoctor, HmsQualification } from '@hospital/types';

/**
 * The clinical half of a doctor record. Identity (name, e-mail, phone, avatar)
 * belongs to the `users` row and is deliberately absent here -- it is never
 * editable through the hospital module.
 */
export interface ClinicalProfileFormState {
  department_id: string;
  registration_no: string;
  specialization: string;
  experience_years: string;
  consultation_fee: string;
  follow_up_fee: string;
  follow_up_window_days: string;
  default_slot_minutes: string;
  languages: string;
  bio: string;
  qualifications: HmsQualification[];
}

export const EMPTY_CLINICAL_FORM: ClinicalProfileFormState = {
  department_id: '',
  registration_no: '',
  specialization: '',
  experience_years: '',
  consultation_fee: '0',
  follow_up_fee: '0',
  follow_up_window_days: '7',
  default_slot_minutes: '15',
  languages: '',
  bio: '',
  qualifications: [],
};

export function clinicalFormFromDoctor(doctor: HmsDoctor): ClinicalProfileFormState {
  return {
    department_id: doctor.department_id ?? '',
    registration_no: doctor.registration_no ?? '',
    specialization: doctor.specialization ?? '',
    experience_years: doctor.experience_years === null ? '' : String(doctor.experience_years),
    consultation_fee: String(doctor.consultation_fee ?? 0),
    follow_up_fee: String(doctor.follow_up_fee ?? 0),
    follow_up_window_days: String(doctor.follow_up_window_days ?? 7),
    default_slot_minutes: String(doctor.default_slot_minutes ?? 15),
    languages: (doctor.languages ?? []).join(', '),
    bio: doctor.bio ?? '',
    qualifications: (doctor.qualifications ?? []).map((entry) => ({ ...entry })),
  };
}

export type ClinicalPayloadResult =
  | { ok: true; payload: Partial<HmsDoctor> }
  | { ok: false; error: string };

function parseWholeNumber(raw: string, label: string, min: number, max: number): number | string {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return `${label} must be a whole number between ${min} and ${max}`;
  }
  return parsed;
}

/** Mirrors the server validation so bad input never costs a round trip. */
export function clinicalFormToPayload(form: ClinicalProfileFormState): ClinicalPayloadResult {
  let experienceYears: number | null = null;
  if (form.experience_years.trim() !== '') {
    const parsed = parseWholeNumber(form.experience_years.trim(), 'Experience', 0, 80);
    if (typeof parsed === 'string') return { ok: false, error: parsed };
    experienceYears = parsed;
  }

  const consultationFee = Number(form.consultation_fee.trim() || '0');
  if (!Number.isFinite(consultationFee) || consultationFee < 0) {
    return { ok: false, error: 'Consultation fee must be 0 or more' };
  }

  const followUpFee = Number(form.follow_up_fee.trim() || '0');
  if (!Number.isFinite(followUpFee) || followUpFee < 0) {
    return { ok: false, error: 'Follow-up fee must be 0 or more' };
  }

  const followUpWindow = parseWholeNumber(
    form.follow_up_window_days.trim() || '0',
    'Follow-up window',
    0,
    3650
  );
  if (typeof followUpWindow === 'string') return { ok: false, error: followUpWindow };

  const slotMinutes = parseWholeNumber(
    form.default_slot_minutes.trim() || '15',
    'Default slot length',
    5,
    240
  );
  if (typeof slotMinutes === 'string') return { ok: false, error: slotMinutes };

  const qualifications: HmsQualification[] = [];
  for (const entry of form.qualifications) {
    const degree = entry.degree.trim();
    if (!degree) continue;
    const institution = entry.institution?.trim();
    const qualification: HmsQualification = { degree };
    if (institution) qualification.institution = institution;
    if (typeof entry.year === 'number' && Number.isInteger(entry.year)) {
      qualification.year = entry.year;
    }
    qualifications.push(qualification);
  }

  return {
    ok: true,
    payload: {
      department_id: form.department_id || null,
      registration_no: form.registration_no.trim() || null,
      specialization: form.specialization.trim() || null,
      experience_years: experienceYears,
      consultation_fee: consultationFee,
      follow_up_fee: followUpFee,
      follow_up_window_days: followUpWindow,
      default_slot_minutes: slotMinutes,
      languages: form.languages
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      bio: form.bio.trim() || null,
      qualifications,
    },
  };
}
