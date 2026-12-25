import { createCrudHooks } from '@shared/hooks/createCrudHooks'
import {
  hospitalAppointmentApi,
  hospitalDepartmentApi,
  hospitalDoctorApi,
  hospitalPatientApi,
  hospitalPrescriptionApi,
} from '@shared/api/hospitalApi'
import type {
  HmsAppointment,
  HmsDepartment,
  HmsDoctor,
  HmsListQuery,
  HmsPatient,
  HmsPrescription,
} from '@hospital/types'

/**
 * React Query hooks for the hospital entities.
 *
 * One line each, because `createCrudHooks` builds the list, detail, create,
 * update and remove hooks from the API client the module already had. The
 * domain string is the root of the query key, so invalidating one entity never
 * disturbs another.
 *
 * Appointments and prescriptions have no `remove` — they are cancelled through
 * their own status endpoints, not deleted — so calling `useRemove` on those
 * throws rather than silently doing nothing.
 *
 * Lab, pharmacy and billing are deliberately absent: their clients are grouped
 * by sub-resource rather than the flat five methods, so they need hooks of
 * their own rather than a forced fit.
 */

export const patientQueries = createCrudHooks<HmsPatient, HmsListQuery>(
  'hms-patients',
  hospitalPatientApi
)

export const doctorQueries = createCrudHooks<HmsDoctor, HmsListQuery>(
  'hms-doctors',
  hospitalDoctorApi
)

export const departmentQueries = createCrudHooks<HmsDepartment, HmsListQuery>(
  'hms-departments',
  hospitalDepartmentApi
)

export const appointmentQueries = createCrudHooks<HmsAppointment, HmsListQuery>(
  'hms-appointments',
  hospitalAppointmentApi
)

export const prescriptionQueries = createCrudHooks<HmsPrescription, HmsListQuery>(
  'hms-prescriptions',
  hospitalPrescriptionApi
)
