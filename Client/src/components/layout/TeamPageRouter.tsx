import { usePermissions } from './permissions-context';
import { hasTeamAdminPermission } from '../../utils/teamAccess';
import MyOrganization from '../../pages/organizations/MyOrganization';
import MyTeam from '../../pages/manager/MyTeam';
import Loader from '../Loader';

/**
 * Routes team members to the full org team UI when they have admin permissions,
 * otherwise the scoped "my team" view.
 */
export default function TeamPageRouter() {
  const { hasPermission, isLoading } = usePermissions();

  if (isLoading) {
    return <Loader label="Loading team access..." fullScreen />;
  }

  if (hasTeamAdminPermission(hasPermission)) {
    return <MyOrganization />;
  }

  return <MyTeam />;
}
