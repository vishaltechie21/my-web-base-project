import { createStaffApi } from '@shared/api/staffApi';
import StaffLogins from '@shared/components/staffLogins/StaffLogins';

const api = createStaffApi('factory');

export default function FactoryStaffPage() {
  return (
    <StaffLogins
      api={api}
      subtitle="Who can sign in to the factory, and what they can do"
      roleHint="The role decides what this person can see and enter."
      emptyHint="Create a login for the store keeper, the supervisor and everyone else who enters work. Workers on piece rate need no login."
    />
  );
}
