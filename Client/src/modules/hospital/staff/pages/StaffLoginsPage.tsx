import { createStaffApi } from '@shared/api/staffApi';
import StaffLogins from '@shared/components/staffLogins/StaffLogins';
import HospitalStaffLoginForm from '@hospital/staff/components/HospitalStaffLoginForm';

const api = createStaffApi('hospital');

export default function StaffLoginsPage() {
  return (
    <StaffLogins
      api={api}
      subtitle="Who can sign in to the hospital, and what they can open"
      roleHint="The role decides which hospital screens this person can open."
      emptyHint="Create a login for each doctor, nurse, receptionist and technician."
      deactivateNote="A doctor stays bookable until you also deactivate their doctor profile."
      form={HospitalStaffLoginForm}
    />
  );
}
