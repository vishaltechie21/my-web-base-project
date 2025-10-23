import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { supabase } from '../../../supabase/lib/supabase'

interface IntegrationConfig {
  id: string
  platform: string
  status: 'active' | 'inactive' | 'pending'
  last_sync: string | null
  config_data: any
  created_at: string
}

export default function Integration() {
  const { data: user, loading: profileLoading } = useProfile()
  const [integrations, setIntegrations] = useState<IntegrationConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (user?.id) {
      loadIntegrations()
    }
  }, [user?.id])

  const loadIntegrations = async () => {
    try {
      setLoading(true)
      setError(null)

      // For now, we'll create mock data since we don't have a specific integrations table
      // In a real implementation, you would fetch from a database table
      const mockIntegrations: IntegrationConfig[] = [
        {
          id: '1',
          platform: 'Google Ads',
          status: 'active',
          last_sync: new Date().toISOString(),
          config_data: { account_id: '123456789' },
          created_at: new Date().toISOString()
        },
        {
          id: '2',
          platform: 'Meta Ads',
          status: 'active',
          last_sync: new Date().toISOString(),
          config_data: { account_id: '987654321' },
          created_at: new Date().toISOString()
        },
        {
          id: '3',
          platform: 'LinkedIn Ads',
          status: 'pending',
          last_sync: null,
          config_data: {},
          created_at: new Date().toISOString()
        }
      ]

      setIntegrations(mockIntegrations)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load integrations')
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'text-success bg-success-light'
      case 'inactive':
        return 'text-error bg-error-light'
      case 'pending':
        return 'text-warning bg-warning-light'
      default:
        return 'text-neutral-500 bg-neutral-100'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return 'fas fa-check-circle'
      case 'inactive':
        return 'fas fa-times-circle'
      case 'pending':
        return 'fas fa-clock'
      default:
        return 'fas fa-question-circle'
    }
  }

  if (profileLoading || loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-error-light border border-error-light rounded-lg p-6">
        <div className="flex items-center">
          <i className="fas fa-exclamation-triangle text-error text-xl mr-3"></i>
          <div>
            <h3 className="text-lg font-semibold text-error-dark mb-1">Error Loading Integrations</h3>
            <p className="text-error">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-cog text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Integration Management</h1>
            <p className="text-neutral-600 text-lg">
              Manage and configure your platform integrations
            </p>
          </div>
        </div>
      </div>

      {/* Integration Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {integrations.map((integration) => (
          <div key={integration.id} className="bg-white rounded-lg shadow-lg border p-6 hover:shadow-xl transition-shadow duration-200">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mr-3">
                  <i className="fas fa-plug text-primary text-lg"></i>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-neutral-800">{integration.platform}</h3>
                  <p className="text-sm text-neutral-500">Platform Integration</p>
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(integration.status)}`}>
                <i className={`${getStatusIcon(integration.status)} mr-1`}></i>
                {integration.status.charAt(0).toUpperCase() + integration.status.slice(1)}
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex items-center text-sm text-neutral-600">
                <i className="fas fa-calendar mr-2"></i>
                <span>Created: {new Date(integration.created_at).toLocaleDateString()}</span>
              </div>
              
              {integration.last_sync && (
                <div className="flex items-center text-sm text-neutral-600">
                  <i className="fas fa-sync mr-2"></i>
                  <span>Last Sync: {new Date(integration.last_sync).toLocaleDateString()}</span>
                </div>
              )}

              {integration.config_data?.account_id && (
                <div className="flex items-center text-sm text-neutral-600">
                  <i className="fas fa-id-card mr-2"></i>
                  <span>Account ID: {integration.config_data.account_id}</span>
                </div>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-neutral-200">
              <div className="flex space-x-2">
                <button className="flex-1 bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary-dark transition-colors duration-200">
                  <i className="fas fa-edit mr-2"></i>
                  Configure
                </button>
                <button className="flex-1 bg-neutral-100 text-neutral-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-neutral-200 transition-colors duration-200">
                  <i className="fas fa-sync mr-2"></i>
                  Sync Now
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add New Integration */}
      <div className="mt-8">
        <div className="bg-white rounded-lg shadow-lg border p-6">
          <div className="text-center">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-plus text-primary text-2xl"></i>
            </div>
            <h3 className="text-xl font-semibold text-neutral-800 mb-2">Add New Integration</h3>
            <p className="text-neutral-600 mb-6">Connect a new platform to expand your integration capabilities</p>
            <button className="bg-primary text-white px-6 py-3 rounded-lg font-medium hover:bg-primary-dark transition-colors duration-200">
              <i className="fas fa-plus mr-2"></i>
              Add Integration
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

