import React, { useRef, useState, useEffect } from 'react'
import { useWorkspaceTabs, type WorkspaceTab } from '@app/providers/TabsContext'

interface ContextMenuState {
  visible: boolean
  x: number
  y: number
  tab: WorkspaceTab | null
}

export default function WorkspaceTabBar() {
  const {
    tabs,
    activeTabId,
    switchTab,
    closeTab,
    closeOtherTabs,
    closeRightTabs,
    pinTab
  } = useWorkspaceTabs()

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [showLeftArrow, setShowLeftArrow] = useState(false)
  const [showRightArrow, setShowRightArrow] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    tab: null
  })

  // Check scroll overflows
  const updateScrollButtons = () => {
    const el = scrollContainerRef.current
    if (!el) return
    setShowLeftArrow(el.scrollLeft > 5)
    setShowRightArrow(el.scrollLeft + el.clientWidth < el.scrollWidth - 5)
  }

  useEffect(() => {
    updateScrollButtons()
    window.addEventListener('resize', updateScrollButtons)
    return () => window.removeEventListener('resize', updateScrollButtons)
  }, [tabs])

  // Scroll active tab into view when activeTabId changes
  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const activeEl = el.querySelector(`[data-tab-id="${activeTabId}"]`) as HTMLElement | null
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
    }
    updateScrollButtons()
  }, [activeTabId])

  // Close context menu and dropdown on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (contextMenu.visible) {
        setContextMenu({ visible: false, x: 0, y: 0, tab: null })
      }
      if (dropdownOpen && dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [contextMenu.visible, dropdownOpen])

  const handleScroll = (direction: 'left' | 'right') => {
    const el = scrollContainerRef.current
    if (!el) return
    const offset = direction === 'left' ? -180 : 180
    el.scrollBy({ left: offset, behavior: 'smooth' })
    setTimeout(updateScrollButtons, 250)
  }

  const handleContextMenu = (e: React.MouseEvent, tab: WorkspaceTab) => {
    e.preventDefault()
    setContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY,
      tab
    })
  }

  return (
    <div className="hidden lg:flex items-end h-9 bg-slate-100/90 border-b border-slate-300/80 px-2.5 select-none shrink-0 relative z-[41]">
      {/* Scroll Left Button */}
      {showLeftArrow && (
        <button
          type="button"
          onClick={() => handleScroll('left')}
          className="h-7 w-6 mb-0.5 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 transition-colors mr-1 cursor-pointer shrink-0"
          title="Scroll left"
        >
          <i className="fas fa-chevron-left text-[10px]" />
        </button>
      )}

      {/* Tabs Container */}
      <div
        ref={scrollContainerRef}
        onScroll={updateScrollButtons}
        className="flex-1 flex items-end gap-1.5 overflow-x-auto scrollbar-none pt-1"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId

          if (tab.isPinned) {
            return (
              <div
                key={tab.id}
                data-tab-id={tab.id}
                onClick={() => switchTab(tab.id)}
                onContextMenu={(e) => handleContextMenu(e, tab)}
                title={tab.title}
                className={`flex items-center gap-1.5 px-2.5 h-[30px] rounded-t-md text-xs cursor-pointer transition-colors shrink-0 border-x border-t ${
                  isActive
                    ? '-mb-px bg-white text-primary-700 border-primary/35 border-t-2 border-t-primary border-b border-b-white font-semibold shadow-2xs z-10'
                    : 'bg-slate-200/60 text-slate-600 border-slate-300/75 hover:bg-white/80 hover:text-slate-900 hover:border-slate-300 font-medium'
                }`}
              >
                <i className={`${tab.icon || 'fas fa-home'} text-[11px] ${isActive ? 'text-primary' : 'text-slate-500'}`} />
                <span className="text-[11px] leading-none">{tab.title}</span>
              </div>
            )
          }

          return (
            <div
              key={tab.id}
              data-tab-id={tab.id}
              onClick={() => switchTab(tab.id)}
              onContextMenu={(e) => handleContextMenu(e, tab)}
              className={`group flex items-center gap-1.5 pl-2.5 pr-1.5 h-[30px] rounded-t-md text-xs cursor-pointer transition-colors shrink-0 border-x border-t max-w-[190px] ${
                isActive
                  ? '-mb-px bg-white text-slate-900 border-primary/35 border-t-2 border-t-primary border-b border-b-white font-semibold shadow-2xs z-10'
                  : 'bg-slate-200/60 text-slate-600 border-slate-300/75 hover:bg-white/80 hover:text-slate-900 hover:border-slate-300 font-medium'
              }`}
            >
              {tab.icon && (
                <i
                  className={`${tab.icon} text-[11px] shrink-0 ${
                    isActive ? 'text-primary' : 'text-slate-500 group-hover:text-slate-700'
                  }`}
                />
              )}
              <span className="truncate text-[11px] leading-none">{tab.title}</span>

              {tab.badge !== undefined && (
                <span className="px-1 py-0.2 text-[9px] font-bold rounded-full bg-primary/10 text-primary shrink-0 leading-tight">
                  {tab.badge}
                </span>
              )}

              {tab.closable !== false && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    closeTab(tab.id)
                  }}
                  title="Close tab"
                  className={`h-4 w-4 ml-0.5 flex items-center justify-center rounded hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors shrink-0 cursor-pointer ${
                    isActive ? 'opacity-80 hover:opacity-100' : 'opacity-60 group-hover:opacity-100'
                  }`}
                >
                  <i className="fas fa-times text-[9px]" />
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* Scroll Right Button */}
      {showRightArrow && (
        <button
          type="button"
          onClick={() => handleScroll('right')}
          className="h-7 w-6 mb-0.5 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 transition-colors ml-1 cursor-pointer shrink-0"
          title="Scroll right"
        >
          <i className="fas fa-chevron-right text-[10px]" />
        </button>
      )}

      {/* All Tabs Dropdown Trigger */}
      <div className="relative ml-1 mb-0.5 shrink-0" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setDropdownOpen(!dropdownOpen)}
          title="All open tabs"
          className="h-7 w-7 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 transition-colors cursor-pointer"
        >
          <i className="fas fa-chevron-down text-[10px]" />
        </button>

        {dropdownOpen && (
          <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg shadow-xl border border-neutral-200 py-1 z-50 text-xs animate-fade-in">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 border-b border-neutral-100">
              Open Tabs ({tabs.length})
            </div>
            <div className="max-h-60 overflow-y-auto py-1">
              {tabs.map((tab) => (
                <div
                  key={tab.id}
                  onClick={() => {
                    switchTab(tab.id)
                    setDropdownOpen(false)
                  }}
                  className={`flex items-center justify-between px-3 py-1.5 hover:bg-neutral-50 cursor-pointer ${
                    tab.id === activeTabId ? 'bg-primary/5 text-primary font-bold' : 'text-neutral-700'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <i className={`${tab.icon || 'fas fa-circle'} text-[10px] text-neutral-400`} />
                    <span className="truncate">{tab.title}</span>
                  </div>
                  {tab.closable !== false && !tab.isPinned && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        closeTab(tab.id)
                      }}
                      className="text-neutral-400 hover:text-red-500 px-1 py-0.5 rounded"
                    >
                      <i className="fas fa-times text-[10px]" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu.visible && contextMenu.tab && (
        <div
          className="fixed bg-white rounded-lg shadow-2xl border border-neutral-200 py-1 z-[100] w-48 text-xs text-neutral-700"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.tab.closable !== false && !contextMenu.tab.isPinned && (
            <button
              type="button"
              onClick={() => {
                closeTab(contextMenu.tab!.id)
                setContextMenu({ visible: false, x: 0, y: 0, tab: null })
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-neutral-50 flex items-center gap-2 cursor-pointer text-red-600 hover:text-red-700"
            >
              <i className="fas fa-times text-xs w-4" />
              <span>Close Tab</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              closeOtherTabs(contextMenu.tab!.id)
              setContextMenu({ visible: false, x: 0, y: 0, tab: null })
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-neutral-50 flex items-center gap-2 cursor-pointer"
          >
            <i className="fas fa-times-circle text-xs w-4 text-neutral-400" />
            <span>Close Other Tabs</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeRightTabs(contextMenu.tab!.id)
              setContextMenu({ visible: false, x: 0, y: 0, tab: null })
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-neutral-50 flex items-center gap-2 cursor-pointer"
          >
            <i className="fas fa-arrow-right text-xs w-4 text-neutral-400" />
            <span>Close Tabs to the Right</span>
          </button>

          <div className="border-t border-neutral-100 my-1" />

          <button
            type="button"
            onClick={() => {
              pinTab(contextMenu.tab!.id)
              setContextMenu({ visible: false, x: 0, y: 0, tab: null })
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-neutral-50 flex items-center gap-2 cursor-pointer"
          >
            <i className="fas fa-thumbtack text-xs w-4 text-neutral-400" />
            <span>{contextMenu.tab.isPinned ? 'Unpin Tab' : 'Pin Tab'}</span>
          </button>
        </div>
      )}
    </div>
  )
}
