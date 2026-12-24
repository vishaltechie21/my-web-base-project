/**
 * Small formatting helpers shared by the doctor pages.
 *
 * These live inside the doctors module on purpose: each hospital area keeps its
 * own copy rather than reaching across module folders for three one-liners.
 */
import { format, isValid, parseISO } from 'date-fns';
import type { HmsDoctor } from '@hospital/types';

/** Sunday-first, matching `hms_doctor_availability.day_of_week` (0 = Sunday). */
export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const DAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Rupees with exactly two decimals and Indian digit grouping. */
export function formatMoney(value: number | null | undefined): string {
  const amount = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** ISO date or timestamp -> display string. Returns an em dash for empty/bad input. */
export function formatDate(value: string | null | undefined, pattern = 'dd MMM yyyy'): string {
  if (!value) return '—';
  const parsed = parseISO(value);
  return isValid(parsed) ? format(parsed, pattern) : '—';
}

/** `HH:MM` / `HH:MM:SS` wall-clock time -> `09:00 AM`. */
export function formatTimeOfDay(value: string | null | undefined): string {
  if (!value) return '—';
  const [rawHours, rawMinutes] = value.split(':');
  const hours = Number(rawHours);
  const minutes = Number(rawMinutes);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return '—';
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return '—';
  return format(new Date(2000, 0, 1, hours, minutes), 'hh:mm a');
}

/** Trims a stored `HH:MM:SS` down to the `HH:MM` an <input type="time"> expects. */
export function toTimeInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{2}):(\d{2})/.exec(value);
  return match ? `${match[1]}:${match[2]}` : '';
}

/** Up to two initials for the avatar fallback. */
export function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0].charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return `${first}${last}`.toUpperCase();
}

/** Today as `yyyy-MM-dd`, for <input type="date"> defaults. */
export function todayInputValue(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

/** Identity values for a doctor, all of them owned by the joined `users` row. */
export interface DoctorIdentity {
  name: string;
  email: string | null;
  phone: string | null;
  image: string | null;
  departmentName: string | null;
}

/**
 * Reads a non-empty string off a doctor row by key without widening to `any`.
 *
 * Needed because the server currently flattens the joined identity onto
 * `user_name` / `user_email` / ... (see `mapDoctor` in
 * Server/src/services/hospitalDoctorService.ts) while `HmsDoctor` declares the
 * nested `user` object. Reading both keeps the UI correct either way.
 */
function readLooseString(doctor: HmsDoctor, key: string): string | null {
  const value = (doctor as unknown as Record<string, unknown>)[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * The single place the doctor pages read identity from. A doctor is never its
 * own identity: the name, e-mail, phone and avatar all belong to `doctor.user`.
 */
export function doctorIdentity(doctor: HmsDoctor): DoctorIdentity {
  return {
    name: doctor.user?.name?.trim() || readLooseString(doctor, 'user_name') || 'Unnamed user',
    email: doctor.user?.email?.trim() || readLooseString(doctor, 'user_email'),
    phone: doctor.user?.phone?.trim() || readLooseString(doctor, 'user_phone'),
    image: doctor.user?.profile_image?.trim() || readLooseString(doctor, 'user_profile_image'),
    departmentName:
      doctor.department?.name?.trim() || readLooseString(doctor, 'department_name'),
  };
}
