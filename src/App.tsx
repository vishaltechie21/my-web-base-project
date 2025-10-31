import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './components/layout/AuthProvider'
import { PermissionProvider } from './components/layout/PermissionProvider'
import { ProtectedRoute } from './components/layout/ProtectedRoute'
import { RoleGuard } from './components/layout/RoleGuard'
import { ErrorBoundary } from './components/ErrorBoundary'
import { SocketProvider } from './components/layout/SocketProvider'
import AppLayout from './components/layout/AppLayout'
import Login from './pages/auth/Login'
import Dashboard from './pages/dashboard/Dashboard'
import Leads from './pages/leads/Leads'
import LeadProfile from './pages/lead_profile/lead_profile'
import LeadWhatsapp from './pages/lead_profile/lead_whatsapp'
import Deals from './pages/deals/Deals'
import AddOrganization from './pages/organizations/AddOrganization'
import Organizations from './pages/organizations/Organizations'
import OrganizationDetails from './pages/organizations/OrganizationDetails'
import OrganizationTokens from './pages/organizations/OrganizationTokens'
import MyOrganization from './pages/organizations/MyOrganization'
import LeadManagement from './pages/lead-management/LeadManagement'
import CreateAssignmentRule from './pages/lead-management/CreateAssignmentRule'

import './App.css'
import LeadForm from './pages/leads/CreateLeads'
import ImportLeads from './pages/leads/ImportLeads'
import MyTeam from './pages/manager/MyTeam'
import ProfileSettings from './pages/profile/ProfileSettings'
import GoogleAdsCallback from './pages/integrations/GoogleAdsCallback'
import MetaAdsCallback from './pages/integrations/MetaAdsCallback'
import LinkedInAdsCallback from './pages/integrations/LinkedInAdsCallback'
import XAdsCallback from './pages/integrations/XAdsCallback'
import TataTeleConfig from './pages/integrations/TataTeleConfig'
import MetaWebhookConfig from './pages/integrations/MetaWebhookConfig'
import CallingPlatforms from './pages/integrations/CallingPlatforms'
import AdPlatforms from './pages/integrations/AdPlatforms'
import WebsiteIntegrations from './pages/integrations/WebsiteIntegrations'
import WebhookIntegrations from './pages/integrations/WebhookIntegrations'
import CallManagementPage from './pages/calls/CallManagement'
import CallDetails from './pages/calls/CallDetails'
import MissedCalls from './pages/calls/MissedCalls'
import CompletedCalls from './pages/calls/CompletedCalls'
import Activities from './pages/activities/Activities'
import PrivacyPolicy from './pages/auth/PrivacyPolicy'
import TermsOfService from './pages/auth/TermsOfService'
import Support from './pages/auth/Support'

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <SocketProvider>
          <AuthProvider>
            <PermissionProvider>
              <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/login" element={<Login />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/support" element={<Support />} />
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
                <Route path="/deals" element={<Deals />} />
                <Route path="/deals/won" element={<Deals />} />
                <Route path="/deals/lost" element={<Deals />} />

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
                <Route path="/lead-management/create" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <CreateAssignmentRule />
                  </RoleGuard>
                } />
                <Route path="/lead-management/edit/:ruleId" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <CreateAssignmentRule />
                  </RoleGuard>
                } />
                <Route path="/leads/new" element={<Navigate to="/leads/create-leads" replace />} />
                <Route path="/leads/create-leads" element={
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
                    <AdPlatforms />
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
                {/* New Integration Subsection Routes */}
                <Route path="/integrations/ad-platforms" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <AdPlatforms />
                  </RoleGuard>
                } />
                <Route path="/integrations/calling" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <CallingPlatforms />
                  </RoleGuard>
                } />
                <Route path="/integrations/website" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <WebsiteIntegrations />
                  </RoleGuard>
                } />
                <Route path="/integrations/webhook" element={
                  <RoleGuard allowedRoles={['organization']}>
                    <WebhookIntegrations />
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
                <Route path="/calls/missed" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <MissedCalls />
                  </RoleGuard>
                } />
                <Route path="/calls/completed" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <CompletedCalls />
                  </RoleGuard>
                } />
                <Route path="/activities" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <Activities />
                  </RoleGuard>
                } />
                <Route path="/activities/closed" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <Activities />
                  </RoleGuard>
                } />
                <Route path="/activities/:taskId" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <Activities />
                  </RoleGuard>
                } />
                <Route path="/activities/new" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <Activities />
                  </RoleGuard>
                } />
                <Route path="/activities/new/:taskType" element={
                  <RoleGuard allowedRoles={['organization', 'manager', 'agent']}>
                    <Activities />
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
        </SocketProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}