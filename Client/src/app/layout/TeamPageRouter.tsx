import MyTeam from '@admin/manager/pages/MyTeam';

/**
 * Manager / agent / other team routes always use the scoped My Team page.
 * Organization users use MyOrganization via /organization/team directly.
 */
export default function TeamPageRouter() {
  return <MyTeam />;
}
