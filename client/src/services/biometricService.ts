import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  BiometricDevice,
  BiometricSyncLog,
  BiometricDeviceFormData
} from '../types/hrms'

export class BiometricService {
  constructor(private user: CrmUserProfile) { }

  /**
   * Register biometric device
   */
  async registerBiometricDevice(
    organizationId: string,
    deviceData: BiometricDeviceFormData
  ): Promise<BiometricDevice> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to register biometric devices')
      }

      // Check if device_id already exists
      const { data: existing } = await supabase
        .from('biometric_devices')
        .select('id')
        .eq('device_id', deviceData.device_id)
        .single()

      if (existing) {
        throw new Error('Device ID already exists')
      }

      const { data, error } = await supabase
        .from('biometric_devices')
        .insert({
          organization_id: organizationId,
          device_name: deviceData.device_name,
          device_id: deviceData.device_id,
          device_type: deviceData.device_type,
          api_endpoint: deviceData.api_endpoint || null,
          api_key: deviceData.api_key || null,
          location: deviceData.location || 'Main Office',
          sync_frequency: deviceData.sync_frequency,
          is_active: deviceData.is_active
        })
        .select()
        .single()

      if (error) {
        console.error('Error registering biometric device:', error)
        throw new Error(`Failed to register biometric device: ${error.message}`)
      }

      return data as BiometricDevice
    } catch (error) {
      console.error('Error in registerBiometricDevice:', error)
      throw error
    }
  }

  /**
   * Get biometric devices for organization
   */
  async getBiometricDevices(organizationId: string): Promise<BiometricDevice[]> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to view biometric devices')
      }

      const { data, error } = await supabase
        .from('biometric_devices')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching biometric devices:', error)
        throw new Error(`Failed to fetch biometric devices: ${error.message}`)
      }

      return (data as BiometricDevice[]) || []
    } catch (error) {
      console.error('Error in getBiometricDevices:', error)
      throw error
    }
  }

  /**
   * Update biometric device
   */
  async updateBiometricDevice(
    deviceId: string,
    deviceData: Partial<BiometricDeviceFormData>
  ): Promise<BiometricDevice> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to update biometric devices')
      }

      const updateData: Record<string, unknown> = {}
      if (deviceData.device_name) updateData.device_name = deviceData.device_name
      if (deviceData.device_type) updateData.device_type = deviceData.device_type
      if (deviceData.device_id) updateData.device_id = deviceData.device_id
      if (deviceData.api_endpoint !== undefined) updateData.api_endpoint = deviceData.api_endpoint || null
      if (deviceData.api_key !== undefined) updateData.api_key = deviceData.api_key || null
      if (deviceData.location) updateData.location = deviceData.location
      if (deviceData.sync_frequency) updateData.sync_frequency = deviceData.sync_frequency
      if (deviceData.is_active !== undefined) updateData.is_active = deviceData.is_active

      const { data, error } = await supabase
        .from('biometric_devices')
        .update(updateData)
        .eq('id', deviceId)
        .select()
        .single()

      if (error) {
        console.error('Error updating biometric device:', error)
        throw new Error(`Failed to update biometric device: ${error.message}`)
      }

      return data as BiometricDevice
    } catch (error) {
      console.error('Error in updateBiometricDevice:', error)
      throw error
    }
  }

  /**
   * Delete biometric device
   */
  async deleteBiometricDevice(deviceId: string): Promise<void> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to delete biometric devices')
      }

      const { error } = await supabase
        .from('biometric_devices')
        .delete()
        .eq('id', deviceId)

      if (error) {
        console.error('Error deleting biometric device:', error)
        throw new Error(`Failed to delete biometric device: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in deleteBiometricDevice:', error)
      throw error
    }
  }

  /**
   * Sync biometric data
   */
  async syncBiometricData(deviceId: string): Promise<BiometricSyncLog> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to sync biometric data')
      }

      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002'

      const response = await fetch(`${API_BASE_URL}/api/biometric/sync/${deviceId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || error.error || 'Failed to sync biometric data')
      }

      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in syncBiometricData:', error)
      throw error
    }
  }

  /**
   * Sync biometric data with range
   */
  async syncBiometricDataRange(deviceId: string, fromDate: Date, toDate: Date): Promise<{ success: boolean; message: string; records: number }> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to sync biometric data')
      }

      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002'

      const response = await fetch(`${API_BASE_URL}/api/biometric/sync-range/${deviceId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fromDate: fromDate.toISOString(),
          toDate: toDate.toISOString()
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || error.error || 'Failed to sync biometric data')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in syncBiometricDataRange:', error)
      throw error
    }
  }

  /**
   * Get biometric sync logs
   */
  async getBiometricSyncLogs(
    deviceId: string,
    limit: number = 50
  ): Promise<BiometricSyncLog[]> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to view biometric sync logs')
      }

      const { data, error } = await supabase
        .from('biometric_sync_logs')
        .select('*')
        .eq('device_id', deviceId)
        .order('sync_started_at', { ascending: false })
        .limit(limit)

      if (error) {
        console.error('Error fetching biometric sync logs:', error)
        throw new Error(`Failed to fetch biometric sync logs: ${error.message}`)
      }

      return (data as BiometricSyncLog[]) || []
    } catch (error) {
      console.error('Error in getBiometricSyncLogs:', error)
      throw error
    }
  }

  /**
   * Test biometric connection
   */
  async testBiometricConnection(deviceId: string): Promise<{ success: boolean; message: string }> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to test biometric connection')
      }

      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002'

      const response = await fetch(`${API_BASE_URL}/api/biometric/test-connection/${deviceId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || error.error || 'Failed to test biometric connection')
      }

      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in testBiometricConnection:', error)
      throw error
    }
  }
}
