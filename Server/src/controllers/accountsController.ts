import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  AccountsService,
  resolveAccountsScope,
  type AccountsScope,
} from '../services/accountsService.js';
import { AccountsHrmsService } from '../services/accountsHrmsService.js';
import { AccountsHospitalService } from '../services/accountsHospitalService.js';
import { AccountsCrmService } from '../services/accountsCrmService.js';
import { AccountsReportService } from '../services/accountsReportService.js';
import { isServiceError } from '../utils/serviceHelpers.js';

function getScope(req: Request, res: Response): AccountsScope | null {
  const typed = req as CustomRequest;
  if (!typed.userId || !typed.userRole) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return null;
  }
  return resolveAccountsScope(
    typed.userRole,
    typed.userId,
    typed.organizationId,
    req.query.organizationId
  );
}

function handleError(res: Response, error: unknown, fallback: string): void {
  if (isServiceError(error)) {
    res.status(error.statusCode).json({ success: false, error: error.message, details: error.details });
    return;
  }
  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : fallback,
  });
}

export class AccountsController {
  static async dashboard(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsService.getDashboardSummary(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load accounts dashboard');
    }
  }

  static async seedCoa(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsService.seedDefaultChartOfAccounts(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to seed Chart of Accounts');
    }
  }

  static async listLedgers(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsService.listLedgers(scope, req.query) });
    } catch (error) {
      handleError(res, error, 'Failed to list ledgers');
    }
  }

  static async createLedger(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      const ledger = await AccountsService.createLedger(scope, req.body ?? {});
      res.status(201).json({ success: true, data: ledger });
    } catch (error) {
      handleError(res, error, 'Failed to create ledger');
    }
  }

  static async updateLedger(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.id) {
      res.status(400).json({ success: false, error: 'Ledger id is required' });
      return;
    }
    try {
      const ledger = await AccountsService.updateLedger(scope, req.params.id, req.body ?? {});
      res.json({ success: true, data: ledger });
    } catch (error) {
      handleError(res, error, 'Failed to update ledger');
    }
  }

  static async listCostCenters(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsService.listCostCenters(scope, req.query) });
    } catch (error) {
      handleError(res, error, 'Failed to list cost centers');
    }
  }

  static async createCostCenter(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      const cc = await AccountsService.createCostCenter(scope, req.body ?? {});
      res.status(201).json({ success: true, data: cc });
    } catch (error) {
      handleError(res, error, 'Failed to create cost center');
    }
  }

  static async listVouchers(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsService.listVouchers(scope, req.query) });
    } catch (error) {
      handleError(res, error, 'Failed to list vouchers');
    }
  }

  static async getVoucher(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.id) {
      res.status(400).json({ success: false, error: 'Voucher id is required' });
      return;
    }
    try {
      res.json({ success: true, data: await AccountsService.getVoucherById(scope, req.params.id) });
    } catch (error) {
      handleError(res, error, 'Failed to load voucher');
    }
  }

  static async postVoucher(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      const voucher = await AccountsService.postVoucher(scope, req.body ?? {});
      res.status(201).json({ success: true, data: voucher });
    } catch (error) {
      handleError(res, error, 'Failed to post voucher');
    }
  }

  static async cancelVoucher(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.id) {
      res.status(400).json({ success: false, error: 'Voucher id is required' });
      return;
    }
    try {
      const result = await AccountsService.cancelVoucher(
        scope,
        req.params.id,
        typeof req.body?.reason === 'string' ? req.body.reason : undefined
      );
      res.json({ success: true, data: result });
    } catch (error) {
      handleError(res, error, 'Failed to cancel voucher');
    }
  }

  static async listIntegrationEvents(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({
        success: true,
        data: await AccountsService.listIntegrationEvents(scope, req.query),
      });
    } catch (error) {
      handleError(res, error, 'Failed to list integration events');
    }
  }

  static async enqueueIntegrationEvent(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      const event = await AccountsService.enqueueIntegrationEvent(scope, req.body ?? {});
      res.status(201).json({ success: true, data: event });
    } catch (error) {
      handleError(res, error, 'Failed to enqueue integration event');
    }
  }

  static async listPostingRules(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsService.listPostingRules(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to list posting rules');
    }
  }

  static async upsertPostingRule(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.key) {
      res.status(400).json({ success: false, error: 'Posting rule key is required' });
      return;
    }
    try {
      const rule = await AccountsService.upsertPostingRule(
        scope,
        req.params.key,
        typeof req.body?.config_value === 'object' && req.body?.config_value !== null
          ? req.body.config_value
          : req.body ?? {}
      );
      res.json({ success: true, data: rule });
    } catch (error) {
      handleError(res, error, 'Failed to save posting rule');
    }
  }

  static async trialBalance(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsService.getTrialBalance(scope, req.query) });
    } catch (error) {
      handleError(res, error, 'Failed to compute trial balance');
    }
  }

  static async reportVouchers(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsReportService.vouchers(scope, req.query) });
    } catch (error) {
      handleError(res, error, 'Failed to read the vouchers');
    }
  }

  static async reportAgeing(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsReportService.ageing(scope, req.query) });
    } catch (error) {
      handleError(res, error, 'Failed to work out the ageing');
    }
  }

  // ── Phase 1: HRMS & Payroll Link ──
  static async listHrmsPayrollRuns(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHrmsService.listPayrollRuns(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load payroll runs');
    }
  }

  static async postHrmsPayrollRun(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.runId) {
      res.status(400).json({ success: false, error: 'runId is required' });
      return;
    }
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHrmsService.postPayrollRun(scope, req.params.runId),
      });
    } catch (error) {
      handleError(res, error, 'Failed to post payroll run');
    }
  }

  static async hrmsStatutoryDues(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHrmsService.getStatutoryDues(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load statutory dues');
    }
  }

  static async remitHrmsStatutoryDue(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHrmsService.remitStatutoryDue(scope, req.body ?? {}),
      });
    } catch (error) {
      handleError(res, error, 'Failed to record statutory remittance');
    }
  }

  static async listHrmsLoans(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHrmsService.listLoans(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load employee loans');
    }
  }

  static async disburseHrmsLoan(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.loanId) {
      res.status(400).json({ success: false, error: 'loanId is required' });
      return;
    }
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHrmsService.disburseLoan(scope, req.params.loanId, req.body ?? {}),
      });
    } catch (error) {
      handleError(res, error, 'Failed to disburse employee loan');
    }
  }

  static async listHrmsAdjustments(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHrmsService.listAdjustments(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load payroll adjustments');
    }
  }

  // ── Phase 2: Hospital (HMS) Link ──
  static async listHmsInvoices(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHospitalService.listInvoices(scope, req.query) });
    } catch (error) {
      handleError(res, error, 'Failed to load hospital invoices');
    }
  }

  static async postHmsInvoice(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.invoiceId) {
      res.status(400).json({ success: false, error: 'invoiceId is required' });
      return;
    }
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHospitalService.postInvoice(scope, req.params.invoiceId, req.body ?? {}),
      });
    } catch (error) {
      handleError(res, error, 'Failed to post hospital invoice');
    }
  }

  static async hmsCashCounter(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      res.json({ success: true, data: await AccountsHospitalService.getCashCounterSummary(scope, date) });
    } catch (error) {
      handleError(res, error, 'Failed to load cash counter summary');
    }
  }

  static async postHmsCashDeposit(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHospitalService.postCashDeposit(scope, req.body ?? {}),
      });
    } catch (error) {
      handleError(res, error, 'Failed to post cash deposit');
    }
  }

  static async listHmsTpaClaims(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHospitalService.listTpaClaims(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load TPA claims');
    }
  }

  static async settleHmsTpaClaim(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.invoiceId) {
      res.status(400).json({ success: false, error: 'invoiceId is required' });
      return;
    }
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHospitalService.settleTpaClaim(scope, req.params.invoiceId, req.body ?? {}),
      });
    } catch (error) {
      handleError(res, error, 'Failed to settle TPA claim');
    }
  }

  static async listHmsDoctorPayouts(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHospitalService.listDoctorPayouts(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load doctor payouts');
    }
  }

  static async payHmsDoctorFee(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.doctorId) {
      res.status(400).json({ success: false, error: 'doctorId is required' });
      return;
    }
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHospitalService.payDoctorFee(scope, req.params.doctorId, req.body ?? {}),
      });
    } catch (error) {
      handleError(res, error, 'Failed to post doctor payout');
    }
  }

  static async listHmsPharmacyMovements(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsHospitalService.listPharmacyMovements(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load pharmacy movements');
    }
  }

  static async postHmsPharmacyMovement(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.movementId) {
      res.status(400).json({ success: false, error: 'movementId is required' });
      return;
    }
    try {
      res.status(201).json({
        success: true,
        data: await AccountsHospitalService.postPharmacyMovement(scope, req.params.movementId),
      });
    } catch (error) {
      handleError(res, error, 'Failed to post pharmacy movement');
    }
  }

  // ── Phase 3: CRM (Real Estate) Link ──
  static async listCrmProjects(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsCrmService.listProjects(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load CRM projects');
    }
  }

  static async listCrmQuotations(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsCrmService.listQuotations(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load CRM quotations');
    }
  }

  static async postCrmDemand(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.status(201).json({ success: true, data: await AccountsCrmService.postDemandNote(scope, req.body ?? {}) });
    } catch (error) {
      handleError(res, error, 'Failed to post demand note');
    }
  }

  static async postCrmReraReceipt(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.status(201).json({ success: true, data: await AccountsCrmService.postReraReceipt(scope, req.body ?? {}) });
    } catch (error) {
      handleError(res, error, 'Failed to post RERA receipt');
    }
  }

  static async crmReraSummary(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsCrmService.getReraEscrowSummary(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load RERA escrow summary');
    }
  }

  static async postCrmBrokerage(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.status(201).json({ success: true, data: await AccountsCrmService.postBrokerage(scope, req.body ?? {}) });
    } catch (error) {
      handleError(res, error, 'Failed to post brokerage bill');
    }
  }

  static async listCrmBrokerage(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsCrmService.listCrmVouchersByType(scope, 'crm_brokerage') });
    } catch (error) {
      handleError(res, error, 'Failed to load brokerage bills');
    }
  }

  static async listCrmCancellations(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsCrmService.listCancellations(scope) });
    } catch (error) {
      handleError(res, error, 'Failed to load cancellations');
    }
  }

  static async postCrmCancellationRefund(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    if (!req.params.requestId) {
      res.status(400).json({ success: false, error: 'requestId is required' });
      return;
    }
    try {
      res.status(201).json({
        success: true,
        data: await AccountsCrmService.postCancellationRefund(scope, req.params.requestId, req.body ?? {}),
      });
    } catch (error) {
      handleError(res, error, 'Failed to post cancellation refund');
    }
  }

  static async listCrmMarketingSpend(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.json({ success: true, data: await AccountsCrmService.listCrmVouchersByType(scope, 'crm_marketing_spend') });
    } catch (error) {
      handleError(res, error, 'Failed to load marketing spend');
    }
  }

  static async postCrmMarketingSpend(req: Request, res: Response): Promise<void> {
    const scope = getScope(req, res);
    if (!scope) return;
    try {
      res.status(201).json({ success: true, data: await AccountsCrmService.postMarketingSpend(scope, req.body ?? {}) });
    } catch (error) {
      handleError(res, error, 'Failed to post marketing spend');
    }
  }
}
