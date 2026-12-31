import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { HospitalAccessGuard } from './guards/HospitalAccessGuard';

const HospitalDashboard = lazy(() => import('@hospital/dashboard/pages/HospitalDashboard'));

const PatientWorkbenchPage = lazy(() => import('@hospital/patients/PatientWorkbenchPage'));
const PatientFormPage = lazy(() => import('@hospital/patients/pages/PatientFormPage'));
const PatientDetailPage = lazy(() => import('@hospital/patients/pages/PatientDetailPage'));

const AppointmentListPage = lazy(() => import('@hospital/appointments/pages/AppointmentListPage'));
const TodayQueuePage = lazy(() => import('@hospital/appointments/pages/TodayQueuePage'));
const AppointmentCalendarPage = lazy(
  () => import('@hospital/appointments/pages/AppointmentCalendarPage')
);

const DoctorListPage = lazy(() => import('@hospital/doctors/pages/DoctorListPage'));
const DoctorDetailPage = lazy(() => import('@hospital/doctors/pages/DoctorDetailPage'));
const DoctorSchedulePage = lazy(() => import('@hospital/doctors/pages/DoctorSchedulePage'));
const DepartmentListPage = lazy(() => import('@hospital/departments/pages/DepartmentListPage'));
const MyDayPage = lazy(() => import('@hospital/doctors/pages/MyDayPage'));
const StaffLoginsPage = lazy(() => import('@hospital/staff/pages/StaffLoginsPage'));

// IPD -- in-patient department: wards, beds and admissions.
const WardListPage = lazy(() => import('@hospital/ipd/pages/WardListPage'));
const BedBoardPage = lazy(() => import('@hospital/ipd/pages/BedBoardPage'));
const AdmissionListPage = lazy(() => import('@hospital/ipd/pages/AdmissionListPage'));
const AdmissionDetailPage = lazy(() => import('@hospital/ipd/pages/AdmissionDetailPage'));

const PrescriptionListPage = lazy(
  () => import('@hospital/prescriptions/pages/PrescriptionListPage')
);
const PrescriptionDetailPage = lazy(
  () => import('@hospital/prescriptions/pages/PrescriptionDetailPage')
);
const FollowUpsPage = lazy(() => import('@hospital/prescriptions/pages/FollowUpsPage'));

const LabWorklistPage = lazy(() => import('@hospital/lab/pages/LabWorklistPage'));
const LabOrderListPage = lazy(() => import('@hospital/lab/pages/LabOrderListPage'));
const LabOrderDetailPage = lazy(() => import('@hospital/lab/pages/LabOrderDetailPage'));
const LabTestCatalogPage = lazy(() => import('@hospital/lab/pages/LabTestCatalogPage'));

const InventoryListPage = lazy(() => import('@hospital/pharmacy/pages/InventoryListPage'));
const InventoryDetailPage = lazy(() => import('@hospital/pharmacy/pages/InventoryDetailPage'));
const PharmacyCounterPage = lazy(() => import('@hospital/pharmacy/pages/PharmacyCounterPage'));
const DispensePage = lazy(() => import('@hospital/pharmacy/pages/DispensePage'));
const LowStockPage = lazy(() => import('@hospital/pharmacy/pages/LowStockPage'));
const ExpiringStockPage = lazy(() => import('@hospital/pharmacy/pages/ExpiringStockPage'));
const StockMovementsPage = lazy(() => import('@hospital/pharmacy/pages/StockMovementsPage'));

const InvoiceListPage = lazy(() => import('@hospital/billing/pages/InvoiceListPage'));
const InvoiceDetailPage = lazy(() => import('@hospital/billing/pages/InvoiceDetailPage'));
const OutstandingPage = lazy(() => import('@hospital/billing/pages/OutstandingPage'));
const SalesReportPage = lazy(() => import('@hospital/billing/pages/SalesReportPage'));
const PurchasesPage = lazy(() => import('@hospital/pharmacy/pages/PurchasesPage'));
const SuppliersPage = lazy(() => import('@hospital/pharmacy/pages/SuppliersPage'));
const DrugRegisterPage = lazy(() => import('@hospital/pharmacy/pages/DrugRegisterPage'));
const RevenueSummaryPage = lazy(() => import('@hospital/billing/pages/RevenueSummaryPage'));

// Help videos, opened from the profile menu.
const HospitalReportsPage = lazy(() => import('@hospital/reports/HospitalReportsPage'));
const TutorialsPage = lazy(() => import('@hospital/tutorials/pages/TutorialsPage'));

export default function HospitalRoutes() {
  return (
    <HospitalAccessGuard>
      <Routes>
        <Route path="/hospital/dashboard" element={<HospitalDashboard />} />

        {/* Patients -- /new must precede /:id or it is swallowed by the param route */}
        <Route path="/hospital/patients" element={<PatientWorkbenchPage />} />
        <Route path="/hospital/patients/new" element={<PatientFormPage />} />
        <Route path="/hospital/patients/:id" element={<PatientDetailPage />} />
        <Route path="/hospital/patients/:id/history" element={<PatientDetailPage />} />

        {/* Appointments -- static segments before the param route */}
        <Route path="/hospital/appointments" element={<AppointmentListPage />} />
        <Route path="/hospital/appointments/today" element={<TodayQueuePage />} />
        <Route path="/hospital/appointments/calendar" element={<AppointmentCalendarPage />} />
        <Route path="/hospital/appointments/:id" element={<AppointmentListPage />} />

        <Route path="/hospital/doctors" element={<DoctorListPage />} />
        <Route path="/hospital/doctors/:id" element={<DoctorDetailPage />} />
        <Route path="/hospital/doctors/:id/schedule" element={<DoctorSchedulePage />} />
        <Route path="/hospital/departments" element={<DepartmentListPage />} />
        <Route path="/hospital/my-day" element={<MyDayPage />} />
        <Route path="/hospital/staff" element={<StaffLoginsPage />} />

        <Route path="/hospital/ipd/wards" element={<WardListPage />} />
        <Route path="/hospital/ipd/beds" element={<BedBoardPage />} />
        <Route path="/hospital/ipd/admissions" element={<AdmissionListPage />} />
        <Route path="/hospital/ipd/admissions/:id" element={<AdmissionDetailPage />} />

        <Route path="/hospital/prescriptions" element={<PrescriptionListPage />} />
        <Route path="/hospital/prescriptions/follow-ups" element={<FollowUpsPage />} />
        <Route path="/hospital/prescriptions/:id" element={<PrescriptionDetailPage />} />

        <Route path="/hospital/lab/worklist" element={<LabWorklistPage />} />
        <Route path="/hospital/lab/orders" element={<LabOrderListPage />} />
        <Route path="/hospital/lab/orders/:id" element={<LabOrderDetailPage />} />
        <Route path="/hospital/lab/tests" element={<LabTestCatalogPage />} />

        <Route path="/hospital/pharmacy/items" element={<InventoryListPage />} />
        <Route path="/hospital/pharmacy/items/:id" element={<InventoryDetailPage />} />
        <Route path="/hospital/pharmacy/low-stock" element={<LowStockPage />} />
        <Route path="/hospital/pharmacy/expiring" element={<ExpiringStockPage />} />
        <Route path="/hospital/pharmacy/pos" element={<PharmacyCounterPage />} />
        <Route path="/hospital/pharmacy/dispense" element={<DispensePage />} />
        <Route path="/hospital/pharmacy/movements" element={<StockMovementsPage />} />

        <Route path="/hospital/billing/invoices" element={<InvoiceListPage />} />
        <Route path="/hospital/billing/invoices/:id" element={<InvoiceDetailPage />} />
        <Route path="/hospital/billing/outstanding" element={<OutstandingPage />} />
        <Route path="/hospital/billing/reports" element={<SalesReportPage />} />
        <Route path="/hospital/pharmacy/purchases" element={<PurchasesPage />} />
        <Route path="/hospital/pharmacy/suppliers" element={<SuppliersPage />} />
        <Route path="/hospital/pharmacy/drug-register" element={<DrugRegisterPage />} />
        <Route path="/hospital/billing/summary" element={<RevenueSummaryPage />} />

        <Route path="/hospital/reports" element={<HospitalReportsPage />} />
        <Route path="/hospital/reports/:reportId" element={<HospitalReportsPage />} />

        <Route path="/hospital/tutorials" element={<TutorialsPage />} />
      </Routes>
    </HospitalAccessGuard>
  );
}
