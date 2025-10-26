import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { supabase } from '../../../supabase/lib/supabase'

interface LeadChainData {
  id: string
  createdOn: string
  chainName: string
  source: string
  destination: string
  noOfLeads: number
  createdBy: string
  activeStatus: 'active' | 'inactive'
  recentLeadDate: string
}

interface LeadData {
  id: string
  lead_source: string | null
  ad_platform: string | null
  organization_id: string | null
  created_at: string
  organization?: {
    name: string
  } | null
}

export default function Chain() {
  const navigate = useNavigate()
  const { data: user, loading: profileLoading } = useProfile()
  const [leadChains, setLeadChains] = useState<LeadChainData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    if (user?.id) {
      loadLeadChains()
    }
  }, [user?.id])

  const loadLeadChains = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch real leads data from database
      const { data: leadsData, error: leadsError } = await supabase
        .from('leads')
        .select(`
          id,
          lead_source,
          organization_id,
          created_at,
          organization:users!leads_organization_id_fkey(name)
        `)
        .order('created_at', { ascending: false })

      if (leadsError) {
        throw leadsError
      }

      if (!leadsData || leadsData.length === 0) {
        setLeadChains([])
        return
      }

      // Group leads by source to create chain data
      const chainMap = new Map<string, {
        leads: any[]
        organizationName: string
        organizationId: string
      }>()

      leadsData.forEach((lead: any) => {
        const source = lead.lead_source || 'Direct Website'
        const orgName = lead.organization?.name || 'Unknown Organization'
        const orgId = lead.organization_id || 'unknown'

        if (!chainMap.has(source)) {
          chainMap.set(source, {
            leads: [],
            organizationName: orgName,
            organizationId: orgId
          })
        }

        chainMap.get(source)!.leads.push(lead)
      })

      // Transform grouped data into LeadChainData format
      const chainData: LeadChainData[] = Array.from(chainMap.entries()).map(([source, data], index) => {
        const sortedLeads = data.leads.sort((a, b) => 
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
        
        const oldestLead = sortedLeads[sortedLeads.length - 1]
        const newestLead = sortedLeads[0]

        return {
          id: `chain-${index + 1}`,
          createdOn: oldestLead.created_at.split('T')[0],
          chainName: `${source} Lead Form`,
          source: getSourceDisplayName(source),
          destination: `org-${truncateOrgId(data.organizationId)}`,
          noOfLeads: data.leads.length,
          createdBy: data.organizationName,
          activeStatus: 'active' as const,
          recentLeadDate: newestLead.created_at.split('T')[0]
        }
      })

      // Sort by number of leads (descending)
      chainData.sort((a, b) => b.noOfLeads - a.noOfLeads)

      setLeadChains(chainData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lead chains')
    } finally {
      setLoading(false)
    }
  }

  const getSourceDisplayName = (source: string): string => {
    const sourceMap: Record<string, string> = {
      // 'website': 'Direct Website Traffic',
      'excel import': 'Excel Import',
      // 'manual entry': 'Manual Entry',
      'meta webhook': 'Meta (Facebook, Instagram)',
      // 'meta': 'Meta (Facebook, Instagram)',
      // 'facebook': 'Facebook',
      // 'instagram': 'Instagram',
      'google': 'Google Ads',
      'linkedin': 'LinkedIn Ads',
      'twitter': 'Twitter/X Ads',
      'chat': 'Chat',
      // 'import lead': 'Import Lead'
    }

    return sourceMap[source.toLowerCase()] || source
  }

  const getStatusColor = (status: 'active' | 'inactive') => {
    return status === 'active' 
      ? 'text-success bg-success-light' 
      : 'text-error bg-error-light'
  }

  const getStatusIcon = (status: 'active' | 'inactive') => {
    return status === 'active' 
      ? 'fas fa-check-circle' 
      : 'fas fa-times-circle'
  }

  const getSourceIcon = (source: string): string => {
    const sourceLower = source.toLowerCase()
    
    // Meta/Facebook/Instagram
    if (sourceLower.includes('meta') || sourceLower.includes('facebook')) {
      return 'fab fa-facebook-f'
    }
    
    // Google
    if (sourceLower.includes('google')) {
      return 'fab fa-google'
    }
    
    // LinkedIn
    if (sourceLower.includes('linkedin')) {
      return 'fab fa-linkedin-in'
    }
    
    // Twitter/X
    if (sourceLower.includes('twitter') || sourceLower.includes('x ads')) {
      return 'fab fa-twitter'
    }
    
    // Excel Import
    if (sourceLower.includes('excel import') || sourceLower.includes('excel')) {
      return 'fas fa-file-excel'
    }
  
    
    // Chat
    if (sourceLower.includes('chat')) {
      return 'fas fa-comments'
    }
    
    // Default icon
    return 'fas fa-funnel-dollar'
  }

  const getSourceIconColor = (source: string): string => {
    const sourceLower = source.toLowerCase()
    
    // Brand colors for social media platforms using theme variables
    if (sourceLower.includes('meta')) {
      return 'text-primary'
    }

    
    if (sourceLower.includes('google')) {
      return 'text-error'
    }
    
    if (sourceLower.includes('linkedin')) {
      return 'text-info'
    }
    
    if (sourceLower.includes('twitter') || sourceLower.includes('x')) {
      return 'text-info'
    }
    
    if (sourceLower.includes('chat')) {
      return 'text-info'
    }
    
    // Default color
    return 'text-gray-500'
  }

  const truncateOrgId = (orgId: string, maxLength: number = 8) => {
    if (orgId.length <= maxLength) {
      return orgId
    }
    return orgId.substring(0, maxLength) + '...'
  }

  // Search functionality
  const handleSearch = (query: string) => {
    setSearchQuery(query)
  }

  const filteredChainsBySearch = leadChains.filter(chain => 
    chain.chainName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    chain.source.toLowerCase().includes(searchQuery.toLowerCase()) ||
    chain.createdBy.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const filteredChains = searchQuery ? filteredChainsBySearch : leadChains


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
            <h3 className="text-lg font-semibold text-error-dark mb-1">Error Loading Lead Chains</h3>
            <p className="text-error">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full px-2 sm:px-4 lg:px-6 py-4">
      {/* Header */}
      <div className="mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-link text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-neutral-800 mb-1">Lead Chain Data</h1>
              <p className="text-neutral-600 text-sm">
                Track and manage your lead generation chains
              </p>
            </div>
          </div>
          
          {/* Create New Lead Button */}
          <div className="flex items-center">
            <button
              onClick={() => navigate('/leads/new')}
              className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg font-medium transition-colors duration-200 flex items-center gap-2 shadow-sm hover:shadow-md"
            >
              <i className="fas fa-plus"></i>
              Create New Lead
            </button>
          </div>
        </div>
      </div>

      {/* Search Chains Section */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          {/* Search Input */}
          <div className="flex-1 max-w-md">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <i className="fas fa-search text-neutral-400"></i>
              </div>
              <input
                type="text"
                placeholder="Search chains by name, source, or creator..."
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                className="block w-full pl-10 pr-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                >
                  <i className="fas fa-times"></i>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-lg border overflow-hidden w-full">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  Created On
                </th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  Chain Name
                </th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  Source
                </th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  Destination
                </th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  No. of Leads
                </th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  Created By
                </th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  Recent Lead Date
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {filteredChains.map((chain) => (
                <tr key={chain.id} className="hover:bg-neutral-50 transition-colors duration-150">
                  <td className="px-3 py-3 text-sm text-neutral-700">
                    <div className="flex items-center">
                      <i className="fas fa-calendar text-neutral-400 mr-2"></i>
                      {new Date(chain.createdOn).toLocaleDateString()}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm text-neutral-800 font-medium">
                    {chain.chainName}
                  </td>
                  <td className="px-3 py-3 text-sm text-neutral-700">
                    <div className="flex items-center">
                      <i className={`${getSourceIcon(chain.source)} mr-2 ${getSourceIconColor(chain.source)}`}></i>
                      {chain.source}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm text-neutral-700">
                    <div className="flex items-center">
                      <i className="fas fa-hashtag text-primary mr-2"></i>
                      <span className="font-mono text-sm text-neutral-800">{chain.destination}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm text-neutral-700">
                    <div className="flex items-center">
                      <i className="fas fa-users text-info mr-2"></i>
                      <span className="font-semibold text-primary">{chain.noOfLeads}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm text-neutral-700">
                    <div className="flex items-center">
                      <i className="fas fa-building text-neutral-400 mr-2"></i>
                      {chain.createdBy}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(chain.activeStatus)}`}>
                      <i className={`${getStatusIcon(chain.activeStatus)} mr-1`}></i>
                      {chain.activeStatus.charAt(0).toUpperCase() + chain.activeStatus.slice(1)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-sm text-neutral-700">
                    <div className="flex items-center">
                      <i className="fas fa-clock text-neutral-400 mr-2"></i>
                      {new Date(chain.recentLeadDate).toLocaleDateString()}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Empty State */}
        {filteredChains.length === 0 && (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-search text-neutral-400 text-2xl"></i>
            </div>
            <h3 className="text-lg font-semibold text-neutral-700 mb-2">No Lead Chains Found</h3>
            <p className="text-neutral-500">
              No lead chains have been created yet.
            </p>
          </div>
        )}
      </div>

    </div>
  )
}