import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthorizedRoute } from './guards/AuthorizedRoute';
import { RoleOnlyRoute } from './guards/RoleOnlyRoute';
import TeamPageRouter from '@app/layout/TeamPageRouter';

const PermissionsPage = lazy(() => import('@admin/permissions/pages/PermissionsPage'));
const AddOrganization = lazy(() => import('@admin/organizations/pages/AddOrganization'));
const Organizations = lazy(() => import('@admin/organizations/pages/Organizations'));
const OrganizationDetails = lazy(() => import('@admin/organizations/pages/OrganizationDetails'));
const OrganizationTokens = lazy(() => import('@admin/organizations/pages/OrganizationTokens'));
const MyOrganization = lazy(() => import('@admin/organizations/pages/MyOrganization'));
const CreateUser = lazy(() => import('@admin/organizations/pages/CreateUser'));
const UsersList = lazy(() => import('@admin/users/pages/UsersList'));
const ManageChannelPartners = lazy(() => import('@admin/users/pages/ManageChannelPartners'));
const ManageIndependentTeam = lazy(() => import('@admin/users/pages/ManageIndependentTeam'));
const ProfileSettings = lazy(() => import('@admin/profile/pages/ProfileSettings'));
const PrintFormatsPage = lazy(() => import('@admin/print-formats/pages/PrintFormatsPage'));
const DatabaseStudio = lazy(() => import('@admin/database-studio/pages/DatabaseStudio'));
const ManageInventory = lazy(() => import('@admin/manager/pages/ManageInventory'));
const OrganizationAnalyticsCRM = lazy(() => import('@admin/analytics/pages/Analytics'));
const OrganizationHrList = lazy(() => import('@admin/organizations/pages/hr/HrList'));
const CreateHr = lazy(() => import('@admin/organizations/pages/hr/CreateHr'));
const AssignHr = lazy(() => import('@admin/organizations/pages/hr/AssignHr'));
const FeedbackList = lazy(() => import('@admin/feedback/pages/FeedbackList'));
const CreateFeedback = lazy(() => import('@admin/feedback/pages/CreateFeedback'));
const FeedbackDetail = lazy(() => import('@admin/feedback/pages/FeedbackDetail'));
const PlanManagement = lazy(() => import('@admin/subscriptions/pages/PlanManagement'));
const ClientSubscriptions = lazy(() => import('@admin/subscriptions/pages/ClientSubscriptions'));
const CreateSubscription = lazy(() => import('@admin/subscriptions/pages/CreateSubscription'));
const SubscriptionRequests = lazy(() => import('@admin/subscriptions/pages/SubscriptionRequests'));
const MySubscription = lazy(() => import('@admin/subscriptions/pages/MySubscription'));
const PropertyAnalyticsDetail = lazy(() => import('@admin/analytics/pages/PropertyAnalyticsDetail'));
const AnalyticsMetricDetail = lazy(() => import('@admin/analytics/pages/AnalyticsMetricDetail'));
const CommunicationsTest = lazy(() => import('@admin/tools/pages/CommunicationsTest'));
const ActiveSessions = lazy(() => import('@admin/sessions/pages/ActiveSessions'));
const ActivityLogs = lazy(() => import('@admin/sessions/pages/ActivityLogs'));
const ReportsPage = lazy(() => import('@admin/sessions/pages/Reports'));

export default function AdminRoutes() {
  return (
    <Routes>
      <Route
        path="/permission"
        element={
          <AuthorizedRoute
            feature="team_management"
            permissionBypass={["module_access_team"]}
            permissionExemptRoles={[
              "organization",
              "administrator",
              "other",
            ]}
          >
            <PermissionsPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/my-team"
        element={
          <AuthorizedRoute
            feature="team_management"
            permissionBypass={["module_access_team"]}
          >
            <TeamPageRouter />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/team/create"
        element={
          <AuthorizedRoute
            feature="team_management"
            permissionBypass={[
              "add_agents",
              "add_managers",
              "create_employees",
            ]}
          >
            <CreateUser />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/tools/notification"
        element={
          <AuthorizedRoute
            permissionExemptRoles={["administrator"]}
          >
            <CommunicationsTest />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organizations"
        element={<Organizations />}
      />
      <Route
        path="/organizations/create"
        element={
          <RoleOnlyRoute roles={["administrator"]}>
            <AddOrganization />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/organizations/updateAdmin"
        element={<Navigate to="/organizations/create" replace />}
      />
      <Route
        path="/organizations/:id"
        element={<OrganizationDetails />}
      />
      <Route
        path="/organizations/tokens"
        element={<OrganizationTokens />}
      />
      <Route
        path="/my-organization"
        element={
          <AuthorizedRoute
            feature="team_management"
          >
            <MyOrganization />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/my-organization/:id"
        element={
          <AuthorizedRoute
            feature="team_management"
          >
            <MyOrganization />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organizations/:id/team"
        element={
          <AuthorizedRoute
            feature="team_management"
          >
            <MyOrganization />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/team/create"
        element={
          <AuthorizedRoute
            feature="team_management"
            permissionBypass={[
              "add_agents",
              "add_managers",
              "create_employees",
            ]}
          >
            <CreateUser />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/manage-inventory"
        element={
          <AuthorizedRoute
            feature="units"
          >
            <ManageInventory />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/subscriptions/plans"
        element={
          <RoleOnlyRoute roles={["administrator"]}>
            <PlanManagement />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/subscriptions/active"
        element={
          <RoleOnlyRoute roles={["administrator"]}>
            <ClientSubscriptions />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/subscriptions/create"
        element={
          <RoleOnlyRoute roles={["administrator"]}>
            <CreateSubscription />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/subscriptions/requests"
        element={
          <RoleOnlyRoute roles={["administrator"]}>
            <SubscriptionRequests />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/my-subscription"
        element={
          <RoleOnlyRoute roles={["organization"]}>
            <MySubscription />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/profile"
        element={<ProfileSettings />}
      />
      <Route
        path="/org/hr/list"
        element={
          <AuthorizedRoute
            feature="hrms_employees"
          >
            <OrganizationHrList />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/org/hr/create"
        element={
          <AuthorizedRoute
            feature="hrms_employees"
          >
            <CreateHr />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/org/hr/assign"
        element={
          <AuthorizedRoute
            feature="hrms_employees"
          >
            <AssignHr />
          </AuthorizedRoute>
        }
      />
      <Route path="/feedback" element={<FeedbackList />} />
      <Route
        path="/feedback/create"
        element={<CreateFeedback />}
      />
      <Route
        path="/feedback/:id"
        element={<FeedbackDetail />}
      />
      <Route
        path="/organization/team"
        element={
          <AuthorizedRoute
            feature="team_management"
          >
            <MyOrganization />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/team/create"
        element={
          <AuthorizedRoute
            feature="team_management"
            permissionBypass={[
              "add_agents",
              "add_managers",
              "create_employees",
            ]}
          >
            <CreateUser />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/analytics"
        element={
          <AuthorizedRoute
            feature="analytics"
          >
            <OrganizationAnalyticsCRM />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/analytics/property/:id"
        element={
          <AuthorizedRoute
            feature="analytics"
          >
            <PropertyAnalyticsDetail />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/analytics/metric/:type"
        element={
          <AuthorizedRoute
            feature="analytics"
          >
            <AnalyticsMetricDetail />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/organizations"
        element={
          <AuthorizedRoute
          >
            <Organizations />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/organizations/create"
        element={
          <RoleOnlyRoute roles={["administrator"]}>
            <AddOrganization />
          </RoleOnlyRoute>
        }
      />
      <Route
        path="/superadmin/organizations/alsdmlaiwwo4gdfogoenereo"
        element={<Navigate to="/superadmin/organizations/create" replace />}
      />
      <Route
        path="/superadmin/organizations/tokens"
        element={
          <AuthorizedRoute
          >
            <OrganizationTokens />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/users"
        element={
          <AuthorizedRoute
          >
            <UsersList />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/channel-partners"
        element={
          <AuthorizedRoute
          >
            <ManageChannelPartners />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/independent-team"
        element={
          <AuthorizedRoute
          >
            <ManageIndependentTeam />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/channel-partners"
        element={
          <AuthorizedRoute
          >
            <ManageChannelPartners />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/organization/independent-team"
        element={
          <AuthorizedRoute
          >
            <ManageIndependentTeam />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/superadmin/analytics"
        element={
          <AuthorizedRoute
            feature="analytics"
          >
            <OrganizationAnalyticsCRM />
          </AuthorizedRoute>
        }
      />
      <Route path="/active-sessions" element={
        <AuthorizedRoute
          permissions="access_team_sessions"
          permissionExemptRoles={['organization', 'administrator']}
          module="sessions"
          action="view"
        >
          <ActiveSessions />
        </AuthorizedRoute>
      } />
      <Route path="/performance-reports" element={
        <AuthorizedRoute
          permissions="access_performance_reports"
          permissionExemptRoles={['organization', 'administrator']}
          module="sessions"
          action="reports"
        >
          <ReportsPage />
        </AuthorizedRoute>
      } />
      <Route path="/settings/print-formats" element={
        <RoleOnlyRoute roles={['administrator']}>
          <PrintFormatsPage />
        </RoleOnlyRoute>
      } />
      <Route path="/settings/database-studio" element={
        <RoleOnlyRoute roles={['administrator']}>
          <DatabaseStudio />
        </RoleOnlyRoute>
      } />
      <Route path="/activity-logs" element={
        <AuthorizedRoute
        >
          <ActivityLogs />
        </AuthorizedRoute>
      } />
    </Routes>
  );
}
