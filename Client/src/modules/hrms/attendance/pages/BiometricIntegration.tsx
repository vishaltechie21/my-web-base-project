import { useState, useEffect, useMemo } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { BiometricService } from '@hrms/attendance/api/biometricService'
import { PageHeader } from '@shared/components/ui/PageHeader'
import type { BiometricDevice, BiometricSyncLog } from '@hrms/types'
import Swal from 'sweetalert2'
import Loader from '@shared/components/Loader'
import {
  Button,
  DataTable,
  FormField,
  Input,
  Modal,
  ModalActions,
  RowActions,
  Select,
  StatusBadge,
  type DataTableColumn,
} from '@shared/components/ui'

const DEVICE_TYPE_LABEL: Record<string, string> = {
  zkt: 'ZKTeco',
  'real-time': 'Real-time',
  api_based: 'API Based',
}

const formatDateTime = (value: string | null) => (value ? new Date(value).toLocaleString() : '—')

const DEVICE_COLUMNS: DataTableColumn<BiometricDevice>[] = [
  { key: 'device_name', header: 'Device', isTitle: true },
  { key: 'device_id', header: 'Serial Number', phone: true },
  {
    key: 'device_type',
    header: 'Type',
    phone: true,
    cell: (device) => DEVICE_TYPE_LABEL[device.device_type] ?? (device.device_type || '—'),
  },
  { key: 'last_sync_at', header: 'Last Sync', phone: true, cell: (device) => formatDateTime(device.last_sync_at) },
  {
    key: 'is_active',
    header: 'Status',
    isBadge: true,
    cell: (device) => <StatusBadge status={device.is_active ? 'active' : 'inactive'} />,
  },
]

const SYNC_LOG_COLUMNS: DataTableColumn<BiometricSyncLog>[] = [
  { key: 'sync_type', header: 'Type', isTitle: true, cell: (log) => <span className="capitalize">{log.sync_type}</span> },
  {
    key: 'status',
    header: 'Status',
    isBadge: true,
    cell: (log) => (
      <StatusBadge
        tone={log.status === 'success' ? 'success' : log.status === 'failed' ? 'error' : 'warning'}
        label={log.status}
        className="capitalize"
      />
    ),
  },
  { key: 'records_processed', header: 'Records', phone: true },
  { key: 'sync_started_at', header: 'Started', phone: true, cell: (log) => formatDateTime(log.sync_started_at) },
  { key: 'sync_completed_at', header: 'Completed', phone: true, cell: (log) => formatDateTime(log.sync_completed_at) },
]

interface ApiPayloadLog {
  id: string
  timestamp: string
  action: string
  deviceName: string
  request: Record<string, unknown>
  response: Record<string, unknown>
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
  const [showPayloadLogs, setShowPayloadLogs] = useState(false)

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

  const addPayloadLog = (action: string, deviceName: string, request: Record<string, unknown>, response: Record<string, unknown>, status: 'success' | 'error') => {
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

      addPayloadLog('Sync Data', device.device_name, requestPayload, result as unknown as Record<string, unknown>, 'success')
      void Swal.fire({
        title: 'Sync Initiated',
        text: 'Synchronization started successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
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

  if (loading) return <Loader />

  const selectedDeviceName = devices.find((device) => device.id === selectedDevice)?.device_name

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3">
      <PageHeader
        title="Biometric Integration"
        subtitle="Configure and manage biometric attendance devices"
        icon="fa-solid fa-fingerprint"
        actions={
          <Button
            size="sm"
            icon="fas fa-plus"
            onClick={() => {
              resetDeviceForm()
              setShowDeviceForm(true)
            }}
          >
            Add Device
          </Button>
        }
      />

      <DataTable<BiometricDevice>
        title="Biometric Devices"
        subtitle="Select a device to see its sync history"
        data={devices}
        columns={DEVICE_COLUMNS}
        searchPlaceholder="Search devices..."
        searchKeys={['device_name', 'device_id', 'device_type']}
        emptyTitle="No devices configured"
        emptyIcon="fa-fingerprint"
        onRowClick={(device) => setSelectedDevice(device.id)}
        rowClassName={(device) => (device.id === selectedDevice ? 'bg-primary-50' : '')}
        rowActions={(device) => (
          <RowActions label={device.device_name}>
            <Button
              variant="secondary"
              size="xs"
              icon="fas fa-plug"
              disabled={testing}
              onClick={() => void handleTestConnection(device)}
            >
              Test
            </Button>
            <Button
              variant="soft"
              size="xs"
              icon="fas fa-rotate"
              disabled={syncing || !device.is_active}
              onClick={() => void handleSync(device)}
            >
              Sync now
            </Button>
          </RowActions>
        )}
      />

      {selectedDevice && (
        <DataTable<BiometricSyncLog>
          title={`Sync history: ${selectedDeviceName ?? 'device'}`}
          data={syncLogs}
          columns={SYNC_LOG_COLUMNS}
          showSearch={false}
          emptyTitle="No syncs yet"
          emptyIcon="fa-clock-rotate-left"
        />
      )}

      {payloadLogs.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xs">
          <button
            type="button"
            aria-expanded={showPayloadLogs}
            onClick={() => setShowPayloadLogs(!showPayloadLogs)}
            className="flex w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
          >
            <i className="fas fa-terminal text-xs text-primary" aria-hidden />
            Technical details of this session ({payloadLogs.length})
            <i className={`fas fa-chevron-${showPayloadLogs ? 'up' : 'down'} ml-auto text-xs text-neutral-500`} aria-hidden />
          </button>

          {showPayloadLogs && (
            <ul className="max-h-96 divide-y divide-neutral-200 overflow-y-auto border-t border-neutral-200">
              {payloadLogs.map((log) => (
                <li key={log.id} className="space-y-2 p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={log.status} />
                    <strong className="text-neutral-900">{log.action}</strong>
                    <span className="text-neutral-600">{log.deviceName}</span>
                    <time className="ml-auto text-neutral-500">{new Date(log.timestamp).toLocaleTimeString()}</time>
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    {([['Sent', log.request], ['Received', log.response]] as const).map(([heading, body]) => (
                      <div key={heading} className="min-w-0">
                        <p className="mb-1 text-neutral-500">{heading}</p>
                        <pre className="overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-[11px] text-neutral-700">
                          {JSON.stringify(body, null, 2)}
                        </pre>
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      
      {showDeviceForm && (
        <Modal
          isOpen
          onClose={() => void handleCloseDeviceForm()}
          title="Add Biometric Device"
          size="lg"
          footer={
            <ModalActions>
              <Button variant="secondary" size="sm" onClick={() => setShowDeviceForm(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSaveDevice}>
                Save Device
              </Button>
            </ModalActions>
          }
        >
          <div className="space-y-3">
            <FormField label="Device Name">
              <Input
                value={deviceForm.device_name}
                onChange={(e) => setDeviceForm({ ...deviceForm, device_name: e.target.value })}
              />
            </FormField>
            <FormField label="Device Serial Number">
              <Input
                value={deviceForm.device_id}
                onChange={(e) => setDeviceForm({ ...deviceForm, device_id: e.target.value })}
              />
            </FormField>
            <FormField label="Device Type">
              <Select
                value={deviceForm.device_type}
                onChange={(e) => setDeviceForm({ ...deviceForm, device_type: e.target.value })}
              >
                <option value="">Select type</option>
                <option value="zkt">ZKTeco</option>
                <option value="real-time">Real-time</option>
                <option value="api_based">API Based</option>
              </Select>
            </FormField>
            {['api_based', 'zkt', 'real-time'].includes(deviceForm.device_type) && (
              <>
                <FormField label="API Endpoint">
                  <Input
                    value={deviceForm.api_endpoint}
                    onChange={(e) => setDeviceForm({ ...deviceForm, api_endpoint: e.target.value })}
                    placeholder="http://168.220.248.132:314/iclock/WebAPIService.asmx"
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Username">
                    <Input
                      value={deviceForm.username}
                      onChange={(e) => setDeviceForm({ ...deviceForm, username: e.target.value })}
                      placeholder="admin"
                    />
                  </FormField>
                  <FormField label="Password">
                    <Input
                      type="password"
                      value={deviceForm.password}
                      onChange={(e) => setDeviceForm({ ...deviceForm, password: e.target.value })}
                      placeholder="••••••••"
                    />
                  </FormField>
                </div>
              </>
            )}
            <FormField label="Sync Frequency">
              <Select
                value={deviceForm.sync_frequency}
                onChange={(e) => setDeviceForm({ ...deviceForm, sync_frequency: e.target.value as 'realtime' | 'hourly' | 'daily' })}
              >
                <option value="realtime">Real-time</option>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
              </Select>
            </FormField>
            <div className="flex items-center">
              <input
                type="checkbox"
                checked={deviceForm.is_active}
                onChange={(e) => setDeviceForm({ ...deviceForm, is_active: e.target.checked })}
                className="w-4 h-4 text-primary"
              />
              <label className="ml-2 text-sm text-neutral-700">Active</label>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
