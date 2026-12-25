/**
 * Hospital Management — IPD (in-patient department) client types.
 *
 * Kept out of `@hospital/types` on purpose: that file is shared by every
 * hospital screen, and the IPD module is self-contained.
 *
 * These mirror `Server/src/types/hospitalIpd.ts`. Occupancy is derived on the
 * server from the admissions table — no screen writes an "occupied" flag.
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
  department_name?: string | null;
  total_beds?: number;
  occupied_beds?: number;
  available_beds?: number;
  unavailable_beds?: number;
  occupancy_rate?: number;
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
  ward_name?: string | null;
  ward_type?: HmsWardType | null;
  is_occupied?: boolean;
  current_admission_id?: string | null;
  current_patient_id?: string | null;
  current_patient_name?: string | null;
  current_patient_uhid?: string | null;
}

/** Free and in service. The server refuses maintenance and blocked beds. */
export function isAssignable(bed: HmsBed): boolean {
  return !bed.is_occupied && bed.status !== 'maintenance' && bed.status !== 'blocked';
}

export interface HmsBedTransfer {
  id: string;
  admission_id: string;
  from_bed_id: string | null;
  to_bed_id: string;
  moved_at: string;
  reason: string | null;
  from_bed_number: string | null;
  from_ward_name: string | null;
  to_bed_number: string | null;
  to_ward_name: string | null;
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
  patient_name: string | null;
  patient_uhid: string | null;
  patient_mobile: string | null;
  bed_number: string | null;
  ward_id: string | null;
  ward_name: string | null;
  doctor_name: string | null;
  department_name: string | null;
  length_of_stay_days: number;
  /** Only present on the detail endpoint. */
  transfers?: HmsBedTransfer[];
}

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

export interface HmsWardListQuery {
  page?: number;
  limit?: number;
  search?: string;
  wardType?: HmsWardType;
  departmentId?: string;
  is_active?: boolean;
}

export interface HmsBedListQuery {
  page?: number;
  limit?: number;
  wardId?: string;
  status?: HmsBedStatus;
  occupied?: boolean;
  is_active?: boolean;
}

export interface HmsAdmissionListQuery {
  page?: number;
  limit?: number;
  search?: string;
  patientId?: string;
  wardId?: string;
  doctorId?: string;
  status?: HmsAdmissionStatus;
  admissionType?: HmsAdmissionType;
  from?: string;
  to?: string;
}

export const WARD_TYPE_LABELS: Record<HmsWardType, string> = {
  general: 'General',
  semi_private: 'Semi-private',
  private: 'Private',
  deluxe: 'Deluxe',
  icu: 'ICU',
  nicu: 'NICU',
  picu: 'PICU',
  hdu: 'HDU',
  isolation: 'Isolation',
  day_care: 'Day care',
  maternity: 'Maternity',
};

export const BED_STATUS_LABELS: Record<HmsBedStatus, string> = {
  available: 'Available',
  reserved: 'Reserved',
  maintenance: 'Maintenance',
  blocked: 'Blocked',
};

export const ADMISSION_STATUS_LABELS: Record<HmsAdmissionStatus, string> = {
  admitted: 'Admitted',
  discharged: 'Discharged',
  transferred_out: 'Transferred out',
  absconded: 'Absconded',
  expired: 'Expired',
  cancelled: 'Cancelled',
};

export const ADMISSION_TYPE_LABELS: Record<HmsAdmissionType, string> = {
  planned: 'Planned',
  emergency: 'Emergency',
  referral: 'Referral',
  day_care: 'Day care',
  maternity: 'Maternity',
};
