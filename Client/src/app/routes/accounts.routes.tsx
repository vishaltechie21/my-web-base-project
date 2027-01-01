import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';


const AccountsDashboard = lazy(() => import('@accounts/dashboard/pages/AccountsDashboard'));
const VoucherListPage = lazy(() => import('@accounts/vouchers/pages/VoucherListPage'));
const MastersListPage = lazy(() => import('@accounts/masters/pages/MastersListPage'));
const AccountsReportsPage = lazy(() => import('@accounts/reports/pages/ReportsPage'));
const PayrollPostingPage = lazy(() => import('@accounts/hrms/pages/PayrollPostingPage'));
const StatutoryDuesPage = lazy(() => import('@accounts/hrms/pages/StatutoryDuesPage'));
const EmployeeAdvancesPage = lazy(() => import('@accounts/hrms/pages/EmployeeAdvancesPage'));
const ReimbursementsQueuePage = lazy(() => import('@accounts/hrms/pages/ReimbursementsQueuePage'));
const HospitalRevenuePostingPage = lazy(() => import('@accounts/hospital/pages/HospitalRevenuePostingPage'));
const HospitalCashCounterPage = lazy(() => import('@accounts/hospital/pages/HospitalCashCounterPage'));
const HospitalTpaClaimsPage = lazy(() => import('@accounts/hospital/pages/HospitalTpaClaimsPage'));
const HospitalDoctorPayoutsPage = lazy(() => import('@accounts/hospital/pages/HospitalDoctorPayoutsPage'));
const HospitalPharmacyPayablesPage = lazy(() => import('@accounts/hospital/pages/HospitalPharmacyPayablesPage'));
const CrmDemandsPage = lazy(() => import('@accounts/crm/pages/CrmDemandsPage'));
const CrmReraEscrowPage = lazy(() => import('@accounts/crm/pages/CrmReraEscrowPage'));
const CrmBrokeragePage = lazy(() => import('@accounts/crm/pages/CrmBrokeragePage'));
const CrmCancellationsPage = lazy(() => import('@accounts/crm/pages/CrmCancellationsPage'));
const CrmMarketingSpendPage = lazy(() => import('@accounts/crm/pages/CrmMarketingSpendPage'));

export default function AccountsRoutes() {
  return (
    <Routes>
      <Route path="/accounts" element={<Navigate to="/accounts/dashboard" replace />} />
      <Route path="/accounts/dashboard" element={<AccountsDashboard />} />
      <Route path="/accounts/crm/demand-letters" element={<CrmDemandsPage />} />
      <Route path="/accounts/crm/rera-escrow" element={<CrmReraEscrowPage />} />
      <Route path="/accounts/crm/brokerage-commissions" element={<CrmBrokeragePage />} />
      <Route path="/accounts/crm/cancellations-refunds" element={<CrmCancellationsPage />} />
      <Route path="/accounts/crm/marketing-spend" element={<CrmMarketingSpendPage />} />
      <Route path="/accounts/hrms/payroll-posting" element={<PayrollPostingPage />} />
      <Route path="/accounts/hrms/statutory-dues" element={<StatutoryDuesPage />} />
      <Route path="/accounts/hrms/employee-advances" element={<EmployeeAdvancesPage />} />
      <Route path="/accounts/hrms/reimbursements" element={<ReimbursementsQueuePage />} />
      <Route path="/accounts/hospital/revenue-posting" element={<HospitalRevenuePostingPage />} />
      <Route path="/accounts/hospital/cash-counter" element={<HospitalCashCounterPage />} />
      <Route path="/accounts/hospital/tpa-claims" element={<HospitalTpaClaimsPage />} />
      <Route path="/accounts/hospital/doctor-payouts" element={<HospitalDoctorPayoutsPage />} />
      <Route path="/accounts/hospital/pharmacy-payables" element={<HospitalPharmacyPayablesPage />} />
      <Route path="/accounts/vouchers/:type" element={<VoucherListPage />} />
      <Route path="/accounts/sales/:type" element={<VoucherListPage />} />
      <Route path="/accounts/purchase/:type" element={<VoucherListPage />} />
      <Route path="/accounts/automation/:type" element={<VoucherListPage />} />
      <Route path="/accounts/banking/:subpage" element={<VoucherListPage />} />
      <Route path="/accounts/gst/:subpage" element={<VoucherListPage />} />
      <Route path="/accounts/budgets/:subpage" element={<VoucherListPage />} />
      <Route path="/accounts/period-close/:subpage" element={<VoucherListPage />} />
      <Route path="/accounts/audit/:subpage" element={<VoucherListPage />} />
      <Route path="/accounts/controls/:subpage" element={<VoucherListPage />} />
      <Route path="/accounts/approvals/:type" element={<VoucherListPage />} />
      <Route path="/accounts/masters/:entity" element={<MastersListPage />} />
      <Route path="/accounts/reports" element={<AccountsReportsPage />} />
      <Route path="/accounts/reports/:reportId" element={<AccountsReportsPage />} />
      <Route path="/accounts/settings/:subpage" element={<MastersListPage />} />
    </Routes>
  );
}
