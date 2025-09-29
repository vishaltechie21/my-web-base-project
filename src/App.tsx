import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './components/layout/AuthProvider'
import { PermissionProvider } from './components/layout/PermissionProvider'
import { ProtectedRoute } from './components/layout/ProtectedRoute'
import { ErrorBoundary } from './components/ErrorBoundary'
import AppLayout from './components/layout/AppLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Leads from './pages/Leads'
import AddOrganization from './pages/AddOrganization'
import Organizations from './pages/Organizations'
import SuperAdminManagement from './pages/SuperAdminManagement'
import SuperAdminDashboard from './pages/SuperAdminDashboard'

import './App.css'
import CreateLead from './pages/Lead/CreateLead'
import LeadForm from './pages/Lead/LeadForm'
import ImportLeads from './pages/Lead/ImportLeads'
import SubAdmins from './pages/team/SubAdmins'
import Users from './pages/team/Users'
import Integrations from './pages/Integrations'
import GoogleAdsCallback from './pages/GoogleAdsCallback'
import MetaAdsCallback from './pages/MetaAdsCallback'
import LinkedInAdsCallback from './pages/LinkedInAdsCallback'
import XAdsCallback from './pages/XAdsCallback'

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
                <Route path="/organizations" element={<Organizations />} />
                <Route path="/organizations/new" element={<AddOrganization />} />
                <Route path="/super-admin-management" element={<SuperAdminManagement />} />
                <Route path="/super-admin-dashboard" element={<SuperAdminDashboard />} />
                <Route path="/leads/new" element={<CreateLead />} />
                <Route path="/leads/create-form" element={<LeadForm />} />
                <Route path="/leads/import" element={<ImportLeads />} />
            <Route path="/integrations" element={<Integrations />} />
            <Route path="/integrations/google-ads/callback" element={<GoogleAdsCallback />} />
            <Route path="/integrations/meta-ads/callback" element={<MetaAdsCallback />} />
            <Route path="/integrations/linkedin-ads/callback" element={<LinkedInAdsCallback />} />
            <Route path="/integrations/x-ads/callback" element={<XAdsCallback />} />
                <Route path="/team/sub-admins" element={<SubAdmins />} />
                <Route path="/team/users" element={<Users />} />
              </Route>
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </PermissionProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
