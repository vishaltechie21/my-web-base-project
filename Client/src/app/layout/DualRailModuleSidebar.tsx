import React, { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import Avatar from '@shared/components/Avatar'

export interface SidebarMenuItem {
  to: string
  label: string
  shortcut?: string
  badge?: string
  icon?: string
  end?: boolean
}

export interface SidebarSection {
  id: string
  title: string
  shortLabel?: string
  icon: string
  items: SidebarMenuItem[]
}

export interface DualRailModuleSidebarProps {
  sections: SidebarSection[]
  tagline: string
  homePath: string
  storageKey: string
  isMobile?: boolean
  onNavigate?: () => void
  defaultCategoryId?: string
  secondaryWidth?: number
}

function findMatchingSectionId(sections: SidebarSection[], pathname: string): string | null {
  let bestId: string | null = null
  let bestLen = -1
  for (const sec of sections) {
    for (const item of sec.items) {
      const match = item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`)
      if (match && item.to.length > bestLen) {
        bestId = sec.id
        bestLen = item.to.length
      }
    }
  }
  return bestId
}

export default function DualRailModuleSidebar({
  sections,
  tagline,
  homePath,
  storageKey,
  isMobile = false,
  onNavigate,
  defaultCategoryId,
  secondaryWidth = 256,
}: DualRailModuleSidebarProps) {
  const location = useLocation()
  const { data: profile } = useProfile()

  const [activeCategory, setActiveCategory] = useState<string>(
    () =>
      findMatchingSectionId(sections, location.pathname) ??
      defaultCategoryId ??
      sections[0]?.id ??
      ''
  )
  const [secondaryOpen, setSecondaryOpen] = useState<boolean>(true)
  const [pinned, setPinned] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`${storageKey}:pinned`)
      return saved === null ? true : saved === 'true'
    } catch {
      return true
    }
  })
  const [filterText, setFilterText] = useState('')
  const [mobileOpenSections, setMobileOpenSections] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {}
    const matched = findMatchingSectionId(sections, location.pathname)
    sections.forEach((s, idx) => {
      init[s.id] = s.id === matched || (!matched && idx < 2)
    })
    return init
  })

  useEffect(() => {
    try {
      localStorage.setItem(`${storageKey}:pinned`, String(pinned))
    } catch {
      // ignore storage errors
    }
  }, [pinned, storageKey])

  // Sync active rail icon when route changes externally (e.g. Ctrl+K or links)
  useEffect(() => {
    const matched = findMatchingSectionId(sections, location.pathname)
    if (matched) {
      setActiveCategory(matched)
      if (isMobile) {
        setMobileOpenSections((prev) => ({ ...prev, [matched]: true }))
      }
    }
  }, [location.pathname, sections, isMobile])

  const orgName =
    (profile as { organization_name?: string | null } | null)?.organization_name ||
    profile?.name ||
    'Vishray'
  const avatarImage = (profile as { profile_image?: string | null } | null)?.profile_image ?? null

  const filteredSections = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return sections
    return sections
      .map((sec) => {
        const items = sec.items.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            (i.shortcut && i.shortcut.toLowerCase().includes(q))
        )
        if (items.length > 0 || sec.title.toLowerCase().includes(q)) {
          return { ...sec, items: items.length > 0 ? items : sec.items }
        }
        return null
      })
      .filter((s): s is SidebarSection => s !== null)
  }, [sections, filterText])

  // ── MOBILE ACCORDION DRAWER (matches CRM & HRMS mobile drawer) ──
  if (isMobile) {
    return (
      <div className="flex h-full w-full flex-col bg-white select-none">
        <div className="shrink-0 border-b border-neutral-100 px-3 pb-3 pt-1">
          <div className="relative">
            <i className="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter menu..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50/70 py-1.5 pl-7 pr-7 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-primary focus:bg-white focus:outline-none"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 hover:text-neutral-600"
                aria-label="Clear filter"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-1.5 sidebar-scrollbar">
          {filteredSections.map((section) => {
            const isOpen = filterText.trim() ? true : Boolean(mobileOpenSections[section.id])
            return (
              <div key={section.id} className="rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setMobileOpenSections((prev) => ({ ...prev, [section.id]: !prev[section.id] }))
                  }
                  aria-expanded={isOpen}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                    isOpen
                      ? 'bg-primary/5 text-primary'
                      : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs ${
                        isOpen ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      <i className={section.icon} />
                    </span>
                    <span className="truncate uppercase tracking-wider text-[11px]">
                      {section.title}
                    </span>
                  </span>
                  <i
                    className={`fa-solid fa-chevron-down text-[10px] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-primary' : 'text-neutral-400'
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="ml-5 mt-1 space-y-0.5 border-l border-primary-100/70 pl-3 pb-1">
                    {section.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          `relative flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                            isActive
                              ? 'bg-primary/10 font-semibold text-primary-700'
                              : 'font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className="flex min-w-0 items-center gap-2.5">
                              {item.icon && (
                                <i
                                  className={`${item.icon} w-4 shrink-0 text-center text-xs ${
                                    isActive ? 'text-primary' : 'text-neutral-400'
                                  }`}
                                />
                              )}
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.badge && (
                              <span className="ml-2 shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary-700">
                                {item.badge}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
      </div>
    )
  }

  // ── DESKTOP DUAL-COLUMN SIDEBAR (matches CRM SidebarNav & HRMSSidebarNav) ──
  const activeSection = sections.find((s) => s.id === activeCategory) ?? sections[0]
  const totalWidth = 80 + (secondaryOpen ? secondaryWidth : 0)

  return (
    <div
      className="relative flex h-full select-none overflow-visible transition-[width] duration-200"
      style={{ width: totalWidth }}
    >
      {/* Primary Narrow Icon Rail (80px) */}
      <aside
        className="relative z-50 flex h-full shrink-0 flex-col border-r border-primary-100/40 bg-gradient-to-b from-primary-50/90 to-primary-100/50 overflow-visible"
        style={{ width: 80 }}
      >
        {/* Top Logo / Profile Avatar */}
        <NavLink
          to={homePath}
          className="flex h-11 shrink-0 items-center justify-center border-b border-primary-100/40 transition-opacity hover:opacity-85"
          title={orgName}
        >
          {avatarImage ? (
            <img
              src={avatarImage}
              alt={orgName}
              className="h-8 w-8 rounded-lg border border-white/80 object-cover shadow-sm"
              onError={(e) => {
                ;(e.target as HTMLImageElement).src = '/icons/v-logo.png'
              }}
            />
          ) : profile?.name ? (
            <Avatar name={profile.name} size="sm" className="rounded-lg border border-white/80 shadow-sm" />
          ) : (
            <img
              src="/icons/v-logo.png"
              alt="Vishray Logo"
              className="h-7 w-7 rounded-md object-contain shadow-sm"
            />
          )}
        </NavLink>

        {/* Category Icon Buttons */}
        <nav className="flex flex-1 flex-col items-center space-y-2.5 overflow-visible py-5">
          {sections.map((section) => {
            const isActive = activeCategory === section.id
            return (
              <div key={section.id} className="group relative">
                <button
                  type="button"
                  onClick={() => {
                    if (activeCategory === section.id) {
                      setSecondaryOpen((prev) => !prev)
                    } else {
                      setActiveCategory(section.id)
                      setSecondaryOpen(true)
                    }
                  }}
                  aria-label={section.shortLabel || section.title}
                  className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border transition-all duration-200 shadow-sm ${
                    isActive
                      ? 'scale-105 border-primary-500 bg-primary font-bold text-white shadow-md shadow-primary-200/50'
                      : 'border-transparent bg-white/70 text-neutral-500 hover:border-neutral-100 hover:bg-neutral-50 hover:text-primary'
                  }`}
                >
                  <i className={`${section.icon} text-base`} aria-hidden />
                </button>
                {/* Hover tooltip */}
                <div className="pointer-events-none absolute left-full top-1/2 z-[9999] ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
                  {section.shortLabel || section.title}
                  <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
                </div>
              </div>
            )
          })}
        </nav>

        {/* Bottom Pin & Collapse Actions */}
        <div className="flex shrink-0 flex-col items-center space-y-2.5 border-t border-neutral-100 p-3">
          <div className="group relative">
            <button
              type="button"
              onClick={() => setPinned((prev) => !prev)}
              className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                pinned
                  ? 'border-primary/20 bg-primary/10 text-primary-700'
                  : 'border-transparent bg-white/50 text-neutral-400 hover:bg-neutral-50 hover:text-neutral-600'
              }`}
              aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
            >
              <i className={`fa-solid ${pinned ? 'fa-thumbtack-slash' : 'fa-thumbtack'} text-xs`} />
            </button>
            <div className="pointer-events-none absolute left-full top-1/2 z-[9999] ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
              {pinned ? 'Unpin sidebar' : 'Pin sidebar'}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
            </div>
          </div>

          <div className="group relative">
            <button
              type="button"
              onClick={() => setSecondaryOpen((prev) => !prev)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-transparent bg-white/50 text-neutral-400 transition-colors hover:bg-neutral-50 hover:text-neutral-600"
              aria-label={secondaryOpen ? 'Collapse menu' : 'Expand menu'}
            >
              <i className={`fa-solid ${secondaryOpen ? 'fa-chevron-left' : 'fa-chevron-right'} text-xs`} />
            </button>
            <div className="pointer-events-none absolute left-full top-1/2 z-[9999] ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
              {secondaryOpen ? 'Collapse menu' : 'Expand menu'}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
            </div>
          </div>
        </div>
      </aside>

      {/* Secondary Detail Panel */}
      <aside
        className={`relative flex h-full flex-col border-r border-primary-100/30 bg-gradient-to-b from-white via-primary-50/10 to-primary-50/30 transition-all duration-200 overflow-hidden ${
          secondaryOpen ? 'z-40 opacity-100' : 'pointer-events-none -z-10 opacity-0'
        }`}
        style={{ width: secondaryOpen ? secondaryWidth : 0 }}
        onMouseLeave={() => {
          if (!pinned && secondaryOpen) setSecondaryOpen(false)
        }}
      >
        {/* Brand header (h-11 matching topbar & CRM/HRMS) */}
        <div className="flex h-11 shrink-0 flex-col justify-center border-b border-primary-100/40 bg-gradient-to-br from-primary-50/30 to-white/50 px-4">
          <span className="truncate text-sm font-bold leading-none tracking-tight text-neutral-900" title={orgName}>
            {orgName}
          </span>
          <span className="mt-0.5 text-[9px] font-bold uppercase tracking-widest text-primary">
            {tagline}
          </span>
        </div>

        {/* Active category items */}
        <div className="flex-1 overflow-y-auto p-3.5 sidebar-scrollbar">
          {activeSection && (
            <>
              <div className="mb-2.5 px-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                {activeSection.title}
              </div>
              <div className="space-y-1">
                {activeSection.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    title={item.label}
                    className={({ isActive }) =>
                      `relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] transition-colors duration-150 ${
                        isActive
                          ? 'bg-primary/10 font-semibold text-primary-700'
                          : 'font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            aria-hidden
                            className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary"
                          />
                        )}
                        {item.icon && (
                          <i
                            aria-hidden
                            className={`${item.icon} w-4 shrink-0 text-center text-[13px] ${
                              isActive ? 'text-primary' : 'text-neutral-400'
                            }`}
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.badge && (
                          <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary-700">
                            {item.badge}
                          </span>
                        )}
                        {!item.badge && item.shortcut && (
                          <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[9px] text-neutral-500">
                            {item.shortcut}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
