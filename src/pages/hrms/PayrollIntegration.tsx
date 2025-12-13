import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { PayrollService } from '../../services/payrollService'
import type { PayrollConfig, PayrollSyncLog, PayrollSyncType } from '../../types/hrms'
import Swal from 'sweetalert2'

export default function PayrollIntegration() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [config, setConfig] = useState<PayrollConfig | null>(null)
  const [syncLogs, setSyncLogs] = useState<PayrollSyncLog[]>([])
  const [showConfigForm, setShowConfigForm] = useState(false)
  const [configForm, setConfigForm] = useState({
    payroll_provider: '',
    api_endpoint: '',
    api_key: '',
    api_secret: '',
    sync_frequency: 'monthly' as 'daily' | 'weekly' | 'monthly',
    sync_enabled: false
  })
  const [initialFormState, setInitialFormState] = useState(configForm)
  const [testing, setTesting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [showUnsavedChangesDialog, setShowUnsavedChangesDialog] = useState(false)

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const payrollService = new PayrollService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const configData = await payrollService.getPayrollConfig(organizationId)
          setConfig(configData)
          if (configData) {
            const formData = {
              payroll_provider: configData.payroll_provider,
              api_endpoint: configData.api_endpoint,
              api_key: configData.api_key,
              api_secret: configData.api_secret,
              sync_frequency: configData.sync_frequency,
              sync_enabled: configData.sync_enabled
            }
            setConfigForm(formData)
            setInitialFormState(formData)
          } else {
            // Reset to initial state if no config exists
            const emptyForm = {
              payroll_provider: '',
              api_endpoint: '',
              api_key: '',
              api_secret: '',
              sync_frequency: 'monthly' as 'daily' | 'weekly' | 'monthly',
              sync_enabled: false
            }
            setConfigForm(emptyForm)
            setInitialFormState(emptyForm)
          }

          const logs = await payrollService.getPayrollSyncLogs(organizationId, { limit: 20 })
          setSyncLogs(logs)
        }
      } catch (error) {
        console.error('Error loading payroll data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  // Check if form has been modified
  const hasFormChanges = () => {
    return (
      configForm.payroll_provider !== initialFormState.payroll_provider ||
      configForm.api_endpoint !== initialFormState.api_endpoint ||
      configForm.api_key !== initialFormState.api_key ||
      configForm.api_secret !== initialFormState.api_secret ||
      configForm.sync_frequency !== initialFormState.sync_frequency ||
      configForm.sync_enabled !== initialFormState.sync_enabled
    )
  }

  // Handle modal close with unsaved changes check
  const handleCloseModal = () => {
    if (hasFormChanges()) {
      setShowUnsavedChangesDialog(true)
    } else {
      setShowConfigForm(false)
      // Reset form to initial state
      setConfigForm(initialFormState)
    }
  }

  // Handle discard changes
  const handleDiscardChanges = () => {
    setConfigForm(initialFormState)
    setShowUnsavedChangesDialog(false)
    setShowConfigForm(false)
  }

  // Handle save and close
  const handleSaveAndClose = async () => {
    await handleSaveConfig()
    setShowUnsavedChangesDialog(false)
  }

  const handleSaveConfig = async () => {
    if (!profile) return
    try {
      const payrollService = new PayrollService(profile)
      const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id
      if (!organizationId) return

      await payrollService.configurePayroll(organizationId, configForm)
      // Update initial state to current form state after successful save
      setInitialFormState(configForm)
      setShowConfigForm(false)
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error saving config:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to save configuration',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Initialize form state when modal opens
  const handleOpenModal = () => {
    if (config) {
      const formData = {
        payroll_provider: config.payroll_provider,
        api_endpoint: config.api_endpoint,
        api_key: config.api_key,
        api_secret: config.api_secret,
        sync_frequency: config.sync_frequency,
        sync_enabled: config.sync_enabled
      }
      setConfigForm(formData)
      setInitialFormState(formData)
    } else {
      const emptyForm = {
        payroll_provider: '',
        api_endpoint: '',
        api_key: '',
        api_secret: '',
        sync_frequency: 'monthly' as 'daily' | 'weekly' | 'monthly',
        sync_enabled: false
      }
      setConfigForm(emptyForm)
      setInitialFormState(emptyForm)
    }
    setShowConfigForm(true)
  }

  const handleTestConnection = async () => {
    if (!profile) return
    setTesting(true)
    try {
      const payrollService = new PayrollService(profile)
      const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id
      if (!organizationId) return

      const result = await payrollService.testPayrollConnection(organizationId)
      alert(result.message)
    } catch (error) {
      alert('Connection test failed')
    } finally {
      setTesting(false)
    }
  }

  const handleSync = async (syncType: PayrollSyncType) => {
    if (!profile) return
    setSyncing(true)
    try {
      const payrollService = new PayrollService(profile)
      const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id
      if (!organizationId) return

      await payrollService.syncPayrollData(organizationId, syncType)
      alert('Sync initiated successfully')
      // Reload data
      window.location.reload()
    } catch (error) {
      alert('Sync failed')
    } finally {
      setSyncing(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading payroll...</p>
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
            <i className="fas fa-dollar-sign text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Payroll Integration</h1>
            <p className="text-neutral-600 text-lg">Configure and manage payroll system integration</p>
          </div>
        </div>
        <button
          onClick={handleOpenModal}
          className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer"
        >
          <i className="fas fa-cog mr-2"></i>
          {config ? 'Update Configuration' : 'Configure'}
        </button>
      </div>

      {/* Configuration Status */}
      {config && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4">Configuration</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-neutral-600">Provider</label>
              <p className="text-neutral-900">{config.payroll_provider}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-neutral-600">Sync Frequency</label>
              <p className="text-neutral-900">{config.sync_frequency}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-neutral-600">Status</label>
              <p className={`${config.sync_enabled ? 'text-success' : 'text-error'}`}>
                {config.sync_enabled ? 'Enabled' : 'Disabled'}
              </p>
            </div>
            <div>
              <label className="text-sm font-medium text-neutral-600">Last Sync</label>
              <p className="text-neutral-900">
                {config.last_sync_at ? new Date(config.last_sync_at).toLocaleString() : 'Never'}
              </p>
            </div>
          </div>
          <div className="mt-4 flex space-x-3">
            <button
              onClick={handleTestConnection}
              disabled={testing}
              className="px-4 py-2 bg-info text-white rounded-lg hover:bg-info/90 disabled:opacity-50"
            >
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              onClick={() => handleSync('full')}
              disabled={syncing || !config.sync_enabled}
              className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success/90 disabled:opacity-50"
            >
              {syncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        </div>
      )}

      {/* Sync Logs */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Sync Logs</h2>
        {syncLogs.length === 0 ? (
          <p className="text-neutral-600">No sync logs found</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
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
                      <span className={`px-2 py-1 rounded text-sm ${
                        log.status === 'success' ? 'bg-success/10 text-success' :
                        log.status === 'failed' ? 'bg-error/10 text-error' :
                        'bg-warning/10 text-warning'
                      }`}>
                        {log.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">{log.records_synced} / {log.records_processed}</td>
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

      {/* Unsaved Changes Dialog */}
      {showUnsavedChangesDialog && (
        <div 
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60]"
          onClick={() => setShowUnsavedChangesDialog(false)}
        >
          <div 
            className="bg-white rounded-lg p-6 max-w-md w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-neutral-900">Unsaved Changes</h2>
              <button
                onClick={() => setShowUnsavedChangesDialog(false)}
                className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            <p className="text-neutral-600 mb-6">
              You have unsaved changes. What would you like to do?
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={handleDiscardChanges}
                className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                Discard
              </button>
              <button
                onClick={handleSaveAndClose}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Config Form Modal */}
      {showConfigForm && (
        <div 
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={handleCloseModal}
        >
          <div 
            className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-neutral-900">Payroll Configuration</h2>
              <button
                onClick={handleCloseModal}
                className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Provider</label>
                <select
                  value={configForm.payroll_provider}
                  onChange={(e) => setConfigForm({ ...configForm, payroll_provider: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select provider</option>
                  <option value="razorpay_payroll">Razorpay Payroll</option>
                  <option value="greytip">Greytip</option>
                  <option value="zoho_payroll">Zoho Payroll</option>
                  <option value="generic">Generic API</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">API Endpoint</label>
                <input
                  type="text"
                  value={configForm.api_endpoint}
                  onChange={(e) => setConfigForm({ ...configForm, api_endpoint: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="https://api.example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">API Key</label>
                <input
                  type="password"
                  value={configForm.api_key}
                  onChange={(e) => setConfigForm({ ...configForm, api_key: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">API Secret</label>
                <input
                  type="password"
                  value={configForm.api_secret}
                  onChange={(e) => setConfigForm({ ...configForm, api_secret: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Sync Frequency</label>
                <select
                  value={configForm.sync_frequency}
                  onChange={(e) => setConfigForm({ ...configForm, sync_frequency: e.target.value as any })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div className="flex items-center">
                <input
                  type="checkbox"
                  checked={configForm.sync_enabled}
                  onChange={(e) => setConfigForm({ ...configForm, sync_enabled: e.target.checked })}
                  className="w-4 h-4 text-primary"
                />
                <label className="ml-2 text-sm text-neutral-700">Enable automatic sync</label>
              </div>
              <div className="flex justify-end space-x-3">
                <button
                  onClick={handleCloseModal}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveConfig}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer"
                >
                  Save Configuration
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

