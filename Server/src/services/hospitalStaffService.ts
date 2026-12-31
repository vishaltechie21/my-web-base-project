/** Logins for hospital staff. A doctor also gets a clinical profile, which appointments and prescriptions need. */
import { DOCTOR_ROLE_KEY, HOSPITAL_STAFF } from '../authorization/hospitalStaffRoles.js';
import { HospitalDoctorService } from './hospitalDoctorService.js';
import { ModuleStaffService } from './moduleStaffService.js';

export const HospitalStaffService = new ModuleStaffService({
  ...HOSPITAL_STAFF,
  async afterCreate(organizationId, userId, role, body) {
    if (role.key !== DOCTOR_ROLE_KEY) return;
    const clinical = body['doctor'];
    await HospitalDoctorService.createForUser(organizationId, {
      ...(clinical && typeof clinical === 'object' ? (clinical as Record<string, unknown>) : {}),
      user_id: userId,
    });
  },
});
