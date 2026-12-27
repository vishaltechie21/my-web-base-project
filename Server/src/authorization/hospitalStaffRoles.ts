import { PERMISSION_TO_FEATURE } from './roleEntitlementDefaults.js';

/**
 * The jobs a hospital login can be created for, and what each may do.
 *
 * A caller picks a role by key and never sends permissions, so nobody can use
 * the staff screen to hand out more than the job needs. The role is kept on the
 * shared `users` row: `role = 'other'`, `designation` = the label below.
 */
export interface HospitalStaffRole {
  key: string;
  label: string;
  permissions: readonly string[];
}

const ALL_HOSPITAL_PERMISSIONS = Object.keys(PERMISSION_TO_FEATURE).filter(
  (permission) => PERMISSION_TO_FEATURE[permission] === 'hospital'
);

/** What every hospital job needs to find a patient and know who treats them. */
const COMMON = [
  'module_access_hospital',
  'access_hospital_patients',
  'access_hospital_doctors',
  'access_hospital_departments',
] as const;

export const DOCTOR_ROLE_KEY = 'doctor';
export const MANAGER_ROLE_KEY = 'hospital_manager';

export const HOSPITAL_STAFF_ROLES: readonly HospitalStaffRole[] = [
  {
    key: DOCTOR_ROLE_KEY,
    label: 'Doctor',
    permissions: [
      ...COMMON,
      'access_hospital_medical_history',
      'access_hospital_appointments',
      'manage_hospital_appointments',
      'access_hospital_prescriptions',
      'manage_hospital_prescriptions',
      'access_hospital_lab',
      'manage_hospital_lab',
      'access_hospital_ipd',
      'admit_hospital_patients',
      'discharge_hospital_patients',
    ],
  },
  {
    key: 'nurse',
    label: 'Nurse',
    permissions: [
      ...COMMON,
      'access_hospital_medical_history',
      'access_hospital_appointments',
      'manage_hospital_appointments',
      'access_hospital_prescriptions',
      'access_hospital_lab',
      'access_hospital_ipd',
      'admit_hospital_patients',
    ],
  },
  {
    key: 'receptionist',
    label: 'Receptionist',
    permissions: [
      ...COMMON,
      'manage_hospital_patients',
      'access_hospital_appointments',
      'manage_hospital_appointments',
      'cancel_hospital_appointments',
      'manage_hospital_doctor_schedule',
      'access_hospital_ipd',
      'admit_hospital_patients',
    ],
  },
  {
    key: 'lab_technician',
    label: 'Lab Technician',
    permissions: [
      ...COMMON,
      'access_hospital_lab',
      'manage_hospital_lab',
      'enter_hospital_lab_results',
      'manage_hospital_lab_catalog',
    ],
  },
  {
    key: 'pathologist',
    label: 'Pathologist',
    permissions: [
      ...COMMON,
      'access_hospital_medical_history',
      'access_hospital_lab',
      'manage_hospital_lab',
      'enter_hospital_lab_results',
      'manage_hospital_lab_catalog',
      'approve_hospital_lab_reports',
    ],
  },
  {
    key: 'pharmacist',
    label: 'Pharmacist',
    permissions: [
      ...COMMON,
      'access_hospital_prescriptions',
      'access_hospital_pharmacy',
      'manage_hospital_pharmacy',
      'dispense_hospital_pharmacy',
      'adjust_hospital_stock',
    ],
  },
  {
    key: 'billing',
    label: 'Billing Executive',
    permissions: [
      ...COMMON,
      'access_hospital_appointments',
      'access_hospital_ipd',
      'access_hospital_billing',
      'manage_hospital_billing',
      'collect_hospital_payment',
      'export_hospital_billing',
    ],
  },
  {
    key: MANAGER_ROLE_KEY,
    label: 'Hospital Manager',
    permissions: ALL_HOSPITAL_PERMISSIONS,
  },
];

export function findStaffRole(key: unknown): HospitalStaffRole | null {
  return HOSPITAL_STAFF_ROLES.find((role) => role.key === key) ?? null;
}

export function findStaffRoleByLabel(label: unknown): HospitalStaffRole | null {
  return HOSPITAL_STAFF_ROLES.find((role) => role.label === label) ?? null;
}

/** True when an account holds nothing outside the hospital module. */
export function holdsOnlyHospitalPermissions(permissions: unknown): boolean {
  return (
    Array.isArray(permissions) &&
    permissions.every((permission) => PERMISSION_TO_FEATURE[String(permission)] === 'hospital')
  );
}
