import { useState } from 'react'
import type { JobApplication } from '../services/recruitmentService'

interface ApplicationSourceStatsProps {
  applications: JobApplication[]
  className?: string
  onCardClick?: (source: string) => void
  activeFilter?: string
}

export default function ApplicationSourceStats({
  applications,
  className = '',
  onCardClick,
  activeFilter
}: ApplicationSourceStatsProps) {
  const [startIndex, setStartIndex] = useState(0)
  const [isScrolling, setIsScrolling] = useState(false)

  const cardsToShow = 4

  // Compute stats from applications prop
  const sourceCountMap = applications.reduce((acc, app) => {
    let source = app.source || 'Other'
    
    // User requested: "career page do cards me hai ek ko naukari me convert kar do"
    // If the source is exactly lowercase "career page", we convert it to "Naukri.com"
    if (source === 'career page') {
      source = 'Naukri.com'
    } else if (source.toLowerCase() === 'career page' && source !== 'Career Page') {
      // If it's some other casing but not the main "Career Page", also convert
      source = 'Naukri.com'
    } else if (source === 'website') {
      // just in case, to make it look like a platform if needed, though they only asked for career page
    }

    acc[source] = (acc[source] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  const stats = Object.keys(sourceCountMap)
    .filter(source => source.toLowerCase() !== 'linkedin')
    .map(source => ({
      source,
      count: sourceCountMap[source]
    }))
    .sort((a, b) => b.count - a.count)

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
    if (Math.abs(e.deltaX) > 10 || Math.abs(e.deltaY) > 10) {
      if (isScrolling) return

      if (e.deltaX > 0 || e.deltaY > 0) {
        if (startIndex + cardsToShow < stats.length) {
          setIsScrolling(true)
          nextSlide()
          setTimeout(() => setIsScrolling(false), 400)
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

  const renderIcon = (source: string) => {
    const lower = source.toLowerCase()
    
    // Attempt to mimic the exact UI of the screenshot which has large clean icons
    if (lower.includes('linkedin')) {
      return (
        <div className="w-10 h-10 flex items-center justify-center">
          <i className="fab fa-linkedin text-4xl text-[#0a66c2]"></i>
        </div>
      )
    }
    if (lower.includes('naukri')) {
      return (
        <div className="w-10 h-10 flex items-center justify-center">
          <i className="fas fa-briefcase text-3xl text-[#127dc7]"></i>
        </div>
      )
    }
    if (lower.includes('workindia')) {
      return (
        <div className="w-10 h-10 bg-[#136dc6] rounded-xl flex items-center justify-center shadow-sm">
          <i className="fas fa-building text-white text-xl"></i>
        </div>
      )
    }
    if (lower.includes('indeed')) {
      return (
        <div className="w-10 h-10 flex items-center justify-center">
          <i className="fas fa-search text-3xl text-[#003A9B]"></i>
        </div>
      )
    }
    if (lower.includes('career page')) {
      return (
        <div className="w-10 h-10 flex items-center justify-center">
          <i className="fas fa-globe text-3xl text-primary"></i>
        </div>
      )
    }
    if (lower.includes('referral')) {
      return (
        <div className="w-10 h-10 flex items-center justify-center">
          <i className="fas fa-users text-3xl text-[#34A853]"></i>
        </div>
      )
    }
    if (lower.includes('resume')) {
      return (
        <div className="w-10 h-10 bg-[#8b5cf6] rounded-xl flex items-center justify-center shadow-sm">
          <i className="fas fa-file-alt text-white text-xl"></i>
        </div>
      )
    }
    
    // Default fallback resembling manual entry or others
    return (
      <div className="w-10 h-10 bg-[#e0892a] rounded-xl flex items-center justify-center shadow-sm">
        <i className="fas fa-keyboard text-white text-xl"></i>
      </div>
    )
  }

  const getProgressBarGradient = (source: string) => {
    const lower = source.toLowerCase()
    if (lower.includes('linkedin')) return 'bg-[#0a66c2]'
    if (lower.includes('naukri')) return 'bg-[#127dc7]'
    if (lower.includes('workindia')) return 'bg-[#136dc6]'
    if (lower.includes('indeed')) return 'bg-[#003A9B]'
    if (lower.includes('career page')) return 'bg-primary'
    if (lower.includes('referral')) return 'bg-[#34A853]'
    if (lower.includes('resume')) return 'bg-[#8b5cf6]'
    return 'bg-[#e0892a]' // Matches the orange keyboard in screenshot
  }

  const handleCardClick = (source: string) => {
    if (onCardClick) {
      onCardClick(source)
    }
  }

  if (stats.length === 0) {
    return null
  }

  return (
    <div className={`space-y-6 ${className}`}>
      <div>
        <h2 className="text-xl font-bold text-neutral-800">Application Source Statistics</h2>
      </div>

      <div className="relative px-12 group" onWheel={handleWheel}>
        
        <button
          onClick={prevSlide}
          className={`absolute left-0 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow-xl border border-neutral-200 text-neutral-600 hover:text-primary hover:border-primary transition-all duration-300 ${startIndex === 0 ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          aria-label="Previous sources"
        >
          <i className="fas fa-chevron-left text-lg"></i>
        </button>

        <div className="overflow-hidden py-4">
          <div
            className="flex gap-4 transition-transform duration-500 ease-in-out"
            style={{ transform: `translateX(-${startIndex * (100 / cardsToShow)}%)` }}
          >
            {stats.map((stat) => {
              const totalApplications = applications.length
              const percentage = totalApplications > 0 ? (stat.count / totalApplications) * 100 : 0
              const progressBarClass = getProgressBarGradient(stat.source)

              return (
                <div
                  key={stat.source}
                  onClick={() => handleCardClick(stat.source)}
                  className={`group flex-none w-full md:w-[calc(50%-8px)] lg:w-[calc(33.333%-10.66px)] xl:w-[calc(25%-12px)] rounded-xl p-5 transition-all duration-300 cursor-pointer bg-white border border-neutral-100 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] ${activeFilter === stat.source
                    ? 'ring-2 ring-primary border-primary'
                    : 'hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.1)] hover:-translate-y-1'
                    }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    {renderIcon(stat.source)}
                    <div className="text-right">
                      <div className="text-xl font-extrabold text-neutral-900 leading-none">{stat.count}</div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mt-1">APPS</div>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h3 className="font-bold text-neutral-900 text-sm truncate" title={stat.source}>{stat.source}</h3>
                  </div>

                  <div className="mt-4">
                    <div className="flex justify-between items-center text-[10px] font-semibold mb-1.5">
                      <span className="text-neutral-400">Distribution Share</span>
                      <span className="text-neutral-900">{percentage.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-1 bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${progressBarClass}`}
                        style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        
        <button
          onClick={nextSlide}
          className={`absolute right-0 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow-xl border border-neutral-200 text-neutral-600 hover:text-primary hover:border-primary transition-all duration-300 ${startIndex + cardsToShow >= stats.length ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          aria-label="Next sources"
        >
          <i className="fas fa-chevron-right text-lg"></i>
        </button>
      </div>
    </div>
  )
}

