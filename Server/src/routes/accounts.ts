import express from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { AccountsController } from '../controllers/accountsController.js';

const router = express.Router();

router.use(authenticateJWT);

// Dashboard & setup
router.get('/dashboard/summary', authz.accounts.dashboardView, AccountsController.dashboard);
router.post('/setup/seed-coa', authz.accounts.ledgersManage, AccountsController.seedCoa);

// Masters: Ledgers & Cost Centers
router.get('/ledgers', authz.accounts.ledgersView, AccountsController.listLedgers);
router.post('/ledgers', authz.accounts.ledgersManage, AccountsController.createLedger);
router.put('/ledgers/:id', authz.accounts.ledgersManage, AccountsController.updateLedger);

router.get('/cost-centers', authz.accounts.ledgersView, AccountsController.listCostCenters);
router.post('/cost-centers', authz.accounts.ledgersManage, AccountsController.createCostCenter);

// Double-entry Vouchers (atomic RPCs)
router.get('/vouchers', authz.accounts.vouchersView, AccountsController.listVouchers);
router.post('/vouchers', authz.accounts.vouchersCreate, AccountsController.postVoucher);
router.get('/vouchers/:id', authz.accounts.vouchersView, AccountsController.getVoucher);
router.post('/vouchers/:id/cancel', authz.accounts.vouchersCancel, AccountsController.cancelVoucher);

// Reports
router.get('/reports/trial-balance', authz.accounts.reportsView, AccountsController.trialBalance);
router.get('/reports/vouchers', authz.accounts.reportsView, AccountsController.reportVouchers);
router.get('/reports/ageing', authz.accounts.reportsView, AccountsController.reportAgeing);

// Cross-module Integration Hub (CRM / HRMS / Hospital)
router.get('/integrations/events', authz.accounts.integrationsView, AccountsController.listIntegrationEvents);
router.post('/integrations/events', authz.accounts.integrationsManage, AccountsController.enqueueIntegrationEvent);
router.get('/integrations/posting-rules', authz.accounts.integrationsView, AccountsController.listPostingRules);
router.put('/integrations/posting-rules/:key', authz.accounts.integrationsManage, AccountsController.upsertPostingRule);

// Phase 1: HRMS & Payroll Linked Endpoints
router.get('/hrms/payroll-runs', authz.accounts.integrationsView, AccountsController.listHrmsPayrollRuns);
router.post('/hrms/payroll-runs/:runId/post', authz.accounts.vouchersCreate, AccountsController.postHrmsPayrollRun);
router.get('/hrms/statutory-dues', authz.accounts.reportsView, AccountsController.hrmsStatutoryDues);
router.post('/hrms/statutory-dues/remit', authz.accounts.vouchersCreate, AccountsController.remitHrmsStatutoryDue);
router.get('/hrms/loans', authz.accounts.integrationsView, AccountsController.listHrmsLoans);
router.post('/hrms/loans/:loanId/disburse', authz.accounts.vouchersCreate, AccountsController.disburseHrmsLoan);
router.get('/hrms/adjustments', authz.accounts.integrationsView, AccountsController.listHrmsAdjustments);

// Phase 2: Hospital (HMS) Linked Endpoints
router.get('/hospital/invoices', authz.accounts.integrationsView, AccountsController.listHmsInvoices);
router.post('/hospital/invoices/:invoiceId/post', authz.accounts.vouchersCreate, AccountsController.postHmsInvoice);
router.get('/hospital/cash-counter', authz.accounts.reportsView, AccountsController.hmsCashCounter);
router.post('/hospital/cash-counter/deposit', authz.accounts.vouchersCreate, AccountsController.postHmsCashDeposit);
router.get('/hospital/tpa-claims', authz.accounts.integrationsView, AccountsController.listHmsTpaClaims);
router.post('/hospital/tpa-claims/:invoiceId/settle', authz.accounts.vouchersCreate, AccountsController.settleHmsTpaClaim);
router.get('/hospital/doctor-payouts', authz.accounts.integrationsView, AccountsController.listHmsDoctorPayouts);
router.post('/hospital/doctor-payouts/:doctorId/pay', authz.accounts.vouchersCreate, AccountsController.payHmsDoctorFee);
router.get('/hospital/pharmacy-movements', authz.accounts.integrationsView, AccountsController.listHmsPharmacyMovements);
router.post('/hospital/pharmacy-movements/:movementId/post', authz.accounts.vouchersCreate, AccountsController.postHmsPharmacyMovement);

// Phase 3: CRM (Real Estate) Linked Endpoints
router.get('/crm/projects', authz.accounts.integrationsView, AccountsController.listCrmProjects);
router.get('/crm/quotations', authz.accounts.integrationsView, AccountsController.listCrmQuotations);
router.post('/crm/demands/post', authz.accounts.vouchersCreate, AccountsController.postCrmDemand);
router.post('/crm/receipts/post', authz.accounts.vouchersCreate, AccountsController.postCrmReraReceipt);
router.get('/crm/rera-escrow', authz.accounts.reportsView, AccountsController.crmReraSummary);
router.get('/crm/brokerage', authz.accounts.integrationsView, AccountsController.listCrmBrokerage);
router.post('/crm/brokerage/post', authz.accounts.vouchersCreate, AccountsController.postCrmBrokerage);
router.get('/crm/cancellations', authz.accounts.integrationsView, AccountsController.listCrmCancellations);
router.post('/crm/cancellations/:requestId/refund', authz.accounts.vouchersCreate, AccountsController.postCrmCancellationRefund);
router.get('/crm/marketing-spend', authz.accounts.integrationsView, AccountsController.listCrmMarketingSpend);
router.post('/crm/marketing-spend/post', authz.accounts.vouchersCreate, AccountsController.postCrmMarketingSpend);

export default router;
