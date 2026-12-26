import { AuthorizationContext } from '@core/auth/authorization-context'
import { SocketContext } from '@core/realtime/SocketContextDef'
// Temporary: renders real components with fake data. Deleted after checking.
import { lazy, Suspense, Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import '../src/app/index.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import { applyAccent, readStoredAccent } from '@shared/theme/accent'
import { ThemeProvider } from '@app/providers/ThemeContext'
import { AuthContext } from '@core/auth/auth-context'
import { PermissionsContext } from '@core/auth/permissions-context'
import { ModuleContext } from '@app/providers/module-context'
import ProfileDropdown from '@app/layout/ProfileDropdown'

const today = new Date().toISOString()
const patient = { id: 'p1', full_name: 'Tanmay Krishnamurthy Deshpande', uhid: 'UHID-2026-000123', mobile: '9876543210', gender: 'male' }
const statuses = ['active', 'completed', 'draft', 'cancelled']
const rows = (path: string) => Array.from({ length: 20 }, (_, i) => ({
  ...patient, id: `r${i}`, name: `Paracetamol ${i}`, is_active: true, created_at: today, updated_at: today,
  patient_name: patient.full_name, patient_uhid: patient.uhid, doctor_name: 'Dr. Asha Rao', admission_no: `ADM-${i}`, admission_type: 'planned',
  ward_name: 'General', bed_number: `B${i}`, admitted_at: today, length_of_stay_days: i, item_name: `Paracetamol ${i}`, item_id: `r${i}`,
  status: path.includes('ipd') || path.includes('admission') ? 'admitted' : path.includes('invoice') ? ['issued', 'paid', 'partially_paid', 'draft'][i % 4] : path.includes('lab') ? 'ordered' : path.includes('appointment') ? 'scheduled' : statuses[i % 4],
  movement_type: ['purchase', 'dispense', 'adjustment', 'return'][i % 4], quantity: i % 4 === 1 ? -5 : 10, unit_price: i % 4 === 1 ? 20 : 12,
  invoice_no: `INV-${i}`, invoice_date: today, total_amount: 500, paid_amount: 200, balance_amount: 300, order_no: `LAB-${i}`, ordered_at: today, priority: 'routine',
  prescription_no: `RX-${i}`, prescribed_at: today, follow_up_date: today.slice(0, 10), items: [], scheduled_at: today, price: 250, code: `T${i}`, category: 'Tablet', unit: 'strip', total_stock: 40, reorder_level: 10,
}))
const realFetch = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input)
  if (!url.includes('/api/')) return realFetch(input, init)
  const isStats = /dashboard|stats|summary/.test(url)
  const body = isStats ? { success: true, data: {} } : { success: true, data: rows(url), total: 20, page: 1, limit: 20, totalPages: 1 }
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
}

const page = (load: () => Promise<{ default: React.ComponentType<never> }>) => lazy(load as never) as React.ComponentType<Record<string, unknown>>
import Swal from 'sweetalert2'
import '../src/app/toast.css'
import { toast, ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
const Layout = page(() => import('@app/layout/AppLayout') as never)
import { TabsProvider } from '@app/providers/TabsContext'
import { FeatureProvider } from '@app/providers/FeatureProvider'
import { FormProvider } from '@app/providers/FormContext'
import { CallProvider } from '@app/providers/CallContext'
import '../src/app/App.css'
const shell = (name: string) => name.startsWith('shell-') ? <AuthorizationContext.Provider value={{ bundle: null, isLoading: false, refreshAuthorization: async () => {}, hasLegacyPermission: () => true, can: () => true, isAuthEnforced: false }}><SocketContext.Provider value={{ socket: null, isConnected: false } as never}><CallProvider><FeatureProvider><FormProvider><TabsProvider><Layout /></TabsProvider></FormProvider></FeatureProvider></CallProvider></SocketContext.Provider></AuthorizationContext.Provider> : name === 'popup' ? <><div className="p-4"><button className="bg-primary text-white px-3 py-2">Save</button> <a href="#x" className="bg-primary text-white px-3 py-2 rounded-lg">Link button</a></div><ToastContainer className="app-toasts" position="bottom-center" /></> : null
if (location.search.includes('popup')) setTimeout(() => { void Swal.fire({ title: 'Delete this?', text: 'You cannot undo this.', icon: 'warning', showCancelButton: true, confirmButtonColor: 'var(--color-primary)', cancelButtonColor: 'var(--color-gray-500)' }); toast.success('Saved'); toast.error('Failed') }, 800)
const views: Record<string, ReactNode> = {
  dropdown: <div className="flex justify-end p-2"><ProfileDropdown userData={{ name: 'Vishray Technology', role: 'admin' as never, profileImage: null }} formatRoleLabel={() => 'Organization Administrator'} /></div>,
}
const pages: Record<string, [React.ComponentType<Record<string, unknown>>, Record<string, unknown>?]> = {
  lab: [page(() => import('@hospital/lab/components/NewLabOrderModal') as never), { open: true, onClose: () => {}, onCreated: () => {}, initialPatient: patient }],
  labempty: [page(() => import('@hospital/lab/components/NewLabOrderModal') as never), { open: true, onClose: () => {}, onCreated: () => {} }],
  admissions: [page(() => import('@hospital/ipd/pages/AdmissionListPage') as never)],
  movements: [page(() => import('@hospital/pharmacy/pages/StockMovementsPage') as never)],
  followups: [page(() => import('@hospital/prescriptions/pages/FollowUpsPage') as never)],
  dashboard: [page(() => import('@hospital/dashboard/pages/HospitalDashboard') as never)],
  dispense: [page(() => import('@hospital/pharmacy/pages/DispensePage') as never)],
  laborders: [page(() => import('@hospital/lab/pages/LabOrderListPage') as never)],
  invoices: [page(() => import('@hospital/billing/pages/InvoiceListPage') as never)],
  patientform: [page(() => import('@hospital/patients/pages/PatientFormPage') as never)],
  login: [page(() => import('@app/pages/auth/Login') as never)],
}
class Catch extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}
  static getDerivedStateFromError(error: Error) { return { error } }
  render() { return this.state.error ? <pre id="crash">{String(this.state.error.message)}</pre> : this.props.children }
}
applyAccent(readStoredAccent())
const view = new URLSearchParams(location.search).get('view') ?? 'dropdown'
const [Page, props] = pages[view] ?? []
const user = { id: 'u1', email: 'user@example.test', user_metadata: { name: 'Test', role: 'admin' } }
createRoot(document.getElementById('root')!).render(
  <Catch><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[{ crm: '/dashboard', hrms: '/hrms/dashboard', hospital: '/hospital/dashboard', accounts: '/accounts/dashboard' }[view.replace('shell-', '')] ?? '/']}>
    <AuthContext.Provider value={{ session: view === 'login' ? null : { user }, user: view === 'login' ? null : user, loading: false, isAuthenticated: view !== 'login', currentRole: 'admin', signInWithPassword: async () => ({}), signOut: async () => {} }}>
      <PermissionsContext.Provider value={{ user: null, permissions: [], hasPermission: () => true, isLoading: false, refreshPermissions: async () => {} }}>
        <ModuleContext.Provider value={{ activeModule: (view.startsWith('shell-') ? view.slice(6) : 'hospital') as never, setActiveModule: () => {}, switchToModule: () => {} }}>
          <ThemeProvider><Suspense fallback="loading">{Page ? <Page {...props} /> : shell(view) ?? views[view]}</Suspense></ThemeProvider>
        </ModuleContext.Provider>
      </PermissionsContext.Provider>
    </AuthContext.Provider>
  </MemoryRouter></QueryClientProvider></Catch>,
)
