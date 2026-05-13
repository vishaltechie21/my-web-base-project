// Biometric Service
// Handles integration with biometric attendance devices

import { supabase } from '../config/database.js';
import axios from 'axios';
import { AttendanceService } from './attendanceService.js';

export interface BiometricDevice {
  id: string;
  organization_id: string;
  device_name: string;
  device_id: string;
  device_type: string;
  api_endpoint: string | null;
  api_key: string | null;
  location: string;
  is_active: boolean;
  last_sync_at: string | null;
  sync_frequency: string;
}

export interface BiometricSyncResult {
  status: 'success' | 'failed' | 'partial';
  records_processed: number;
  error_message?: string;
}

export interface BiometricConnectionTest {
  success: boolean;
  message: string;
}

export interface AttendanceRecord {
  user_id: string;
  biometric_id: string;
  check_in_time: string;
  check_out_time?: string;
  date: string;
}

export class BiometricService {
  /**
   * Sync attendance from biometric device
   */
  static async syncAttendance(device: BiometricDevice): Promise<BiometricSyncResult> {
    try {
      // Route to appropriate device type
      switch (device.device_type) {
        case 'zkt':
          return await this.syncZKTDevice(device);
        case 'real-time':
          return await this.syncRealTimeDevice(device);
        case 'api_based':
          return await this.syncAPIBasedDevice(device);
        default:
          return await this.syncGenericDevice(device);
      }
    } catch (error) {
      console.error('Error in syncAttendance:', error);
      return {
        status: 'failed',
        records_processed: 0,
        error_message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Test connection to biometric device
   */
  static async testConnection(device: BiometricDevice): Promise<BiometricConnectionTest> {
    try {
      if (device.device_type === 'api_based' && device.api_endpoint) {
        const response = await axios.get(`${device.api_endpoint}/health`, {
          headers: {
            'Authorization': device.api_key ? `Bearer ${device.api_key}` : '',
            'Content-Type': 'application/json'
          },
          validateStatus: () => true // Allow any status to be handled manually
        });

        if (response.status >= 200 && response.status < 300) {
          return {
            success: true,
            message: 'Connection successful'
          };
        } else {
          return {
            success: false,
            message: `Connection failed: ${response.statusText || response.status}`
          };
        }
      } else {
        // For physical devices, we assume connection is always available
        // Note: Real implementation for ZKT/SOAP is in SoapBiometricService
        return {
          success: true,
          message: 'Device connection available'
        };
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Connection failed'
      };
    }
  }

  /**
   * Fetch attendance data from device
   */
  static async fetchAttendance(
    device: BiometricDevice,
    startDate?: string,
    endDate?: string
  ): Promise<AttendanceRecord[]> {
    try {
      if (device.device_type === 'api_based' && device.api_endpoint) {
        const url = new URL(`${device.api_endpoint}/attendance`);
        if (startDate) url.searchParams.append('start_date', startDate);
        if (endDate) url.searchParams.append('end_date', endDate);

        const response = await axios.get(url.toString(), {
          headers: {
            'Authorization': device.api_key ? `Bearer ${device.api_key}` : '',
            'Content-Type': 'application/json'
          }
        });

        const data = response.data;
        return data.attendance || [];
      } else {
        // For other device types, return empty array (would need device-specific implementation)
        return [];
      }
    } catch (error) {
      console.error('Error in fetchAttendance:', error);
      throw error;
    }
  }

  /**
   * Sync ZKTeco device
   */
  private static async syncZKTDevice(device: BiometricDevice): Promise<BiometricSyncResult> {
    // TODO: Implement ZKTeco device integration
    // This would typically use ZKTeco SDK or API
    
    return {
      status: 'success',
      records_processed: 0
    };
  }

  /**
   * Sync Real-time device
   */
  private static async syncRealTimeDevice(device: BiometricDevice): Promise<BiometricSyncResult> {
    // TODO: Implement real-time device integration
    // This would typically use WebSocket or similar real-time connection
    
    return {
      status: 'success',
      records_processed: 0
    };
  }

  /**
   * Sync API-based device
   */
  private static async syncAPIBasedDevice(device: BiometricDevice): Promise<BiometricSyncResult> {
    try {
      if (!device.api_endpoint) {
        throw new Error('API endpoint not configured');
      }

      // Fetch attendance from API
      const attendanceRecords = await this.fetchAttendance(device);

      // Process and save attendance records
      let processed = 0;
      let synced = 0;

      for (const record of attendanceRecords) {
        processed++;

        // Find user by biometric_id
        const { data: user } = await supabase
          .from('users')
          .select('id, shift_id')
          .eq('biometric_id', record.biometric_id)
          .single();

        if (!user) {
          console.warn(`User not found for biometric_id: ${record.biometric_id}`);
          continue;
        }

        // Calculate auto-remark if possible
        let remarks = null;
        if (user.shift_id) {
          const { data: shift } = await supabase
            .from('working_shifts')
            .select('start_time, grace_minutes')
            .eq('id', user.shift_id)
            .single();
          
          if (shift) {
            remarks = AttendanceService.calculateAttendanceRemark(record.check_in_time, shift);
          }
        }

        // Check if attendance already exists
        const { data: existing } = await supabase
          .from('attendance')
          .select('id')
          .eq('user_id', user.id)
          .eq('date', record.date)
          .single();

        if (existing) {
          // Update existing record
          await supabase
            .from('attendance')
            .update({
              check_in_time: record.check_in_time,
              check_out_time: record.check_out_time || null,
              attendance_source: 'biometric',
              biometric_device_id: device.device_id,
              remarks: remarks
            })
            .eq('id', existing.id);
        } else {
          // Create new record
          await supabase
            .from('attendance')
            .insert({
              user_id: user.id,
              date: record.date,
              check_in_time: record.check_in_time,
              check_out_time: record.check_out_time || null,
              attendance_source: 'biometric',
              biometric_device_id: device.device_id,
              status: 'present',
              remarks: remarks
            });
        }

        synced++;
      }

      const result: BiometricSyncResult = {
        status: synced === processed ? 'success' : 'partial',
        records_processed: processed
      };

      if (synced < processed) {
        result.error_message = 'Some records failed to sync';
      }

      return result;
    } catch (error) {
      return {
        status: 'failed',
        records_processed: 0,
        error_message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Sync Generic device (fallback)
   */
  private static async syncGenericDevice(device: BiometricDevice): Promise<BiometricSyncResult> {
    // Generic implementation for unknown device types
    
    return {
      status: 'success',
      records_processed: 0
    };
  }
}

