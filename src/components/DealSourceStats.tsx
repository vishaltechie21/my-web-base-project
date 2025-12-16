import { useEffect, useState } from 'react'
import { DealSourceStatsService, type DealSourceStats } from '../services/dealSourceStatsService'

interface DealSourceStatsProps {
  organizationId?: string
  agentId?: string
  className?: string
  userRole?: string
  onCardClick?: (source: string) => void
  activeFilter?: string
}

/**
 * Component to display mixed deal source statistics as stat cards
 * Website data comes from ad_platform, others from lead_source
 * Only shows deals (is_deal = true)
 */
export default function DealSourceStats({
  organizationId,
  agentId,
  className = '',
  userRole,
  onCardClick,
  activeFilter
}: DealSourceStatsProps) {
  const [stats, setStats] = useState<DealSourceStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchStats = async () => {
      try {
        setLoading(true)
        setError(null)

        const response = await DealSourceStatsService.getDealSourceStats({
          organizationId,
          agentId
        })
        const categorizedStats = DealSourceStatsService.categorizeDealSources(response.stats)

        // Debug: Show categorization details in console
        DealSourceStatsService.debugDealCategorization(organizationId)
        console.log('📊 Raw stats before categorization:', response.stats)
        console.log('📊 Categorized stats:', categorizedStats)

        setStats(categorizedStats)
      } catch (err) {
        setError('Failed to fetch deal source statistics')
        console.error('Error fetching deal source stats:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchStats()
  }, [organizationId, agentId])

  const getSourceIcon = (source: string) => {
    switch (source.toLowerCase()) {
      case 'meta':
        return 'meta-ads-logo' // Special marker for Meta Ads logo
      case 'google':
        return 'google-ads-logo' // Special marker for Google Ads logo
      case 'website':
        return 'website-logo' // Special marker for Website logo
      case 'tata tale':
        return 'tata-ivr-logo' // Special marker for TATA Tele Business Services logo
      case 'housing':
        return 'housing-logo' // Special marker for housing logo
      case 'other':
        return 'fas fa-ellipsis-h'
      default:
        return 'fas fa-chart-bar'
    }
  }

  const getSourceColor = (source: string) => {
    switch (source.toLowerCase()) {
      case 'meta':
        return 'bg-transparent'
      case 'google':
        return 'bg-transparent'
      case 'website':
        return 'bg-transparent' // Transparent background for logo
      case 'tata tale':
        return 'bg-transparent'
      case 'housing':
        return 'bg-transparent'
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

  if (userRole !== 'administrator' && userRole !== 'organization') {
    return null
  }

  if (loading) {
    return (
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 ${className}`}>
        {[...Array(6)].map((_, index) => (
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
            <h3 className="text-error font-semibold">Error Loading Deal Source Statistics</h3>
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
            <h3 className="text-neutral-600 font-semibold">No Deal Sources Found</h3>
            <p className="text-neutral-500 text-sm">No deal source data available</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`space-y-6 ${className}`}>
      <div>
        <h2 className="text-2xl font-bold text-neutral-800">Deal Source Statistics</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {stats.map((stat) => (
          <div
            key={stat.source}
            onClick={() => handleCardClick(stat.source)}
            className={`bg-theme-secondary rounded-lg p-6 border transition-all duration-200 cursor-pointer ${activeFilter === stat.source
                ? 'border-primary shadow-lg ring-2 ring-primary-200'
                : 'border-neutral-200 hover:shadow-lg hover:border-primary-200'
              }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className={`${getSourceIcon(stat.source) === 'tata-ivr-logo' ? 'w-16 h-16' : 'w-12 h-12'} rounded-lg flex items-center justify-center ${getSourceColor(stat.source)}`}>
                {getSourceIcon(stat.source) === 'website-logo' ? (
                  <img 
                    src="/website.png" 
                    alt="Website" 
                    className="w-full h-full object-contain rounded-lg"
                  />
                ) : getSourceIcon(stat.source) === 'housing-logo' ? (
                  <img 
                    src="/housing-logo.png" 
                    alt="Housing.com" 
                    className="w-full h-full object-contain rounded-lg"
                  />
                ) : getSourceIcon(stat.source) === 'google-ads-logo' ? (
                  <img 
                    src="/google-ads-logo.png" 
                    alt="Google Ads" 
                    className="w-full h-full object-contain rounded-lg p-1"
                  />
                ) : getSourceIcon(stat.source) === 'meta-ads-logo' ? (
                  <img 
                    src="/meta-ads-logo.png" 
                    alt="Meta Ads" 
                    className="w-full h-full object-contain rounded-lg p-1"
                  />
                ) : getSourceIcon(stat.source) === 'tata-ivr-logo' ? (
                  <img 
                    src="/tata-teleservices-vector-logo_logoshape.com_.png" 
                    alt="TATA Tele Business Services" 
                    className="w-full h-full object-contain rounded-lg"
                  />
                ) : (
                  <i className={`${getSourceIcon(stat.source)} text-lg`}></i>
                )}
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-neutral-800">{stat.count}</div>
                <div className="text-sm text-neutral-500">Deals</div>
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

