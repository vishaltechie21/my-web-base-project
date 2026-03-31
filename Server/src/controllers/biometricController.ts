// Biometric Integration Controller
// Handles biometric device integration for attendance tracking

import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { BiometricService } from '../services/biometricService.js';

export class BiometricController {
  /**
   * Sync attendance from biometric device
   */
  static async syncAttendance(req: Request, res: Response): Promise<void> {
    try {
      const { deviceId } = req.params;

      if (!deviceId) {
        res.status(400).json({ error: 'Missing required parameter: deviceId', message: 'Missing required parameter: deviceId' });
        return;
      }

      // Get device config
      const { data: device, error: deviceError } = await supabase
        .from('biometric_devices')
        .select('*')
        .eq('id', deviceId)
        .single();

      if (deviceError || !device) {
        res.status(404).json({ error: 'Biometric device not found', message: 'Biometric device not found' });
        return;
      }

      if (!device.is_active) {
        res.status(400).json({ error: 'Biometric device is not active', message: 'Biometric device is not active' });
        return;
      }

      // Create sync log
      const { data: syncLog, error: logError } = await supabase
        .from('biometric_sync_logs')
        .insert({
          device_id: deviceId,
          sync_type: 'attendance',
          status: 'success',
          records_processed: 0,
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
      // Use SoapBiometricService directly as it has the actual implementation
      const { SoapBiometricService } = await import('../services/soapBiometricService.js');

      const now = new Date();
      const startOfDay = new Date(now);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);

      const result = await SoapBiometricService.forceSyncDevice(deviceId, startOfDay, endOfDay);

      if (!result.success) {
        // Update sync log with failure
        await supabase
          .from('biometric_sync_logs')
          .update({
            status: 'failed',
            records_processed: 0,
            error_message: result.message,
            sync_completed_at: new Date().toISOString()
          })
          .eq('id', syncLog.id);

        throw new Error(result.message);
      }

      // Update sync log
      await supabase
        .from('biometric_sync_logs')
        .update({
          status: 'success',
          records_processed: result.records,
          error_message: null,
          sync_completed_at: new Date().toISOString()
        })
        .eq('id', syncLog.id);

      // Update last sync time
      await supabase
        .from('biometric_devices')
        .update({ last_sync_at: new Date().toISOString() })
        .eq('id', deviceId);

      res.json({
        success: true,
        data: {
          sync_log_id: syncLog.id,
          status: 'success',
          records_processed: result.records,
          logs: result.logs,
          requestXml: result.requestXml,
          responseXml: result.responseXml,
          processingReport: result.processingReport
        }
      });
    } catch (error) {
      console.error('Error in syncAttendance:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Sync attendance by date range
   */
  static async syncByRange(req: Request, res: Response): Promise<void> {
    try {
      const { deviceId } = req.params;
      const { fromDate, toDate } = req.body;

      if (!deviceId || !fromDate || !toDate) {
        res.status(400).json({ error: 'Missing required parameters: deviceId, fromDate, toDate', message: 'Missing required parameters: deviceId, fromDate, toDate' });
        return;
      }

      // Dynamic import to avoid circular dependencies if any, and access the static method
      const { SoapBiometricService } = await import('../services/soapBiometricService.js');

      const result = await SoapBiometricService.forceSyncDevice(
        deviceId,
        new Date(fromDate),
        new Date(toDate)
      );

      if (result.success) {
        res.json({
          ...result,
          logs: result.logs // Explicitly include logs
        });
      } else {
        res.status(500).json(result);
      }

    } catch (error) {
      console.error('Error in syncByRange:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Test biometric device connection
   */
  static async testConnection(req: Request, res: Response): Promise<void> {
    try {
      const { deviceId } = req.params;

      if (!deviceId) {
        res.status(400).json({ error: 'Missing required parameter: deviceId', message: 'Missing required parameter: deviceId' });
        return;
      }

      // Get device config
      const { data: device, error: deviceError } = await supabase
        .from('biometric_devices')
        .select('*')
        .eq('id', deviceId)
        .single();

      if (deviceError || !device) {
        res.status(404).json({ error: 'Biometric device not found', message: 'Biometric device not found' });
        return;
      }

      // Test connection
      let result;
      if (device.device_type === 'zkt' || device.device_type === 'soap') {
        // Use SoapBiometricService for ZKT/SOAP devices
        const { SoapBiometricService } = await import('../services/soapBiometricService.js');
        // Cast via unknown to ensure we satisfy the SoapBiometricService interface without using 'any'
        result = await SoapBiometricService.testConnection(device as unknown as import('../services/soapBiometricService.js').BiometricDevice);
      } else {
        // Use standard service for others
        result = await BiometricService.testConnection(device);
      }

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
   * Fetch attendance data from device
   */
  static async fetchAttendance(req: Request, res: Response): Promise<void> {
    try {
      const { deviceId } = req.params;
      const { startDate, endDate } = req.query;

      if (!deviceId) {
        res.status(400).json({ error: 'Missing required parameter: deviceId' });
        return;
      }

      // Get device config
      const { data: device, error: deviceError } = await supabase
        .from('biometric_devices')
        .select('*')
        .eq('id', deviceId)
        .single();

      if (deviceError || !device) {
        res.status(404).json({ error: 'Biometric device not found' });
        return;
      }

      // Fetch attendance
      const result = await BiometricService.fetchAttendance(
        device,
        startDate as string,
        endDate as string
      );

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      console.error('Error in fetchAttendance:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Register biometric device
   */
  static async registerDevice(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, ...deviceData } = req.body;
      const { data, error } = await supabase
        .from('biometric_devices')
        .insert({ organization_id, ...deviceData })
        .select()
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get biometric devices
   */
  static async getDevices(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;
      const { data, error } = await supabase
        .from('biometric_devices')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update biometric device
   */
  static async updateDevice(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { data, error } = await supabase
        .from('biometric_devices')
        .update(req.body)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete biometric device
   */
  static async deleteDevice(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { error } = await supabase
        .from('biometric_devices')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Device deleted successfully' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get biometric sync logs
   */
  static async getSyncLogs(req: Request, res: Response): Promise<void> {
    try {
      const { deviceId } = req.params;
      const { limit } = req.query;
      const { data, error } = await supabase
        .from('biometric_sync_logs')
        .select('*')
        .eq('device_id', deviceId)
        .order('sync_started_at', { ascending: false })
        .limit(limit ? parseInt(limit as string, 10) : 50);

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

