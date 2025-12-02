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

      if (!device.is_active) {
        res.status(400).json({ error: 'Biometric device is not active' });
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
      const result = await BiometricService.syncAttendance(device);

      // Update sync log
      await supabase
        .from('biometric_sync_logs')
        .update({
          status: result.status,
          records_processed: result.records_processed,
          error_message: result.error_message || null,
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
          status: result.status,
          records_processed: result.records_processed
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
   * Test biometric device connection
   */
  static async testConnection(req: Request, res: Response): Promise<void> {
    try {
      const { deviceId } = req.params;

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

      // Test connection
      const result = await BiometricService.testConnection(device);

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
}

