import React, { useEffect, useRef, useState, useCallback } from 'react'

export interface ScrollableTabItem<T extends string = string> {
  key: T
  label: string
  icon?: string | React.ReactNode
  badge?: React.ReactNode
  disabled?: boolean
}

export interface ScrollableTabsProps<T extends string = string> {
  tabs: ScrollableTabItem<T>[]
  activeTab: T
  onChange: (key: T) => void
  sticky?: boolean
  className?: string
  containerClassName?: string
}

export function ScrollableTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  sticky = true,
  className = '',
  containerClassName = ''
}: ScrollableTabsProps<T>) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const activeTabRef = useRef<HTMLButtonElement | null>(null)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [canScrollLeft, setCanScrollLeft] = useState(false)

  const checkScroll = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const hasOverflow = el.scrollWidth > el.clientWidth + 2
    const isAtStart = el.scrollLeft <= 2
    const isAtEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
    setCanScrollLeft(hasOverflow && !isAtStart)
    setCanScrollRight(hasOverflow && !isAtEnd)
  }, [])

  useEffect(() => {
    checkScroll()
    const el = scrollContainerRef.current
    if (!el) return

    const handleResize = () => checkScroll()
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [checkScroll, tabs])

  useEffect(() => {
    if (activeTabRef.current) {
      activeTabRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center'
      })
    }
  }, [activeTab])

  return (
    <div
      className={`${sticky ? 'sticky top-0 z-20 bg-background/95 backdrop-blur-xs py-1.5' : ''} ${containerClassName}`}
    >
      <div className={`relative ${className}`}>
        {/* Left fade gradient */}
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 w-6 bg-gradient-to-r from-white to-transparent"
          />
        )}

        {/* Scrollable Container */}
        <div
          ref={scrollContainerRef}
          onScroll={checkScroll}
          className="overflow-x-auto snap-x whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <nav
            role="tablist"
            className="inline-flex min-w-full sm:min-w-0 gap-1 rounded-xl border border-neutral-200 bg-white p-1 shadow-2xs"
          >
            {tabs.map((tab) => {
              const isActive = tab.key === activeTab
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  disabled={tab.disabled}
                  ref={isActive ? activeTabRef : undefined}
                  onClick={() => onChange(tab.key)}
                  className={`snap-start px-3 h-10 text-[13px] font-medium flex items-center justify-center gap-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-primary text-white shadow-2xs'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50 disabled:cursor-not-allowed'
                  }`}
                >
                  {tab.icon && (
                    typeof tab.icon === 'string' ? (
                      <i className={`fas ${tab.icon} text-xs`} aria-hidden="true" />
                    ) : (
                      tab.icon
                    )
                  )}
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span className="ml-1">{tab.badge}</span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        {/* Right-edge fade gradient */}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 bottom-0 z-10 w-8 bg-gradient-to-l from-white to-transparent"
          />
        )}
      </div>
    </div>
  )
}
export default ScrollableTabs
