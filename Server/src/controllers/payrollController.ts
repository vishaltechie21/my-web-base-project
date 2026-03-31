// Payroll Integration Controller
// Handles payroll system integration via external APIs

import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { PayrollService } from '../services/payrollService.js';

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
   * Get payroll configuration
   */
  static async getPayrollConfig(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;
      const { data, error } = await supabase
        .from('payroll_config')
        .select('*')
        .eq('organization_id', organizationId)
        .single();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      res.json({ success: true, data: data || null });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Configure payroll
   */
  static async configurePayroll(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, ...config } = req.body;
      
      const { data: existing } = await supabase
        .from('payroll_config')
        .select('id')
        .eq('organization_id', organization_id)
        .single();

      let result;
      if (existing) {
        const { data, error } = await supabase
          .from('payroll_config')
          .update({
            ...config,
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id)
          .select()
          .single();
        if (error) throw error;
        result = data;
      } else {
        const { data, error } = await supabase
          .from('payroll_config')
          .insert({
            organization_id,
            ...config,
            updated_at: new Date().toISOString()
          })
          .select()
          .single();
        if (error) throw error;
        result = data;
      }

      res.json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get payroll sync logs
   */
  static async getPayrollSyncLogs(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;
      const { sync_type, limit } = req.query;

      let query = supabase
        .from('payroll_sync_logs')
        .select('*')
        .eq('organization_id', organizationId);

      if (sync_type) {
        query = query.eq('sync_type', sync_type);
      }

      query = query.order('sync_started_at', { ascending: false });

      if (limit) {
        query = query.limit(parseInt(limit as string, 10));
      } else {
        query = query.limit(50);
      }

      const { data, error } = await query;
      if (error) throw error;

      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

