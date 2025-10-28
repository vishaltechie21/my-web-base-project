import { useEffect, useState } from 'react'
import { LeadSourceStatsService, type LeadSourceStats } from '../services/leadSourceStatsService'

interface LeadSourceStatsProps {
  organizationId?: string
  className?: string
  userRole?: string
  onCardClick?: (source: string) => void
  activeFilter?: string
}

/**
 * Component to display mixed lead source statistics as stat cards
 * Website data comes from ad_platform, others from lead_source
 */
export default function LeadSourceStats({ organizationId, className = '', userRole, onCardClick, activeFilter }: LeadSourceStatsProps) {
  const [stats, setStats] = useState<LeadSourceStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Only show for administrators and organizations
  if (userRole !== 'administrator' && userRole !== 'organization') {
    return null
  }

  useEffect(() => {
    const fetchStats = async () => {
      try {
        setLoading(true)
        setError(null)
        
        const response = await LeadSourceStatsService.getLeadSourceStats(organizationId)
        const categorizedStats = LeadSourceStatsService.categorizeLeadSources(response.stats)
        
        // Debug: Show categorization details in console
        LeadSourceStatsService.debugLeadCategorization(organizationId)
        console.log('📊 Raw stats before categorization:', response.stats)
        console.log('📊 Categorized stats:', categorizedStats)
        
        setStats(categorizedStats)
      } catch (err) {
        setError('Failed to fetch lead source statistics')
        console.error('Error fetching lead source stats:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchStats()
  }, [organizationId])

  const getSourceIcon = (source: string) => {
    switch (source.toLowerCase()) {
      case 'meta':
        return 'fab fa-facebook'
      case 'google':
        return 'fab fa-google'
      case 'manual':
        return 'fas fa-hand-pointer'
      case 'website':
        return 'fas fa-globe'
      case 'import lead':
        return 'fas fa-upload'
      case 'other':
        return 'fas fa-ellipsis-h'
      default:
        return 'fas fa-chart-bar'
    }
  }

  const getSourceColor = (source: string) => {
    switch (source.toLowerCase()) {
      case 'meta':
        return 'bg-gradient-facebook text-white'
      case 'google':
        return 'bg-gradient-to-r from-blue-500 to-red-500 text-white'
      case 'manual':
        return 'bg-gradient-to-r from-green-400 to-blue-500 text-white'
      case 'website':
        return 'bg-gradient-to-r from-purple-500 to-pink-500 text-white'
      case 'import lead':
        return 'bg-gradient-to-r from-orange-500 to-red-500 text-white'
      case 'other':
        return 'bg-gradient-to-r from-gray-500 to-gray-600 text-white'
      default:
        return 'bg-gradient-primary text-white'
    }
  }

  const handleCardClick = (source: string) => {
    if (onCardClick) {
      onCardClick(source)
    }
  }

  if (loading) {
    return (
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 ${className}`}>
        {[...Array(5)].map((_, index) => (
          <div key={index} className="bg-theme-secondary rounded-lg p-6 animate-pulse">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-neutral-200 rounded-lg"></div>
              <div className="w-16 h-6 bg-neutral-200 rounded"></div>
            </div>
            <div className="space-y-2">
              <div className="w-20 h-4 bg-neutral-200 rounded"></div>
              <div className="w-12 h-3 bg-neutral-200 rounded"></div>
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div className={`bg-error-light border border-error rounded-lg p-6 ${className}`}>
        <div className="flex items-center">
          <i className="fas fa-exclamation-triangle text-error text-xl mr-3"></i>
          <div>
            <h3 className="text-error font-semibold">Error Loading Lead Source Statistics</h3>
            <p className="text-error text-sm">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  if (stats.length === 0) {
    return (
      <div className={`bg-neutral-100 border border-neutral-200 rounded-lg p-6 ${className}`}>
        <div className="flex items-center">
          <i className="fas fa-chart-bar text-neutral-400 text-xl mr-3"></i>
          <div>
            <h3 className="text-neutral-600 font-semibold">No Lead Sources Found</h3>
            <p className="text-neutral-500 text-sm">No lead source data available</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`space-y-6 ${className}`}>
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-neutral-800">Lead Source Statistics</h2>
        <button
          onClick={() => onCardClick && onCardClick('all')}
          className="text-sm text-neutral-500 hover:text-primary transition-colors duration-200 flex items-center"
        >
          Total Leads: <span className="font-semibold text-primary ml-1">{stats.reduce((sum, stat) => sum + stat.count, 0)}</span>
          <i className="fas fa-mouse-pointer ml-2 text-xs"></i>
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {stats.map((stat) => (
          <div
            key={stat.source}
            onClick={() => handleCardClick(stat.source)}
            className={`bg-theme-secondary rounded-lg p-6 border transition-all duration-200 cursor-pointer ${
              activeFilter === stat.source 
                ? 'border-primary shadow-lg ring-2 ring-primary-200' 
                : 'border-neutral-200 hover:shadow-lg hover:border-primary-200'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${getSourceColor(stat.source)}`}>
                <i className={`${getSourceIcon(stat.source)} text-lg`}></i>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-neutral-800">{stat.count}</div>
                <div className="text-sm text-neutral-500">leads</div>
              </div>
            </div>
            
            <div className="space-y-2">
              <h3 className="font-semibold text-neutral-800 text-lg">{stat.source}</h3>
              
              {/* Show individual website sources for Website card */}
              {stat.source === 'Website' && stat.subSources && stat.subSources.length > 0 && (
                <div className="space-y-1">
                  {stat.subSources.slice(0, 3).map((subSource, index) => (
                    <div key={index} className="flex items-center justify-between text-sm">
                      <span className="text-neutral-600 truncate">{subSource.name}</span>
                      <span className="text-neutral-800 font-medium ml-2">{subSource.count}</span>
                    </div>
                  ))}
                  {stat.subSources.length > 3 && (
                    <div className="text-xs text-neutral-500">
                      +{stat.subSources.length - 3} more
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
