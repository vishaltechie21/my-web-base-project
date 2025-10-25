import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './components/layout/AuthProvider'
import { PermissionProvider } from './components/layout/PermissionProvider'
import { ProtectedRoute } from './components/layout/ProtectedRoute'
import { RoleGuard } from './components/layout/RoleGuard'
import { ErrorBoundary } from './components/ErrorBoundary'
import AppLayout from './components/layout/AppLayout'
import Login from './pages/auth/Login'
import Dashboard from './pages/dashboard/Dashboard'
import Leads from './pages/leads/Leads'
import LeadProfile from './pages/lead_profile/lead_profile'
import LeadWhatsapp from './pages/lead_profile/lead_whatsapp'
import AddOrganization from './pages/organizations/AddOrganization'
import Organizations from './pages/organizations/Organizations'
import OrganizationDetails from './pages/organizations/OrganizationDetails'
import OrganizationTokens from './pages/organizations/OrganizationTokens'
import MyOrganization from './pages/organizations/MyOrganization'
import LeadManagement from './pages/lead-management/LeadManagement'

import './App.css'
import CreateLead from './pages/leads/CreateLead'
import LeadForm from './pages/leads/LeadForm'
import ImportLeads from './pages/leads/ImportLeads'
import Managers from './pages/user-management/Managers'
import Agents from './pages/user-management/Users'
import MyTeam from './pages/manager/MyTeam'
import Integrations from './pages/integrations/Integrations'
import Chain from './pages/integrations/Chain'
import ProfileSettings from './pages/profile/ProfileSettings'
import GoogleAdsCallback from './pages/integrations/GoogleAdsCallback'
import MetaAdsCallback from './pages/integrations/MetaAdsCallback'
import LinkedInAdsCallback from './pages/integrations/LinkedInAdsCallback'
import XAdsCallback from './pages/integrations/XAdsCallback'
import TataTeleConfig from './pages/integrations/TataTeleConfig'
import MetaWebhookConfig from './pages/integrations/MetaWebhookConfig'
import CallManagementPage from './pages/calls/CallManagement'
import CallDetails from './pages/calls/CallDetails'

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <PermissionProvider>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/login" element={<Login />} />
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/leads" element={<Leads />} />
                <Route path="/leads/agent/:agentId" element={<Leads />} />
                <Route path="/leads/profile/:id" element={<LeadProfile />} />
                <Route path="/lead_whatsapp/:phoneNumber" element={<LeadWhatsapp />} />
                
                <Route path="/organizations" element={<Organizations />} />
                <Route path="/organizations/new" element={<AddOrganization />} />
                <Route path="/organizations/:id" element={<OrganizationDetails />} />
                <Route path="/organizations/tokens" element={<OrganizationTokens />} />
                <Route path="/my-organization" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <MyOrganization />
                  </RoleGuard>
                } />
                <Route path="/lead-management" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <LeadManagement />
                  </RoleGuard>
                } />
                <Route path="/leads/new" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <CreateLead />
                  </RoleGuard>
                } />
                <Route path="/leads/create-form" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <LeadForm />
                  </RoleGuard>
                } />
                <Route path="/leads/import" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <ImportLeads />
                  </RoleGuard>
                } />
                <Route path="/integrations" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <Integrations />
                  </RoleGuard>
                } />
                <Route path="/integrations/chain" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <Chain />
                  </RoleGuard>
                } />
                <Route path="/integrations/google-ads/callback" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <GoogleAdsCallback />
                  </RoleGuard>
                } />
                <Route path="/integrations/meta-ads/callback" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <MetaAdsCallback />
                  </RoleGuard>
                } />
                <Route path="/integrations/linkedin-ads/callback" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <LinkedInAdsCallback />
                  </RoleGuard>
                } />
                <Route path="/integrations/x-ads/callback" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <XAdsCallback />
                  </RoleGuard>
                } />
                <Route path="/integrations/tata-tele" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <TataTeleConfig />
                  </RoleGuard>
                } />
                <Route path="/integrations/meta-webhook-config" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <MetaWebhookConfig />
                  </RoleGuard>
                } />
                <Route path="/calls" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <CallManagementPage />
                  </RoleGuard>
                } />
                <Route path="/calls/:callId" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <CallDetails />
                  </RoleGuard>
                } />
                <Route path="/user-management/managers" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <Managers />
                  </RoleGuard>
                } />
                <Route path="/user-management/agents" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <Agents />
                  </RoleGuard>
                } />
                <Route path="/manager/my-team" element={
                  <RoleGuard allowedRoles={['manager']}>
                    <MyTeam />
                  </RoleGuard>
                } />
                <Route path="/profile" element={<ProfileSettings />} />
              </Route>
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </PermissionProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
