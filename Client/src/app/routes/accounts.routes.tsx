import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';


const AccountsDashboard = lazy(() => import('@accounts/dashboard/pages/AccountsDashboard'));
const VoucherListPage = lazy(() => import('@accounts/vouchers/pages/VoucherListPage'));
const MastersListPage = lazy(() => import('@accounts/masters/pages/MastersListPage'));
const AccountsReportsPage = lazy(() => import('@accounts/reports/pages/ReportsPage'));

export default function AccountsRoutes() {
  return (
    <Routes>
      <Route path="/accounts" element={<Navigate to="/accounts/dashboard" replace />} />
      <Route path="/accounts/dashboard" element={<AccountsDashboard />} />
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
      <Route path="/accounts/reports/:reportId" element={<AccountsReportsPage />} />
      <Route path="/accounts/settings/:subpage" element={<MastersListPage />} />
    </Routes>
  );
}
