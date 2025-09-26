import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './components/layout/AuthProvider'
import { ProtectedRoute } from './components/layout/ProtectedRoute'
import { ErrorBoundary } from './components/ErrorBoundary'
import AppLayout from './components/layout/AppLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Leads from './pages/Leads'
import AddOrganization from './pages/AddOrganization'
import Organizations from './pages/Organizations'

import './App.css'
import CreateLead from './pages/Lead/CreateLead'
import LeadForm from './pages/Lead/LeadForm'
import ImportLeads from './pages/Lead/ImportLeads'
import SubAdmins from './pages/team/SubAdmins'
import Users from './pages/team/Users'

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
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
              <Route path="/leads/new" element={<CreateLead />} />
              <Route path="/leads/create-form" element={<LeadForm />} />
              <Route path="/leads/import" element={<ImportLeads />} />
              <Route path="/team/sub-admins" element={<SubAdmins />} />
              <Route path="/team/users" element={<Users />} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
