import { API_BASE_URL } from '@core/http/api';

export interface PublicDoctorQualification {
  degree: string;
  institution?: string;
  year?: number;
}

export interface PublicDoctorScheduleItem {
  id: string;
  day_of_week: number;
  start_time: string | null;
  end_time: string | null;
  consultation_mode: 'opd' | 'online' | 'both';
  location: string | null;
}

export interface PublicDoctorProfile {
  id: string;
  name: string;
  profile_image: string | null;
  specialization: string | null;
  department_name: string | null;
  registration_no: string | null;
  qualifications: PublicDoctorQualification[];
  experience_years: number | null;
  consultation_fee: number;
  follow_up_fee: number;
  follow_up_window_days: number;
  default_slot_minutes: number;
  languages: string[];
  bio: string | null;
  hospital: {
    name: string;
    profile_image: string | null;
    phone: string | null;
    email: string | null;
  };
  weekly_schedule: PublicDoctorScheduleItem[];
}

export interface PublicDoctorSlot {
  start_at: string;
  end_at: string;
  slot_minutes: number;
  is_available: boolean;
  consultation_mode: 'opd' | 'online' | 'both';
}

export interface PublicBookingInput {
  start_at: string;
  full_name: string;
  mobile: string;
  age_years: string;
  gender: string;
  consultation_mode: 'opd' | 'online';
  reason: string;
}

export interface PublicBooking {
  appointment_no: string;
  start_at: string;
  slot_minutes: number;
  consultation_mode: 'opd' | 'online';
}

/** `slotTaken` means the slot list on screen is out of date. */
export class PublicBookingError extends Error {
  readonly slotTaken: boolean;

  constructor(message: string, slotTaken: boolean) {
    super(message);
    this.name = 'PublicBookingError';
    this.slotTaken = slotTaken;
  }
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export function buildPublicDoctorUrl(doctorId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/dr/${doctorId}`;
}

export const publicHospitalDoctorApi = {
  async getProfile(doctorId: string): Promise<PublicDoctorProfile> {
    const response = await fetch(
      `${API_BASE_URL}/api/public/hospital/doctors/${encodeURIComponent(doctorId)}`
    );
    const body = (await response.json().catch(() => null)) as ApiResponse<PublicDoctorProfile> | null;
    if (!response.ok || !body?.success || !body.data) {
      throw new Error(body?.error || 'Doctor profile not found');
    }
    return body.data;
  },

  async getSlots(doctorId: string, date: string): Promise<PublicDoctorSlot[]> {
    const response = await fetch(
      `${API_BASE_URL}/api/public/hospital/doctors/${encodeURIComponent(doctorId)}/slots?date=${encodeURIComponent(date)}`
    );
    const body = (await response.json().catch(() => null)) as ApiResponse<PublicDoctorSlot[]> | null;
    if (!response.ok || !body?.success || !body.data) {
      throw new Error(body?.error || 'Could not load available slots');
    }
    return body.data;
  },

  async book(doctorId: string, input: PublicBookingInput): Promise<PublicBooking> {
    const response = await fetch(
      `${API_BASE_URL}/api/public/hospital/doctors/${encodeURIComponent(doctorId)}/appointments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    ).catch(() => {
      throw new PublicBookingError('No connection. Check your internet and try again.', false);
    });
    const body = (await response.json().catch(() => null)) as ApiResponse<PublicBooking> | null;
    if (!response.ok || !body?.success || !body.data) {
      throw new PublicBookingError(
        body?.error || 'Could not book the appointment. Please try again.',
        response.status === 409
      );
    }
    return body.data;
  },
};
