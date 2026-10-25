// Payroll Integration Controller
// Handles payroll system integration via external APIs

import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { PayrollService } from '../services/payrollService.js';
import { PayrollEngineService } from '../services/payrollEngineService.js';

export class PayrollController {
  /**
   * Sync payroll data from external system
   */
  static async syncPayroll(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, sync_type } = req.body;

      if (!organization_id || !sync_type) {
        res.status(400).json({ 
          error: 'Missing required fields: organization_id, sync_type' 
        });
        return;
      }

      // Get payroll config
      const { data: config, error: configError } = await supabase
        .from('payroll_config')
        .select('*')
        .eq('organization_id', organization_id)
        .single();

      if (configError || !config) {
        res.status(404).json({ error: 'Payroll configuration not found' });
        return;
      }

      if (!config.sync_enabled) {
        res.status(400).json({ error: 'Payroll sync is not enabled' });
        return;
      }

      // Create sync log
      const { data: syncLog, error: logError } = await supabase
        .from('payroll_sync_logs')
        .insert({
          organization_id,
          sync_type,
          status: 'success',
          records_processed: 0,
          records_synced: 0,
          sync_started_at: new Date().toISOString()
        })
        .select()
        .single();

      if (logError) {
        console.error('Error creating sync log:', logError);
        res.status(500).json({ error: 'Failed to create sync log' });
        return;
      }

      // Perform sync
      const result = await PayrollService.syncPayrollData(config, sync_type);

      // Update sync log
      await supabase
        .from('payroll_sync_logs')
        .update({
          status: result.status,
          records_processed: result.records_processed,
          records_synced: result.records_synced,
          error_message: result.error_message || null,
          sync_completed_at: new Date().toISOString()
        })
        .eq('id', syncLog.id);

      // Update last sync time
      await supabase
        .from('payroll_config')
        .update({ last_sync_at: new Date().toISOString() })
        .eq('id', config.id);

      res.json({
        success: true,
        data: {
          sync_log_id: syncLog.id,
          status: result.status,
          records_processed: result.records_processed,
          records_synced: result.records_synced
        }
      });
    } catch (error) {
      console.error('Error in syncPayroll:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Test payroll connection
   */
  static async testConnection(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id } = req.body;

      if (!organization_id) {
        res.status(400).json({ error: 'Missing required field: organization_id' });
        return;
      }

      // Get payroll config
      const { data: config, error: configError } = await supabase
        .from('payroll_config')
        .select('*')
        .eq('organization_id', organization_id)
        .single();

      if (configError || !config) {
        res.status(404).json({ error: 'Payroll configuration not found' });
        return;
      }

      // Test connection
      const result = await PayrollService.testConnection(config);

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      console.error('Error in testConnection:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get sync status
   */
  static async getSyncStatus(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      // Get payroll config
      const { data: config, error: configError } = await supabase
        .from('payroll_config')
        .select('*')
        .eq('organization_id', organizationId)
        .single();

      if (configError || !config) {
        res.status(404).json({ error: 'Payroll configuration not found' });
        return;
      }

      // Get latest sync log
      const { data: latestSync } = await supabase
        .from('payroll_sync_logs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('sync_started_at', { ascending: false })
        .limit(1)
        .single();

      res.json({
        success: true,
        data: {
          sync_enabled: config.sync_enabled,
          last_sync_at: config.last_sync_at,
          sync_frequency: config.sync_frequency,
          latest_sync: latestSync || null
        }
      });
    } catch (error) {
      console.error('Error in getSyncStatus:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Native Engine: Generate payroll for a month
   */
  static async generateNativePayroll(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, month, year, user_id } = req.body;

      if (!organization_id || !month || !year) {
        res.status(400).json({ error: 'Missing required fields: organization_id, month, year' });
        return;
      }

      let results;
      if (user_id) {
        // Individual generation
        const payrollData = await PayrollEngineService.calculateEmployeePayroll(user_id, month, year);
        const { data, error } = await supabase
          .from('payroll')
          .upsert(payrollData, { onConflict: 'user_id, month, year' })
          .select()
          .single();
        
        if (error) throw error;
        results = [data];
      } else {
        // Bulk generation for organization
        results = await PayrollEngineService.bulkGeneratePayroll(organization_id, month, year);
      }

      res.json({
        success: true,
        count: results.length,
        data: results
      });
    } catch (error) {
      console.error('Error in generateNativePayroll:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Native Engine: Get payroll records for an organization/user
   */
  static async getPayrollRecords(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id } = req.params;
      const { month, year, user_id, status } = req.query;

      let query = supabase
        .from('payroll')
        .select(`
          *,
          user:users!user_id (
            id, name, email, employee_id, department, designation, bank_account_number, bank_ifsc
          )
        `)
        .order('created_at', { ascending: false });

      if (user_id) {
        query = query.eq('user_id', user_id);
      } else if (organization_id) {
        const { data: orgUsers } = await supabase
          .from('users')
          .select('id')
          .or(`organization_id.eq.${organization_id},id.eq.${organization_id}`);
        
        const orgUserIds = (orgUsers || []).map(u => u.id);
        orgUserIds.push(organization_id);

        query = query.or(`organization_id.eq.${organization_id},user_id.in.(${orgUserIds.join(',')})`);
      }

      if (month) query = query.eq('month', parseInt(month as string));
      if (year) query = query.eq('year', parseInt(year as string));
      if (status) query = query.eq('status', status);

      const { data, error } = await query;

      if (error) throw error;

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in getPayrollRecords:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Native Engine: Approve payroll
   */
  static async approvePayroll(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { level, approved_by } = req.body; // level: 'admin' | 'org' | 'paid'

      if (!level || !approved_by) {
        res.status(400).json({ error: 'Missing level or approved_by' });
        return;
      }

      const updateData: Record<string, string | null> = {};
      if (level === 'admin') {
        updateData.status = 'admin_approved';
        updateData.admin_approved_at = new Date().toISOString();
        updateData.admin_approved_by = approved_by;
      } else if (level === 'org') {
        updateData.status = 'org_approved';
        updateData.org_approved_at = new Date().toISOString();
        updateData.org_approved_by = approved_by;
      } else if (level === 'paid') {
        updateData.status = 'paid';
        updateData.paid_at = new Date().toISOString();
        updateData.payment_reference = req.body.payment_reference || null;
      }

      const { data, error: updateError } = await supabase
        .from('payroll')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (updateError) throw updateError;

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in approvePayroll:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Native Engine: Update working and total days in payroll record
   */
  static async updatePayrollWorkingDays(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { present_days, total_days, updated_by } = req.body;

      const presentDays = Number(present_days);
      const totalDays = Number(total_days);

      if (!Number.isFinite(presentDays) || !Number.isFinite(totalDays)) {
        res.status(400).json({ error: 'present_days and total_days must be numbers' });
        return;
      }

      if (presentDays < 0 || totalDays < 0 || presentDays > totalDays) {
        res.status(400).json({ error: 'Invalid values: ensure 0 <= present_days <= total_days' });
        return;
      }

      const { data: existingRecord, error: fetchError } = await supabase
        .from('payroll')
        .select('user_id, month, year, half_days, paid_leaves, overtime_pay, allowances_total, late_penalty_deduction, statutory_deductions_total, other_deductions_total, metadata')
        .eq('id', id)
        .single();

      if (fetchError || !existingRecord) {
        throw fetchError || new Error('Payroll record not found');
      }

      const halfDays = Number(existingRecord.half_days || 0);
      const paidLeaves = Number(existingRecord.paid_leaves || 0);
      const accountedDays = halfDays + paidLeaves;
      const absentDays = Math.max(0, totalDays - presentDays - accountedDays);

      const { data: salaryStructure, error: salaryError } = await supabase
        .from('users')
        .select('salary, per_day_salary')
        .eq('id', existingRecord.user_id)
        .single();

      if (salaryError || !salaryStructure) {
        throw salaryError || new Error('User salary structure not found for payroll record');
      }

      const configuredPerDaySalary = Number(salaryStructure.per_day_salary || 0);
      const monthlySalary = Number(salaryStructure.salary || 0);
      const effectivePerDaySalary = configuredPerDaySalary > 0
        ? configuredPerDaySalary
        : (totalDays > 0 && monthlySalary > 0 ? monthlySalary / totalDays : 0);

      const basePay = presentDays * effectivePerDaySalary;
      const overtimePay = Number(existingRecord.overtime_pay || 0);
      const allowancesTotal = Number(existingRecord.allowances_total || 0);
      const grossSalary = basePay + overtimePay + allowancesTotal;

      const latePenaltyDeduction = Number(existingRecord.late_penalty_deduction || 0);
      const statutoryDeductionsTotal = Number(existingRecord.statutory_deductions_total || 0);
      const otherDeductionsTotal = Number(existingRecord.other_deductions_total || 0);
      const absentDeduction = absentDays * effectivePerDaySalary;
      const totalDeductions = latePenaltyDeduction + absentDeduction + statutoryDeductionsTotal + otherDeductionsTotal;
      const netSalary = grossSalary - totalDeductions;

      const existingMetadata = (existingRecord.metadata && typeof existingRecord.metadata === 'object')
        ? (existingRecord.metadata as Record<string, unknown>)
        : {};

      const metadata = {
        ...existingMetadata,
        total_days: totalDays,
        working_days_updated_by: updated_by || null,
        working_days_updated_at: new Date().toISOString()
      };

      const { data, error: updateError } = await supabase
        .from('payroll')
        .update({
          present_days: presentDays,
          absent_days: absentDays,
          base_pay: basePay,
          absent_deduction: absentDeduction,
          gross_salary: grossSalary,
          net_salary: netSalary,
          metadata
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError) throw updateError;

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in updatePayrollWorkingDays:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Native Engine: Get/Set Salary Structure
   */
  static async getSalaryStructure(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;

      const { data, error } = await supabase
        .from('users')
        .select('id, salary, per_day_salary, overtime_rate, deduction_per_late, salary_allowances, salary_deductions, pf_enabled, pf_amount, esi_enabled, esi_amount, preferences')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;

      // Transform user fields to salary structure format for frontend
      const formattedData = data ? {
        base_salary: data.salary,
        per_day_salary: data.per_day_salary,
        overtime_rate: data.overtime_rate,
        deduction_per_late: data.deduction_per_late,
        allowances: data.salary_allowances,
        deductions: data.salary_deductions,
        pf_enabled: data.pf_enabled,
        pf_amount: data.pf_amount,
        esi_enabled: data.esi_enabled,
        esi_amount: data.esi_amount,
        late_count: typeof data.preferences?.late_count === 'number' ? data.preferences.late_count : 0
      } : null;

      res.json({
        success: true,
        data: formattedData
      });
    } catch (error) {
      console.error('Error in getSalaryStructure:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  static async updateSalaryStructure(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const structureData = req.body;

      const { data: existingUser, error: existingUserError } = await supabase
        .from('users')
        .select('preferences')
        .eq('id', userId)
        .single();

      if (existingUserError) throw existingUserError;

      const currentPreferences =
        existingUser?.preferences && typeof existingUser.preferences === 'object'
          ? existingUser.preferences
          : {};

      // Extract specific fields for users table update
      const updateData = {
        salary: structureData.base_salary, // Map base_salary back to salary in users
        per_day_salary: structureData.per_day_salary,
        overtime_rate: structureData.overtime_rate,
        deduction_per_late: structureData.deduction_per_late,
        salary_allowances: structureData.allowances, // Map allowances to salary_allowances
        salary_deductions: structureData.deductions, // Map deductions to salary_deductions
        pf_enabled: structureData.pf_enabled,
        pf_amount: structureData.pf_amount,
        esi_enabled: structureData.esi_enabled,
        esi_amount: structureData.esi_amount,
        preferences: {
          ...currentPreferences,
          late_count: Number(structureData.late_count || 0)
        }
      };

      const { data, error } = await supabase
        .from('users')
        .update(updateData)
        .eq('id', userId)
        .select()
        .single();

      if (error) throw error;

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in updateSalaryStructure:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  static async getPayrollConfig(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      if (!organizationId) {
        res.status(400).json({ error: 'Organization ID is required' });
        return;
      }

      const { data: config, error } = await supabase
        .from('payroll_config')
        .select('*')
        .eq('organization_id', organizationId)
        .single();

      if (error || !config) {
        res.status(404).json({ error: 'Payroll configuration not found' });
        return;
      }

      res.json(config);
    } catch (error) {
      console.error('Error in getPayrollConfig:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  static async configurePayroll(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, payroll_system, api_key, api_url, sync_enabled } = req.body;

      if (!organization_id) {
        res.status(400).json({ error: 'Organization ID is required' });
        return;
      }

      const { data: existingConfig, error: checkError } = await supabase
        .from('payroll_config')
        .select('id')
        .eq('organization_id', organization_id)
        .single();

      if (checkError && checkError.code !== 'PGRST116') throw checkError;

      const configData = {
        organization_id,
        payroll_system,
        api_key,
        api_url,
        sync_enabled: sync_enabled ?? true,
        updated_at: new Date().toISOString()
      };

      let result;
      if (existingConfig) {
        // Update existing config
        const { data, error } = await supabase
          .from('payroll_config')
          .update(configData)
          .eq('organization_id', organization_id)
          .select()
          .single();

        if (error) throw error;
        result = data;
      } else {
        // Insert new config
        const { data, error } = await supabase
          .from('payroll_config')
          .insert({
            ...configData,
            created_at: new Date().toISOString()
          })
          .select()
          .single();

        if (error) throw error;
        result = data;
      }

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      console.error('Error in configurePayroll:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  static async getPayrollSyncLogs(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;
      const { limit = 50, offset = 0 } = req.query;

      if (!organizationId) {
        res.status(400).json({ error: 'Organization ID is required' });
        return;
      }

      const { data: logs, error, count } = await supabase
        .from('payroll_sync_logs')
        .select('*', { count: 'exact' })
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .range(Number(offset), Number(offset) + Number(limit) - 1);

      if (error) throw error;

      res.json({
        data: logs,
        pagination: {
          total: count,
          limit: Number(limit),
          offset: Number(offset)
        }
      });
    } catch (error) {
      console.error('Error in getPayrollSyncLogs:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
  static async updatePayrollRecord(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updateData = req.body;

      const { data, error } = await supabase
        .from('payroll')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in updatePayrollRecord:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}

