/**
 * Hospital Management (HMS) — IPD (in-patient department) types.
 *
 * Kept in their own file rather than appended to `types/hospital.ts` so the
 * IPD module can be read, reviewed and changed on its own.
 *
 * Occupancy is never stored. A bed is occupied when an `hms_admissions` row
 * with `status = 'admitted'` points at it, and the database enforces that at
 * most one such row can. `HmsBed.status` is the bed's own serviceability
 * (free, held, out for cleaning) — the two cannot drift because only one of
 * them is written.
 */

export type HmsWardType =
  | 'general'
  | 'semi_private'
  | 'private'
  | 'deluxe'
  | 'icu'
  | 'nicu'
  | 'picu'
  | 'hdu'
  | 'isolation'
  | 'day_care'
  | 'maternity';

export type HmsBedStatus = 'available' | 'reserved' | 'maintenance' | 'blocked';

export type HmsAdmissionStatus =
  | 'admitted'
  | 'discharged'
  | 'transferred_out'
  | 'absconded'
  | 'expired'
  | 'cancelled';

export type HmsAdmissionType = 'planned' | 'emergency' | 'referral' | 'day_care' | 'maternity';

export interface HmsWard {
  id: string;
  organization_id: string;
  name: string;
  code: string | null;
  ward_type: HmsWardType;
  floor: string | null;
  department_id: string | null;
  nurse_station_phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** A ward plus its live bed counts, computed at read time. */
export interface HmsWardWithOccupancy extends HmsWard {
  department_name?: string | null;
  total_beds: number;
  occupied_beds: number;
  available_beds: number;
  /** Beds out of service: maintenance or blocked. */
  unavailable_beds: number;
  occupancy_rate: number;
}

export interface HmsBed {
  id: string;
  organization_id: string;
  ward_id: string;
  bed_number: string;
  status: HmsBedStatus;
  daily_charge: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** A bed plus who is in it, if anyone. */
export interface HmsBedWithOccupancy extends HmsBed {
  ward_name?: string | null;
  ward_type?: HmsWardType | null;
  is_occupied: boolean;
  current_admission_id: string | null;
  current_patient_id: string | null;
  current_patient_name: string | null;
  current_patient_uhid: string | null;
}

export interface HmsAdmission {
  id: string;
  organization_id: string;
  admission_no: string;
  patient_id: string;
  bed_id: string | null;
  admitting_doctor_id: string | null;
  department_id: string | null;
  admitted_at: string;
  expected_discharge_at: string | null;
  discharged_at: string | null;
  status: HmsAdmissionStatus;
  admission_type: HmsAdmissionType;
  reason: string | null;
  diagnosis: string | null;
  discharge_notes: string | null;
  created_at: string;
  updated_at: string;
}

/** An admission with the names a screen needs, resolved in one query. */
export interface HmsAdmissionDetail extends HmsAdmission {
  patient_name: string | null;
  patient_uhid: string | null;
  patient_mobile: string | null;
  bed_number: string | null;
  ward_id: string | null;
  ward_name: string | null;
  doctor_name: string | null;
  department_name: string | null;
  /** Whole days from admission to discharge, or to now while still admitted. */
  length_of_stay_days: number;
}

export interface HmsBedTransfer {
  id: string;
  organization_id: string;
  admission_id: string;
  from_bed_id: string | null;
  to_bed_id: string;
  moved_at: string;
  reason: string | null;
  moved_by: string | null;
  created_at: string;
}

export interface HmsBedTransferDetail extends HmsBedTransfer {
  from_bed_number: string | null;
  from_ward_name: string | null;
  to_bed_number: string | null;
  to_ward_name: string | null;
}

/** An admission with its full move history, newest first. */
export interface HmsAdmissionWithTransfers extends HmsAdmissionDetail {
  transfers: HmsBedTransferDetail[];
}

// --- inputs ----------------------------------------------------------------

export interface HmsWardInput {
  name: string;
  code?: string | null | undefined;
  ward_type?: HmsWardType | undefined;
  floor?: string | null | undefined;
  department_id?: string | null | undefined;
  nurse_station_phone?: string | null | undefined;
  notes?: string | null | undefined;
  is_active?: boolean | undefined;
}

export interface HmsBedInput {
  ward_id: string;
  bed_number: string;
  status?: HmsBedStatus | undefined;
  daily_charge?: number | undefined;
  notes?: string | null | undefined;
  is_active?: boolean | undefined;
}

export interface HmsAdmitInput {
  patient_id: string;
  /** Optional: a patient may be admitted before a bed frees up. */
  bed_id?: string | null | undefined;
  admitting_doctor_id?: string | null | undefined;
  department_id?: string | null | undefined;
  admitted_at?: string | undefined;
  expected_discharge_at?: string | null | undefined;
  admission_type?: HmsAdmissionType | undefined;
  reason?: string | null | undefined;
  diagnosis?: string | null | undefined;
}

export interface HmsTransferInput {
  to_bed_id: string;
  reason?: string | null | undefined;
  moved_at?: string | undefined;
}

export interface HmsDischargeInput {
  discharged_at?: string | undefined;
  status?: Extract<HmsAdmissionStatus, 'discharged' | 'absconded' | 'expired'> | undefined;
  discharge_notes?: string | null | undefined;
  diagnosis?: string | null | undefined;
}

// --- queries ---------------------------------------------------------------

export interface HmsWardListQuery {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  wardType?: HmsWardType | undefined;
  departmentId?: string | undefined;
  isActive?: boolean | undefined;
}

export interface HmsBedListQuery {
  page?: number | undefined;
  limit?: number | undefined;
  wardId?: string | undefined;
  status?: HmsBedStatus | undefined;
  /** `true` returns only free beds, `false` only beds with a patient in them. */
  occupied?: boolean | undefined;
  isActive?: boolean | undefined;
}

export interface HmsAdmissionListQuery {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  patientId?: string | undefined;
  wardId?: string | undefined;
  doctorId?: string | undefined;
  status?: HmsAdmissionStatus | undefined;
  admissionType?: HmsAdmissionType | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

/** The IPD dashboard tile row. */
export interface HmsIpdSummary {
  total_beds: number;
  occupied_beds: number;
  available_beds: number;
  unavailable_beds: number;
  occupancy_rate: number;
  current_admissions: number;
  admissions_today: number;
  discharges_today: number;
  awaiting_bed: number;
}
