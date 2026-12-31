import { permissionsOfModule, type ModuleStaffRoles } from './moduleStaffRoles.js';

/** The jobs a hospital login can be created for, and what each may do. */

/** What every hospital job needs to find a patient and know who treats them. */
const COMMON = [
  'module_access_hospital',
  'access_hospital_patients',
  'access_hospital_doctors',
  'access_hospital_departments',
] as const;

export const DOCTOR_ROLE_KEY = 'doctor';
const MANAGER_ROLE_KEY = 'hospital_manager';

const ROLES: ModuleStaffRoles['roles'] = [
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
    permissions: permissionsOfModule('hospital'),
  },
];

export const HOSPITAL_STAFF: ModuleStaffRoles = {
  module: 'hospital',
  moduleLabel: 'Hospital',
  roles: ROLES,
  managerRole: MANAGER_ROLE_KEY,
  // A doctor's appointments and prescriptions hang off the clinical profile.
  fixedRole: DOCTOR_ROLE_KEY,
};
