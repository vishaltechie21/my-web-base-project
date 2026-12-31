import { lazy } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import FactorySetupGate from '@factory/components/FactorySetupGate';
import { FactoryAccessGuard } from './guards/FactoryAccessGuard';

const FactoryBoardPage = lazy(() => import('@factory/pages/FactoryBoardPage'));
const FactoryDocumentPage = lazy(() => import('@factory/pages/FactoryDocumentPage'));
const FactoryMasterPage = lazy(() => import('@factory/pages/FactoryMasterPage'));
const FactoryReportPage = lazy(() => import('@factory/pages/FactoryReportPage'));
const FactoryReportsPage = lazy(() => import('@factory/reports/FactoryReportsPage'));
const FactoryStockPage = lazy(() => import('@factory/pages/FactoryStockPage'));
const FactorySettingsPage = lazy(() => import('@factory/pages/FactorySettingsPage'));
const FactoryStaffPage = lazy(() => import('@factory/pages/FactoryStaffPage'));
const FactoryTutorialsPage = lazy(() => import('@factory/pages/FactoryTutorialsPage'));

// Each kind has its own `key`, so moving between two of them starts afresh.
export default function FactoryRoutes() {
  return (
    <FactoryAccessGuard>
      <Routes>
        {/* The videos can be watched before the factory is set up. */}
        <Route path="/factory/tutorials" element={<FactoryTutorialsPage />} />
        <Route element={<FactorySetupGate><Outlet /></FactorySetupGate>}>
          <Route path="/factory" element={<Navigate to="/factory/dashboard" replace />} />
          <Route path="/factory/dashboard" element={<FactoryBoardPage />} />
          <Route path="/factory/purchase-orders" element={<FactoryDocumentPage key="purchase_order" kind="purchase_order" />} />
          <Route path="/factory/goods-receipts" element={<FactoryDocumentPage key="goods_receipt" kind="goods_receipt" />} />
          <Route path="/factory/material-issues" element={<FactoryDocumentPage key="material_issue" kind="material_issue" />} />
          <Route path="/factory/stock-counts" element={<FactoryDocumentPage key="stock_count" kind="stock_count" />} />
          <Route path="/factory/product-counts" element={<FactoryDocumentPage key="product_count" kind="product_count" />} />
          <Route path="/factory/customer-orders" element={<FactoryDocumentPage key="sales_order" kind="sales_order" />} />
          <Route path="/factory/work-orders" element={<FactoryDocumentPage key="work_order" kind="work_order" />} />
          <Route path="/factory/production" element={<FactoryDocumentPage key="production" kind="production" />} />
          <Route path="/factory/job-work" element={<FactoryDocumentPage key="jobwork_out" kind="jobwork_out" />} />
          <Route path="/factory/job-work-receipts" element={<FactoryDocumentPage key="jobwork_in" kind="jobwork_in" />} />
          <Route path="/factory/wages" element={<FactoryDocumentPage key="wage_sheet" kind="wage_sheet" />} />
          <Route path="/factory/dispatches" element={<FactoryDocumentPage key="dispatch" kind="dispatch" />} />
          <Route path="/factory/sales-returns" element={<FactoryDocumentPage key="sales_return" kind="sales_return" />} />
          <Route path="/factory/reports" element={<FactoryReportPage />} />
          <Route path="/factory/reports/:reportId" element={<FactoryReportsPage />} />
          <Route path="/factory/stock" element={<FactoryStockPage />} />
          <Route path="/factory/materials" element={<FactoryMasterPage key="material" kind="material" />} />
          <Route path="/factory/stores" element={<FactoryMasterPage key="place" kind="place" />} />
          <Route path="/factory/products" element={<FactoryMasterPage key="style" kind="style" />} />
          <Route path="/factory/workers" element={<FactoryMasterPage key="worker" kind="worker" />} />
          <Route path="/factory/job-workers" element={<FactoryMasterPage key="job_worker" kind="job_worker" />} />
          <Route path="/factory/stages" element={<FactoryMasterPage key="stage" kind="stage" />} />
          <Route path="/factory/staff" element={<FactoryStaffPage />} />
          <Route path="/factory/settings" element={<FactorySettingsPage />} />
        </Route>
      </Routes>
    </FactoryAccessGuard>
  );
}
