import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'

interface ChainConfig {
  id: string
  name: string
  description: string
  status: 'active' | 'inactive' | 'draft'
  steps: ChainStep[]
  created_at: string
  updated_at: string
}

interface ChainStep {
  id: string
  step_name: string
  step_type: 'trigger' | 'action' | 'condition'
  order: number
  config: any
}

export default function Chain() {
  const { data: user, loading: profileLoading } = useProfile()
  const [chains, setChains] = useState<ChainConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (user?.id) {
      loadChains()
    }
  }, [user?.id])

  const loadChains = async () => {
    try {
      setLoading(true)
      setError(null)

      // Mock data for demonstration
      const mockChains: ChainConfig[] = [
        {
          id: '1',
          name: 'Lead Qualification Chain',
          description: 'Automatically qualify leads based on source and behavior',
          status: 'active',
          steps: [
            { id: '1', step_name: 'New Lead Trigger', step_type: 'trigger', order: 1, config: { source: 'website' } },
            { id: '2', step_name: 'Check Lead Source', step_type: 'condition', order: 2, config: { field: 'source', operator: 'equals', value: 'google_ads' } },
            { id: '3', step_name: 'Assign to Manager', step_type: 'action', order: 3, config: { action: 'assign', role: 'manager' } }
          ],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        },
        {
          id: '2',
          name: 'Follow-up Automation',
          description: 'Send automated follow-up emails based on lead status',
          status: 'active',
          steps: [
            { id: '4', step_name: 'Lead Status Change', step_type: 'trigger', order: 1, config: { field: 'status', value: 'contacted' } },
            { id: '5', step_name: 'Send Email', step_type: 'action', order: 2, config: { template: 'follow_up', delay: '24h' } }
          ],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        },
        {
          id: '3',
          name: 'High-Value Lead Alert',
          description: 'Notify managers when high-value leads are created',
          status: 'draft',
          steps: [
            { id: '6', step_name: 'New Lead Trigger', step_type: 'trigger', order: 1, config: { source: 'any' } },
            { id: '7', step_name: 'Check Lead Value', step_type: 'condition', order: 2, config: { field: 'estimated_value', operator: 'greater_than', value: 10000 } },
            { id: '8', step_name: 'Send Notification', step_type: 'action', order: 3, config: { notification: 'high_value_lead' } }
          ],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }
      ]

      setChains(mockChains)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chains')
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
      case 'draft':
        return 'text-warning bg-warning-light'
      default:
        return 'text-neutral-500 bg-neutral-100'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return 'fas fa-play-circle'
      case 'inactive':
        return 'fas fa-pause-circle'
      case 'draft':
        return 'fas fa-edit'
      default:
        return 'fas fa-question-circle'
    }
  }

  const getStepIcon = (stepType: string) => {
    switch (stepType) {
      case 'trigger':
        return 'fas fa-bolt'
      case 'action':
        return 'fas fa-cog'
      case 'condition':
        return 'fas fa-question-circle'
      default:
        return 'fas fa-circle'
    }
  }

  const getStepColor = (stepType: string) => {
    switch (stepType) {
      case 'trigger':
        return 'text-primary'
      case 'action':
        return 'text-success'
      case 'condition':
        return 'text-warning'
      default:
        return 'text-neutral-500'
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
            <h3 className="text-lg font-semibold text-error-dark mb-1">Error Loading Chains</h3>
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
            <i className="fas fa-link text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Automation Chains</h1>
            <p className="text-neutral-600 text-lg">
              Create and manage automated workflows for your business processes
            </p>
          </div>
        </div>
      </div>

      {/* Chain Cards */}
      <div className="space-y-6">
        {chains.map((chain) => (
          <div key={chain.id} className="bg-white rounded-lg shadow-lg border p-6 hover:shadow-xl transition-shadow duration-200">
            <div className="flex items-start justify-between mb-4">
              <div className="flex-1">
                <div className="flex items-center mb-2">
                  <h3 className="text-xl font-semibold text-neutral-800 mr-3">{chain.name}</h3>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(chain.status)}`}>
                    <i className={`${getStatusIcon(chain.status)} mr-1`}></i>
                    {chain.status.charAt(0).toUpperCase() + chain.status.slice(1)}
                  </span>
                </div>
                <p className="text-neutral-600 mb-4">{chain.description}</p>
                
                {/* Chain Steps */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-neutral-700 mb-2">Workflow Steps:</h4>
                  <div className="flex flex-wrap gap-2">
                    {chain.steps.map((step, index) => (
                      <div key={step.id} className="flex items-center bg-neutral-50 rounded-lg px-3 py-2 text-sm">
                        <i className={`${getStepIcon(step.step_type)} ${getStepColor(step.step_type)} mr-2`}></i>
                        <span className="text-neutral-700">{step.step_name}</span>
                        {index < chain.steps.length - 1 && (
                          <i className="fas fa-arrow-right text-neutral-400 ml-2"></i>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-neutral-200">
              <div className="flex items-center text-sm text-neutral-500">
                <i className="fas fa-calendar mr-2"></i>
                <span>Created: {new Date(chain.created_at).toLocaleDateString()}</span>
                <span className="mx-2">•</span>
                <i className="fas fa-sync mr-2"></i>
                <span>Updated: {new Date(chain.updated_at).toLocaleDateString()}</span>
              </div>
              
              <div className="flex space-x-2">
                <button className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary-dark transition-colors duration-200">
                  <i className="fas fa-edit mr-2"></i>
                  Edit
                </button>
                <button className="bg-neutral-100 text-neutral-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-neutral-200 transition-colors duration-200">
                  <i className="fas fa-copy mr-2"></i>
                  Duplicate
                </button>
                <button className="bg-neutral-100 text-neutral-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-neutral-200 transition-colors duration-200">
                  <i className="fas fa-chart-line mr-2"></i>
                  Analytics
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add New Chain */}
      <div className="mt-8">
        <div className="bg-white rounded-lg shadow-lg border p-6">
          <div className="text-center">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-plus text-primary text-2xl"></i>
            </div>
            <h3 className="text-xl font-semibold text-neutral-800 mb-2">Create New Automation Chain</h3>
            <p className="text-neutral-600 mb-6">Build custom workflows to automate your business processes</p>
            <button className="bg-primary text-white px-6 py-3 rounded-lg font-medium hover:bg-primary-dark transition-colors duration-200">
              <i className="fas fa-plus mr-2"></i>
              Create Chain
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

