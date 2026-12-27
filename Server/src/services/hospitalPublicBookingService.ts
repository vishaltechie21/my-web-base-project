/**
 * Online booking from a doctor's public page (`/dr/:id`).
 *
 * The caller is not signed in, so nothing here trusts them: the organization
 * comes from the doctor row, the time must be a slot the doctor really offers,
 * and the reply never says whether the patient was already registered.
 */
import { supabase } from '../config/database.js';
import { ServiceError } from '../utils/serviceHelpers.js';
import { HospitalAppointmentService } from './hospitalAppointmentService.js';
import { HospitalDoctorService } from './hospitalDoctorService.js';
import { HospitalPatientService } from './hospitalPatientService.js';

/** Upcoming appointments one mobile number may hold in one hospital. */
const MAX_UPCOMING_PER_MOBILE = 3;
/** How far ahead the public page may book. */
const MAX_DAYS_AHEAD = 60;

const IST_OFFSET_MS = 330 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const GENDERS = ['male', 'female', 'other', 'unknown'];

export interface PublicBookingResult {
  appointment_no: string;
  start_at: string;
  slot_minutes: number;
  consultation_mode: 'opd' | 'online';
}

function text(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function normalizeName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

export class HospitalPublicBookingService {
  static async book(
    doctorId: string,
    input: Record<string, unknown>
  ): Promise<PublicBookingResult> {
    const fullName = text(input['full_name'], 120).replace(/\s+/g, ' ');
    if (!fullName) throw new ServiceError('Please enter the patient name', 400);

    const digits = text(input['mobile'], 20).replace(/\D/g, '');
    const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new ServiceError('Please enter a valid 10-digit mobile number', 400);
    }

    const rawAge = String(input['age_years'] ?? '').trim();
    const age = Number(rawAge);
    if (!/^\d{1,3}$/.test(rawAge) || age > 130) {
      throw new ServiceError('Please enter a valid age', 400);
    }

    const gender = text(input['gender'], 10) || 'unknown';
    if (!GENDERS.includes(gender)) throw new ServiceError('Please choose a valid gender', 400);

    const startMs = Date.parse(text(input['start_at'], 40));
    if (!Number.isFinite(startMs)) throw new ServiceError('Please choose a time slot', 400);
    if (startMs > Date.now() + MAX_DAYS_AHEAD * MS_PER_DAY) {
      throw new ServiceError(`Online booking is open for the next ${MAX_DAYS_AHEAD} days only`, 400);
    }

    // The same list the patient picked from, read again now.
    const istDate = new Date(startMs + IST_OFFSET_MS).toISOString().slice(0, 10);
    const slots = await HospitalDoctorService.getPublicSlots(doctorId, istDate);
    const slot = slots.find((item) => Date.parse(item.start_at) === startMs);
    if (!slot?.is_available) {
      throw new ServiceError('This time was just taken. Please choose another slot.', 409);
    }

    const mode =
      slot.consultation_mode === 'both'
        ? input['consultation_mode'] === 'online'
          ? 'online'
          : 'opd'
        : slot.consultation_mode;

    const { data: doctor, error: doctorError } = await supabase
      .from('hms_doctors')
      .select('organization_id, department_id')
      .eq('id', doctorId)
      .eq('is_active', true)
      .maybeSingle();
    if (doctorError) throw doctorError;
    if (!doctor) throw new ServiceError('Doctor not found', 404);
    const organizationId = doctor.organization_id as string;

    const patientId = await this.resolvePatient(organizationId, { fullName, mobile, age, gender });

    const reason = text(input['reason'], 300);
    const appointment = await HospitalAppointmentService.createAppointment(organizationId, null, {
      patient_id: patientId,
      doctor_id: doctorId,
      department_id: doctor.department_id ?? null,
      scheduled_at: slot.start_at,
      duration_minutes: slot.slot_minutes,
      appointment_type: 'consultation',
      consultation_mode: mode,
      reason: reason ? `Online booking: ${reason}` : 'Online booking',
    });

    return {
      appointment_no: appointment.appointment_no,
      start_at: slot.start_at,
      slot_minutes: slot.slot_minutes,
      consultation_mode: mode,
    };
  }

  /**
   * The patient with this mobile AND name, or a new one. A family often shares
   * a number, so the mobile alone does not identify anyone.
   */
  private static async resolvePatient(
    organizationId: string,
    details: { fullName: string; mobile: string; age: number; gender: string }
  ): Promise<string> {
    const { mobile } = details;
    const { data, error } = await supabase
      .from('hms_patients')
      .select('id, full_name, is_active')
      .eq('organization_id', organizationId)
      .in('mobile', [mobile, `+91${mobile}`, `91${mobile}`, `0${mobile}`, `+91 ${mobile}`])
      .limit(50);
    if (error) throw error;

    const sameMobile = (data ?? []) as Array<{ id: string; full_name: string; is_active: boolean }>;

    if (sameMobile.length > 0) {
      const { count, error: countError } = await supabase
        .from('hms_appointments')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .in('patient_id', sameMobile.map((patient) => patient.id))
        .in('status', ['scheduled', 'confirmed'])
        .gte('scheduled_at', new Date().toISOString());
      if (countError) throw countError;
      if ((count ?? 0) >= MAX_UPCOMING_PER_MOBILE) {
        throw new ServiceError(
          'This mobile number already has the maximum number of upcoming appointments. Please call the hospital.',
          422
        );
      }
    }

    const wanted = normalizeName(details.fullName);
    const existing = sameMobile.find(
      (patient) => patient.is_active !== false && normalizeName(patient.full_name) === wanted
    );
    if (existing) return existing.id;

    const created = await HospitalPatientService.createPatient(organizationId, null, {
      full_name: details.fullName,
      mobile,
      age_years: details.age,
      gender: details.gender,
    });
    return created.id;
  }
}
