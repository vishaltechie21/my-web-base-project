import { useEffect, useState } from 'react'
import { DealSourceStatsService, type DealSourceStats } from '@crm/deals/api/dealSourceStatsService'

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
  userRole: _userRole,
  onCardClick,
  activeFilter
}: DealSourceStatsProps) {
  const [stats, setStats] = useState<DealSourceStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [startIndex, setStartIndex] = useState(0)
  const [isScrolling, setIsScrolling] = useState(false)

  const cardsToShow = 5

  const nextSlide = () => {
    if (startIndex + cardsToShow < stats.length) {
      setStartIndex(prev => prev + 1)
    }
  }

  const prevSlide = () => {
    if (startIndex > 0) {
      setStartIndex(prev => prev - 1)
    }
  }

  const handleWheel = (e: React.WheelEvent) => {
    // Detect horizontal or vertical scroll
    if (Math.abs(e.deltaX) > 10 || Math.abs(e.deltaY) > 10) {
      if (isScrolling) return

      if (e.deltaX > 0 || e.deltaY > 0) {
        if (startIndex + cardsToShow < stats.length) {
          setIsScrolling(true)
          nextSlide()
          setTimeout(() => setIsScrolling(false), 400) // Cooldown slightly less than transition
        }
      } else {
        if (startIndex > 0) {
          setIsScrolling(true)
          prevSlide()
          setTimeout(() => setIsScrolling(false), 400)
        }
      }
    }
  }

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
        DealSourceStatsService.debugDealCategorization(response.stats)

        const filteredCategorizedStats = categorizedStats.filter(s => s.source.toLowerCase() !== 'tata tele')
        setStats(filteredCategorizedStats)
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
      case 'tata tele':
        return 'tata-ivr-logo'
      case 'housing':
        return 'housing-logo' // Special marker for housing logo
      case 'callerdesk':
        return 'callerdesk-logo'
      case 'ivrwale':
        return 'ivrwale-logo'
      case 'manual entry':
        return 'fas fa-keyboard' // Icon for manual entry
      case 'excel import':
        return 'fas fa-file-excel' // Icon for excel import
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
      case 'tata tele':
        return 'bg-transparent'
      case 'housing':
        return 'bg-transparent'
      case 'callerdesk':
        return 'bg-transparent'
      case 'ivrwale':
        return 'bg-transparent'
      case 'manual entry':
        return 'bg-gradient-warning text-white' // Color for manual entry
      case 'excel import':
        return 'bg-gradient-success text-white' // Color for excel import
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
      <div className={`relative flex items-center gap-4 ${className}`}>
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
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
    <div className={`space-y-2.5 ${className}`}>
      <div>
        <h2 className="text-sm sm:text-base font-bold text-neutral-800">Deal Source Statistics</h2>
      </div>

      <div className="relative px-8 sm:px-10 group" onWheel={handleWheel}>
        
        <button
          onClick={prevSlide}
          className={`absolute left-0 top-1/2 -translate-y-1/2 z-20 w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full bg-white shadow-md border border-neutral-200 text-neutral-600 hover:text-primary hover:border-primary transition-all duration-200 ${startIndex === 0 ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          aria-label="Previous sources"
        >
          <i className="fas fa-chevron-left text-xs"></i>
        </button>

        <div className="overflow-hidden py-1">
          <div
            className="flex gap-3 transition-transform duration-500 ease-in-out"
            style={{ transform: `translateX(-${startIndex * (100 / cardsToShow)}%)` }}
          >
            {stats.map((stat) => (
              <div
                key={stat.source}
                onClick={() => handleCardClick(stat.source)}
                className={`flex-none w-full md:w-[calc(50%-8px)] lg:w-[calc(33.333%-8px)] xl:w-[calc(20%-10px)] bg-theme-secondary rounded-xl p-3 sm:p-3.5 border transition-all duration-200 cursor-pointer ${activeFilter === stat.source
                  ? 'border-primary shadow-sm ring-2 ring-primary-200'
                  : 'border-neutral-200 hover:shadow-md hover:border-primary-200'
                  }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0">
                    {getSourceIcon(stat.source) === 'website-logo' ? (
                      <img
                        src="/website.png"
                        alt="Website"
                        className="w-full h-full object-contain rounded-md"
                      />
                    ) : getSourceIcon(stat.source) === 'housing-logo' ? (
                      <img
                        src="/housing-logo.png"
                        alt="Housing.com"
                        className="w-full h-full object-contain rounded-md"
                      />
                    ) : getSourceIcon(stat.source) === 'google-ads-logo' ? (
                      <img
                        src="/google-ads-logo.png"
                        alt="Google Ads"
                        className="w-full h-full object-contain rounded-md p-0.5"
                      />
                    ) : getSourceIcon(stat.source) === 'meta-ads-logo' ? (
                      <img
                        src="/meta-ads-logo.png"
                        alt="Meta Ads"
                        className="w-full h-full object-contain rounded-md p-0.5"
                      />
                    ) : getSourceIcon(stat.source) === 'callerdesk-logo' ? (
                      <img
                        src="/callerdesk.png"
                        alt="CallerDesk"
                        className="w-full h-full object-contain rounded-md"
                      />
                    ) : getSourceIcon(stat.source) === 'ivrwale-logo' ? (
                      <div className="flex items-center justify-center bg-primary/10 w-full h-full rounded-md select-none">
                        <i className="fas fa-tachometer-alt text-lg text-primary"></i>
                      </div>
                    ) : getSourceIcon(stat.source) === 'tata-ivr-logo' ? (
                      <img
                        src="/tata-teleservices-vector-logo_logoshape.com_.png"
                        alt="TATA Tele Business Services"
                        className="w-full h-full object-contain rounded-md"
                      />
                    ) : (
                      <i className={`${getSourceIcon(stat.source)} text-base text-neutral-600`}></i>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-base sm:text-lg font-bold text-neutral-800 tracking-tight leading-none">{stat.count}</div>
                    <div className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mt-0.5">Deals</div>
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="font-bold text-neutral-800 text-xs sm:text-sm truncate">{stat.source}</h3>

                  
                  {stat.source === 'Website' && stat.subSources && stat.subSources.length > 0 && (
                    <div className="space-y-0.5 bg-white/40 p-1.5 rounded-lg border border-neutral-100 mt-1">
                      {stat.subSources.slice(0, 2).map((subSource, index) => (
                        <div key={index} className="flex items-center justify-between text-[10px]">
                          <span className="text-neutral-500 truncate">{subSource.name}</span>
                          <span className="text-neutral-700 font-semibold ml-1.5">{subSource.count}</span>
                        </div>
                      ))}
                      {stat.subSources.length > 2 && (
                        <div className="text-[9px] text-neutral-400 font-medium text-right pt-0.5">
                          +{stat.subSources.length - 2} more
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        
        <button
          onClick={nextSlide}
          className={`absolute right-0 top-1/2 -translate-y-1/2 z-20 w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full bg-white shadow-md border border-neutral-200 text-neutral-600 hover:text-primary hover:border-primary transition-all duration-200 ${startIndex + cardsToShow >= stats.length ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          aria-label="Next sources"
        >
          <i className="fas fa-chevron-right text-xs"></i>
        </button>
      </div>
    </div>
  )
}

