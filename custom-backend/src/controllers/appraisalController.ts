import type { Request, Response } from 'express';
import { AppraisalService } from '../services/appraisalService.js';

export class AppraisalController {
  static async getEmployeeAppraisalData(req: Request, res: Response) {
    try {
      const { employeeId } = req.params;
      const { startDate, endDate } = req.query as { startDate: string; endDate: string };
      
      if (!employeeId) throw new Error('employeeId is required');
      if (!startDate || !endDate) {
        throw new Error('startDate and endDate are required query parameters');
      }

      const result = await AppraisalService.getEmployeeAppraisalData(employeeId, startDate, endDate);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal Server Error'
      });
    }
  }

  static async evaluate(req: Request, res: Response) {
    try {
      const { metrics } = req.body;
      if (!metrics) throw new Error('metrics are required in body');
      
      const evaluation = AppraisalService.evaluatePerformance(metrics);
      res.json({ success: true, data: evaluation });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Evaluation failed'
      });
    }
  }

  static async submit(req: Request, res: Response) {
    try {
      const appraisalData = req.body;
      const savedAppraisal = await AppraisalService.submitAppraisal(appraisalData);
      res.json({ success: true, data: savedAppraisal });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Submission failed'
      });
    }
  }

  static async getHistory(req: Request, res: Response) {
    try {
      const { employeeId } = req.params;
      if (!employeeId) throw new Error('employeeId is required');
      const history = await AppraisalService.getAppraisalHistory(employeeId);
      res.json({ success: true, data: history });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch history'
      });
    }
  }
}
