import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  BiometricDevice,
  BiometricSyncLog,
  BiometricDeviceFormData
} from '../../types/hrms'

export class BiometricService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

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

      const response = await fetch(`${API_BASE_URL}/api/biometric/devices`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organization_id: organizationId,
          ...deviceData
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to register biometric device')
      }

      const result = await response.json()
      return result.data as BiometricDevice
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

      const response = await fetch(`${API_BASE_URL}/api/biometric/devices/${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch biometric devices')
      }

      const result = await response.json()
      return (result.data as BiometricDevice[]) || []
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

      const response = await fetch(`${API_BASE_URL}/api/biometric/devices/${deviceId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(deviceData)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update biometric device')
      }

      const result = await response.json()
      return result.data as BiometricDevice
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

      const response = await fetch(`${API_BASE_URL}/api/biometric/devices/${deviceId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete biometric device')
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

      const response = await fetch(`${API_BASE_URL}/api/biometric/sync/${deviceId}`, {
        method: 'POST',
        headers: this.getHeaders()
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

      const response = await fetch(`${API_BASE_URL}/api/biometric/sync-range/${deviceId}`, {
        method: 'POST',
        headers: this.getHeaders(),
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

      const response = await fetch(`${API_BASE_URL}/api/biometric/sync-logs/${deviceId}?limit=${limit}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch biometric sync logs')
      }

      const result = await response.json()
      return (result.data as BiometricSyncLog[]) || []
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

      const response = await fetch(`${API_BASE_URL}/api/biometric/test-connection/${deviceId}`, {
        method: 'POST',
        headers: this.getHeaders()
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
