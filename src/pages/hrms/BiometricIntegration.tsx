import { useState, useEffect, useMemo } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { BiometricService } from '../../services/biometricService'
import type { BiometricDevice, BiometricSyncLog } from '../../types/hrms'
import Swal from 'sweetalert2'

interface ApiPayloadLog {
  id: string
  timestamp: string
  action: string
  deviceName: string
<<<<<<< HEAD
  request: unknown
  response: unknown
=======
  request: Record<string, unknown>
  response: Record<string, unknown>
>>>>>>> 5aa23a848e4a0a1b983bc1ac751767e6ea6a7315
  status: 'success' | 'error' | 'pending'
}

export default function BiometricIntegration() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [devices, setDevices] = useState<BiometricDevice[]>([])
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null)
  const [syncLogs, setSyncLogs] = useState<BiometricSyncLog[]>([])
  const [showDeviceForm, setShowDeviceForm] = useState(false)
  const [deviceForm, setDeviceForm] = useState({
    device_name: '',
    device_id: '',
    device_type: '',
    api_endpoint: '',
    api_key: '',
    username: '',
    password: '',
    sync_frequency: 'daily' as 'realtime' | 'hourly' | 'daily',
    is_active: true
  })
  const [initialDeviceForm, setInitialDeviceForm] = useState(deviceForm)
  const [testing, setTesting] = useState(false)
  const [syncing, setSyncing] = useState(false)

  // Payload Logs State
  const [payloadLogs, setPayloadLogs] = useState<ApiPayloadLog[]>([])
  const [showPayloadLogs, setShowPayloadLogs] = useState(true)

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const biometricService = new BiometricService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const devicesData = await biometricService.getBiometricDevices(organizationId)
          setDevices(devicesData)
        }
      } catch (error) {
        console.error('Error loading biometric data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  useEffect(() => {
    if (!selectedDevice || !profile) return

    const loadSyncLogs = async () => {
      try {
        const biometricService = new BiometricService(profile)
        const logs = await biometricService.getBiometricSyncLogs(selectedDevice)
        setSyncLogs(logs)
      } catch (error) {
        console.error('Error loading sync logs:', error)
      }
    }

    loadSyncLogs()
  }, [selectedDevice, profile])

<<<<<<< HEAD
  const addPayloadLog = (action: string, deviceName: string, request: unknown, response: unknown, status: 'success' | 'error') => {
=======
  const addPayloadLog = (action: string, deviceName: string, request: Record<string, unknown>, response: unknown, status: 'success' | 'error') => {
>>>>>>> 5aa23a848e4a0a1b983bc1ac751767e6ea6a7315
    const newLog: ApiPayloadLog = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      action,
      deviceName,
      request,
      response: response as Record<string, unknown>,
      status
    }
    setPayloadLogs(prev => [newLog, ...prev])
  }

  const handleSaveDevice = async () => {
    if (!profile) return
    try {
      const biometricService = new BiometricService(profile)
      const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id
      if (!organizationId) return

      // Prepare submission data
      const submissionData = {
        device_name: deviceForm.device_name,
        device_id: deviceForm.device_id,
        device_type: deviceForm.device_type,
        api_endpoint: deviceForm.api_endpoint,
        sync_frequency: deviceForm.sync_frequency,
        is_active: deviceForm.is_active,
        api_key: (deviceForm.username || deviceForm.password)
          ? JSON.stringify({ username: deviceForm.username, password: deviceForm.password })
          : deviceForm.api_key
      }

      await biometricService.registerBiometricDevice(organizationId, submissionData)
      setShowDeviceForm(false)
      resetDeviceForm()
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error saving device:', error)
      alert('Failed to save device')
    }
  }

  const handleTestConnection = async (device: BiometricDevice) => {
    if (!profile) return
    setTesting(true)
    const requestPayload = { deviceId: device.id, deviceName: device.device_name, url: device.api_endpoint }

    try {
      const biometricService = new BiometricService(profile)
      const result = await biometricService.testBiometricConnection(device.id)

      addPayloadLog('Test Connection', device.device_name, requestPayload, result, 'success')
      await Swal.fire({
        title: 'Connection Successful',
        text: result.message,
        icon: 'success',
        timer: 2000
      })
    } catch (error) {
      addPayloadLog('Test Connection', device.device_name, requestPayload, { error: error instanceof Error ? error.message : 'Unknown error' }, 'error')
      await Swal.fire('Connection Failed', error instanceof Error ? error.message : 'Unknown error', 'error')
    } finally {
      setTesting(false)
    }
  }

  const handleSync = async (device: BiometricDevice) => {
    if (!profile) return
    setSyncing(true)
    const requestPayload = { deviceId: device.id, deviceName: device.device_name, action: 'Trigger Sync' }

    try {
      const biometricService = new BiometricService(profile)
      const result = await biometricService.syncBiometricData(device.id)

      addPayloadLog('Sync Data', device.device_name, requestPayload, result, 'success')
      await Swal.fire({
        title: 'Sync Initiated',
        text: 'Synchronization started successfully',
        icon: 'success',
        timer: 1500
      })

      // Reload logs logs
      if (selectedDevice === device.id) {
        const logs = await biometricService.getBiometricSyncLogs(device.id)
        setSyncLogs(logs)
      }
    } catch (error) {
      addPayloadLog('Sync Data', device.device_name, requestPayload, { error: error instanceof Error ? error.message : 'Unknown error' }, 'error')
      await Swal.fire('Sync Failed', error instanceof Error ? error.message : 'Unknown error', 'error')
    } finally {
      setSyncing(false)
    }
  }

  const isDeviceFormDirty = useMemo(() => {
    return (
      deviceForm.device_name.trim() !== initialDeviceForm.device_name.trim() ||
      deviceForm.device_id.trim() !== initialDeviceForm.device_id.trim() ||
      deviceForm.device_type !== initialDeviceForm.device_type ||
      deviceForm.api_endpoint.trim() !== initialDeviceForm.api_endpoint.trim() ||
      deviceForm.api_key.trim() !== initialDeviceForm.api_key.trim() ||
      deviceForm.username.trim() !== initialDeviceForm.username.trim() ||
      deviceForm.password.trim() !== initialDeviceForm.password.trim() ||
      deviceForm.sync_frequency !== initialDeviceForm.sync_frequency ||
      deviceForm.is_active !== initialDeviceForm.is_active
    )
  }, [deviceForm, initialDeviceForm])

  const resetDeviceForm = () => {
    const reset = {
      device_name: '',
      device_id: '',
      device_type: '',
      api_endpoint: '',
      api_key: '',
      username: '',
      password: '',
      sync_frequency: 'daily' as 'realtime' | 'hourly' | 'daily',
      is_active: true
    }
    setDeviceForm(reset)
    setInitialDeviceForm(reset)
  }

  const handleCloseDeviceForm = async () => {
    if (!isDeviceFormDirty) {
      setShowDeviceForm(false)
      resetDeviceForm()
      return
    }

    const result = await Swal.fire({
      title: 'Unsaved Changes',
      text: 'You have unsaved changes. What would you like to do?',
      icon: 'warning',
      showDenyButton: true,
      confirmButtonText: 'Save Changes',
      denyButtonText: 'Discard',
    })

    if (result.isConfirmed) {
      await handleSaveDevice()
    } else if (result.isDenied) {
      resetDeviceForm()
      setShowDeviceForm(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading biometric...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-fingerprint text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Biometric Integration</h1>
            <p className="text-neutral-600 text-lg">Configure and manage biometric attendance devices</p>
          </div>
        </div>
        <button
          onClick={() => {
            resetDeviceForm()
            setShowDeviceForm(true)
          }}
          className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
        >
          <i className="fas fa-plus mr-2"></i>
          Add Device
        </button>
      </div>

      {/* Devices */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Biometric Devices</h2>
        {devices.length === 0 ? (
          <p className="text-neutral-600">No devices configured</p>
        ) : (
          <div className="space-y-4">
            {devices.map((device) => (
              <div
                key={device.id}
                className={`border rounded-lg p-4 cursor-pointer transition-colors ${selectedDevice === device.id ? 'border-primary bg-primary/5' : 'border-neutral-200 hover:border-primary/50'
                  }`}
                onClick={() => setSelectedDevice(device.id)}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold text-neutral-900">{device.device_name}</h3>
                    <p className="text-sm text-neutral-600">Device ID: {device.device_id}</p>
                    <p className="text-sm text-neutral-600">Type: {device.device_type}</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`px-2 py-1 rounded text-sm ${device.is_active ? 'bg-success/10 text-success' : 'bg-neutral-200 text-neutral-600'
                      }`}>
                      {device.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
                {selectedDevice === device.id && (
                  <div className="mt-4 flex space-x-3 border-t border-neutral-200 pt-4">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleTestConnection(device)
                      }}
                      disabled={testing}
                      className="px-4 py-2 bg-info text-white rounded-lg hover:bg-info/90 disabled:opacity-50"
                    >
                      {testing ? (
                        <><i className="fas fa-spinner fa-spin mr-2"></i>Testing...</>
                      ) : 'Test Connection'}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleSync(device)
                      }}
                      disabled={syncing || !device.is_active}
                      className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success/90 disabled:opacity-50"
                    >
                      {syncing ? (
                        <><i className="fas fa-spinner fa-spin mr-2"></i>Syncing...</>
                      ) : 'Sync Now'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sync Logs */}
      {selectedDevice && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4">Sync Logs</h2>
          {syncLogs.length === 0 ? (
            <p className="text-neutral-600">No sync logs found</p>
          ) : (
            <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
              <table className="w-full">
                <thead className="sticky top-0 bg-white shadow-sm">
                  <tr className="border-b border-neutral-200">
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Type</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Records</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Started</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {syncLogs.map((log) => (
                    <tr key={log.id} className="border-b border-neutral-200 hover:bg-neutral-50">
                      <td className="py-3 px-4">{log.sync_type}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded text-sm ${log.status === 'success' ? 'bg-success/10 text-success' :
                          log.status === 'failed' ? 'bg-error/10 text-error' :
                            'bg-warning/10 text-warning'
                          }`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">{log.records_processed}</td>
                      <td className="py-3 px-4">{new Date(log.sync_started_at).toLocaleString()}</td>
                      <td className="py-3 px-4">
                        {log.sync_completed_at ? new Date(log.sync_completed_at).toLocaleString() : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Payload Logs Section */}
      <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
        <div
          className="p-4 bg-neutral-100 flex items-center justify-between cursor-pointer hover:bg-neutral-200 transition-colors"
          onClick={() => setShowPayloadLogs(!showPayloadLogs)}
        >
          <div className="flex items-center">
            <i className="fas fa-terminal text-neutral-600 mr-2"></i>
            <h2 className="text-lg font-semibold text-neutral-900">Payload / Action Logs</h2>
            {payloadLogs.length > 0 && (
              <span className="ml-3 px-2 py-0.5 bg-primary text-white text-xs rounded-full">
                {payloadLogs.length}
              </span>
            )}
          </div>
          <i className={`fas fa-chevron-${showPayloadLogs ? 'up' : 'down'} text-neutral-500`}></i>
        </div>

        {showPayloadLogs && (
          <div className="p-4 bg-neutral-900 text-neutral-200 font-mono text-sm max-h-[400px] overflow-y-auto w-full">
            {payloadLogs.length === 0 ? (
              <p className="text-neutral-500 italic p-4 text-center">No actions performed yet. Click Test Connection or Sync Now.</p>
            ) : (
              <div className="space-y-4">
                {payloadLogs.map((log) => (
                  <div key={log.id} className="border border-neutral-700 rounded p-3 bg-neutral-800">
                    <div className="flex justify-between items-start mb-2 border-b border-neutral-700 pb-2">
                      <div>
                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-bold mr-2 ${log.status === 'success' ? 'bg-green-900 text-green-300' :
                          log.status === 'error' ? 'bg-red-900 text-red-300' : 'bg-yellow-900 text-yellow-300'
                          }`}>
                          {log.status.toUpperCase()}
                        </span>
                        <span className="text-neutral-300 font-bold">{log.action}</span>
                        <span className="text-neutral-500 mx-2">|</span>
                        <span className="text-neutral-400">{log.deviceName}</span>
                      </div>
                      <span className="text-neutral-500 text-xs">{new Date(log.timestamp).toLocaleTimeString()}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-neutral-500 mb-1 uppercase tracking-wider">Request Payload</p>
                        <div className="bg-black p-2 rounded overflow-x-auto text-xs text-blue-300">
                          <pre>{JSON.stringify(log.request, null, 2)}</pre>
                        </div>
                      </div>
                      <div>
                        <p className="text-xs text-neutral-500 mb-1 uppercase tracking-wider">Response Payload</p>
                        <div className="bg-black p-2 rounded overflow-x-auto text-xs text-green-300">
                          <pre>{JSON.stringify(log.response, null, 2)}</pre>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Device Form Modal */}
      {showDeviceForm && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => void handleCloseDeviceForm()}
        >
          <div
            className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-neutral-900">Add Biometric Device</h2>
              <button
                onClick={() => void handleCloseDeviceForm()}
                className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
                aria-label="Close device form"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Device Name</label>
                <input
                  type="text"
                  value={deviceForm.device_name}
                  onChange={(e) => setDeviceForm({ ...deviceForm, device_name: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Device Serial Number</label>
                <input
                  type="text"
                  value={deviceForm.device_id}
                  onChange={(e) => setDeviceForm({ ...deviceForm, device_id: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Device Type</label>
                <select
                  value={deviceForm.device_type}
                  onChange={(e) => setDeviceForm({ ...deviceForm, device_type: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select type</option>
                  <option value="zkt">ZKTeco</option>
                  <option value="real-time">Real-time</option>
                  <option value="api_based">API Based</option>
                </select>
              </div>
            </div>
            {['api_based', 'zkt', 'real-time'].includes(deviceForm.device_type) && (
              <>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">API Endpoint</label>
                  <input
                    type="text"
                    value={deviceForm.api_endpoint}
                    onChange={(e) => setDeviceForm({ ...deviceForm, api_endpoint: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="http://168.220.248.132:314/iclock/WebAPIService.asmx"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">Username</label>
                    <input
                      type="text"
                      value={deviceForm.username}
                      onChange={(e) => setDeviceForm({ ...deviceForm, username: e.target.value })}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="admin"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">Password</label>
                    <input
                      type="password"
                      value={deviceForm.password}
                      onChange={(e) => setDeviceForm({ ...deviceForm, password: e.target.value })}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="••••••••"
                    />
                  </div>
                </div>
              </>
            )}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">Sync Frequency</label>
              <select
                value={deviceForm.sync_frequency}
                onChange={(e) => setDeviceForm({ ...deviceForm, sync_frequency: e.target.value as 'realtime' | 'hourly' | 'daily' })}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="realtime">Real-time</option>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
              </select>
            </div>
            <div className="flex items-center">
              <input
                type="checkbox"
                checked={deviceForm.is_active}
                onChange={(e) => setDeviceForm({ ...deviceForm, is_active: e.target.checked })}
                className="w-4 h-4 text-primary"
              />
              <label className="ml-2 text-sm text-neutral-700">Active</label>
            </div>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowDeviceForm(false)}
                className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveDevice}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90"
              >
                Save Device
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
