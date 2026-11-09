import { useState, useEffect } from 'react'
import type { JobApplication } from '@hrms/recruitment/api/recruitmentService'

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
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1200)

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const getCardsToShow = () => {
    if (windowWidth >= 1280) return 4
    if (windowWidth >= 1024) return 3
    if (windowWidth >= 768) return 2
    return 1
  }

  const cardsToShow = getCardsToShow()

  // Normalize and calculate count for exactly 5 sources, excluding LinkedIn
  const counts: Record<string, number> = {
    'Career Page': 0,
    'Resume Upload': 0,
    'Manual Entry': 0,
    'Naukri.com': 0,
    'Meta': 0,
  }

  applications.forEach(app => {
    const rawSource = (app.source || '').toLowerCase().trim()
    if (rawSource.includes('career') || rawSource.includes('carrer') || rawSource === 'website') {
      counts['Career Page']++
    } else if (rawSource.includes('resume') || rawSource.includes('cv')) {
      counts['Resume Upload']++
    } else if (rawSource.includes('manual')) {
      counts['Manual Entry']++
    } else if (rawSource.includes('naukri') || rawSource.includes('naukari')) {
      counts['Naukri.com']++
    } else if (rawSource.includes('meta') || rawSource.includes('facebook') || rawSource.includes('instagram')) {
      counts['Meta']++
    }
  })

  // Fixed set of 5 cards as requested
  const stats = [
    { source: 'Career Page', count: counts['Career Page'] },
    { source: 'Resume Upload', count: counts['Resume Upload'] },
    { source: 'Manual Entry', count: counts['Manual Entry'] },
    { source: 'Naukri.com', count: counts['Naukri.com'] },
    { source: 'Meta', count: counts['Meta'] },
  ]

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
    
    if (lower.includes('naukri')) {
      return (
        <div className="w-10 h-10 flex items-center justify-center">
          <img
            src="/naukari.png"
            alt="Naukri.com"
            className="w-full h-full object-contain rounded-lg"
          />
        </div>
      )
    }
    if (lower.includes('meta')) {
      return (
        <div className="w-10 h-10 flex items-center justify-center">
          <img
            src="/meta-ads-logo.png"
            alt="Meta"
            className="w-full h-full object-contain rounded-lg"
          />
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
    if (lower.includes('resume')) {
      return (
        <div className="w-10 h-10 bg-[#8b5cf6] rounded-xl flex items-center justify-center shadow-sm">
          <i className="fas fa-file-alt text-white text-xl"></i>
        </div>
      )
    }
    
    // Default fallback (Manual Entry)
    return (
      <div className="w-10 h-10 bg-[#e0892a] rounded-xl flex items-center justify-center shadow-sm">
        <i className="fas fa-keyboard text-white text-xl"></i>
      </div>
    )
  }

  const getProgressBarGradient = (source: string) => {
    const lower = source.toLowerCase()
    if (lower.includes('naukri')) return 'bg-[#127dc7]'
    if (lower.includes('meta')) return 'bg-[#0668E1]'
    if (lower.includes('career page')) return 'bg-primary'
    if (lower.includes('resume')) return 'bg-[#8b5cf6]'
    return 'bg-[#e0892a]' // Matches the orange keyboard in screenshot
  }

  const handleCardClick = (source: string) => {
    if (onCardClick) {
      onCardClick(source)
    }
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
