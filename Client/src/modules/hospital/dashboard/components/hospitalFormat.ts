import { formatMoney, formatCount, formatDate, formatTime, formatDateTime, toDate, errorMessage, DASH } from '@shared/utils/formatters';
export { formatMoney, formatCount, formatDate, formatTime, formatDateTime, toDate, errorMessage, DASH };
/**
 * Formatting helpers shared by the hospital module pages.
 *
 * Money is always rendered in rupees with two decimals, dates always go
 * through date-fns, and `errorMessage` gives every catch block the same
 * fallback text so the toasts stay consistent.
 */
import { format } from 'date-fns';
import type { HmsDoctor, HmsGender, HmsPatient } from '@hospital/types';

/** Placeholder for a value the API did not send. */


/** Parses an API date (`2026-01-31` or a full ISO timestamp). */




/** `yyyy-MM-dd`, the shape every hospital endpoint accepts for a date filter. */
export function dayKey(value: Date | string | null | undefined): string {
  const parsed = value instanceof Date ? value : toDate(value);
  return parsed ? format(parsed, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd');
}

/**
 * Numeric columns can arrive as strings from the database driver, so coerce
 * before formatting rather than trusting the declared type at runtime.
 */


export const GENDER_LABELS: Record<HmsGender, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  unknown: 'Unknown',
};

export function genderLabel(gender: HmsGender | string | null | undefined): string {
  if (!gender) return DASH;
  return GENDER_LABELS[gender as HmsGender] ?? String(gender);
}

type AgeSource = Pick<HmsPatient, 'computed_age' | 'age_years'>;

/** `computed_age` is derived from the DOB server side and wins when present. */
export function patientAge(patient: AgeSource): number | null {
  if (typeof patient.computed_age === 'number') return patient.computed_age;
  if (typeof patient.age_years === 'number') return patient.age_years;
  return null;
}

export function ageGenderLabel(
  patient: AgeSource & Pick<HmsPatient, 'gender'>
): string {
  const age = patientAge(patient);
  const gender = genderLabel(patient.gender);
  if (age === null) return gender;
  return `${age} yrs · ${gender}`;
}

/** A doctor is a user row, so the display name comes from the join. */
export function doctorLabel(doctor: HmsDoctor): string {
  const name = doctor.user?.name?.trim() || 'Unnamed doctor';
  const specialisation = doctor.specialization?.trim() || doctor.department?.name?.trim();
  return specialisation ? `${name} · ${specialisation}` : name;
}

/** Shared input styling so every hospital form field stays compact (ERP density). */
export const INPUT_CLASS =
  'w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs leading-tight text-neutral-900 placeholder-neutral-400 outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary/30 disabled:bg-neutral-100 disabled:text-neutral-500';

export const PRIMARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50';

export const SECONDARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50';
