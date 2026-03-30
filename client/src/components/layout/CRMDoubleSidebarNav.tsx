import { NavLink, useLocation } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from '../../hooks/useFeatures'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { API_BASE_URL } from '../../api'
import { usePermissions } from './permissions-context'
import type { OrganizationPermission } from '../../types/user'
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  Phone,
  ListTodo,
  Plug,
  GitBranch,
  Building2,
  Warehouse,
  ShieldCheck,
  Megaphone,
  Search,
  ChevronLeft,
  Briefcase,
  PlusCircle,
  FileDown,
  ChevronRight,
  Undo,
  Unlock,
  Headset,
  MessageSquare,
  Network,
  ChartLine,
  Layers,
  Key,
  Gamepad,
  Trophy
} from 'lucide-react'

// ── Dimension constants (pattern from double-sidebar architecture) ──────────
const PRIMARY_SIDEBAR_WIDTH = 64    // px — icon rail width
const SECONDARY_MIN_WIDTH   = 200   // px — minimum secondary panel width
const SECONDARY_MAX_WIDTH   = 420   // px — maximum secondary panel width
const SECONDARY_DEFAULT_WIDTH = 256 // px — default secondary panel width
const LS_SECONDARY_WIDTH_KEY = 'crm_secondary_sidebar_width'
const LS_HOVER_ONLY_MODE_KEY = 'crm_sidebar_hover_only_mode'

type SectionId =
  | 'leads'
  | 'deals'
  | 'calls'
  | 'tasks'
  | 'integrations'
  | 'rules'
  | 'team'
  | 'inventory'
  | 'organizations'
  | 'independent'

interface ModuleItem {
  id: string
  label: string
  to: string
  icon: React.ReactNode
  onClick?: () => void
  /**
   * Optional permission gate for this item.
   * If omitted, visibility is controlled by existing feature + role rules only.
   */
  anyPermissions?: readonly OrganizationPermission[]
}

interface ModuleGroup {
  id: string
  label?: string
  items: ModuleItem[]
}

interface SectionConfig {
  id: SectionId
  label: string
  icon: React.ReactNode
  visible: boolean
  groups: ModuleGroup[]
  matchers: string[]
}

export default function CRMDoubleSidebarNav({
  onNavigate,
  disabled = false,
  onLogoClick,
  sidebarBrand = 'Maxpine CRM',
  mobileMode: _mobileMode = false,
}: {
  onNavigate?: () => void
  disabled?: boolean
  onLogoClick?: () => void
  sidebarBrand?: string
  /** When true, rendered inside the mobile drawer (reserved for layout tweaks). */
  mobileMode?: boolean
}) {
  const location = useLocation()
  const { data: profile } = useProfile()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()
  const { hasFeature } = useFeatures()
  const [activeSection, setActiveSection] = useState<SectionId | null>(null)
  const [isPanelOpen, setIsPanelOpen] = useState(true)
  const [hoverOnlyMode, setHoverOnlyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_HOVER_ONLY_MODE_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [searchTerm, setSearchTerm] = useState('')

  // Resizable secondary sidebar — width persisted in localStorage
  const [secondaryWidth, setSecondaryWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(LS_SECONDARY_WIDTH_KEY)
      if (saved) {
        const parsed = parseInt(saved, 10)
        if (!isNaN(parsed) && parsed >= SECONDARY_MIN_WIDTH && parsed <= SECONDARY_MAX_WIDTH) return parsed
      }
    } catch { /* ignore */ }
    return SECONDARY_DEFAULT_WIDTH
  })

  const hasLeadsFeature = hasFeature('leads')
  const hasDealsFeature = hasFeature('deals')
  const hasCallingFeature = hasFeature('calling')
  const hasTasksFeature = hasFeature('tasks')
  const hasIntegrationsFeature = hasFeature('integrations')
  const hasAssignmentRulesFeature = hasFeature('assignment_rules')
  const hasTeamManagementFeature = hasFeature('team_management')
  const hasInventoryManagementFeature = hasFeature('inventory_management')
  const hasOrganizationsManagementFeature = hasFeature('organizations_management')
  const hasLiveMessagesFeature = hasFeature('live_messages')

  const showTeamSection = profile?.role === 'organization'
  const showManagerOrgSection = profile?.role === 'manager'
  const showOrgSection = profile?.role === 'administrator' && hasOrganizationsManagementFeature

  const isItemVisibleByPermissions = useCallback(
    (item: ModuleItem): boolean => {
      const role = profile?.role
      const isAdministrator = role === 'administrator'
      if (isAdministrator) return true

      if (!item.anyPermissions || item.anyPermissions.length === 0) return true
      if (permissionsLoading) return false

      return item.anyPermissions.some((p) => hasPermission(p))
    },
    [hasPermission, permissionsLoading, profile?.role]
  )

  const handleOpenActivities = () => {
    try {
      sessionStorage.removeItem('activitiesLeadId')
    } catch {
      // ignore session storage issues
    }
  }

  const handleLeadsClick = useCallback(() => {
    if (profile?.organization_id) {
      const syncUrl = `${API_BASE_URL}/api/meta-forms/sync-all-configured/${profile.organization_id}`
      fetch(syncUrl, { method: 'POST' }).catch(() => {
        // do not block navigation on sync errors
      })
    }
  }, [profile?.organization_id])

  // Click on section always keeps panel open for predictable navigation
  const handleSectionClick = (sectionId: SectionId) => {
    if (disabled) return
    setActiveSection(sectionId)
    setIsPanelOpen(true)
  }

  // Drag-to-resize secondary panel (min/max enforced, width saved to localStorage)
  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = secondaryWidth

    const onMouseMove = (ev: MouseEvent) => {
      const newWidth = Math.min(Math.max(startWidth + (ev.clientX - startX), SECONDARY_MIN_WIDTH), SECONDARY_MAX_WIDTH)
      setSecondaryWidth(newWidth)
    }

    const onMouseUp = (ev: MouseEvent) => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      const finalWidth = Math.min(Math.max(startWidth + (ev.clientX - startX), SECONDARY_MIN_WIDTH), SECONDARY_MAX_WIDTH)
      try { localStorage.setItem(LS_SECONDARY_WIDTH_KEY, String(finalWidth)) } catch { /* ignore */ }
    }

    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }

  const sections = useMemo<SectionConfig[]>(() => {
    return [
      {
        id: 'leads',
        label: 'Lead Management',
        icon: <ClipboardList className="w-5 h-5" />,
        visible: hasLeadsFeature,
        matchers: ['/leads'],
        groups: [
          {
            id: 'leads-main',
            items: [
              {
                id: 'view-leads',
                label: 'View Leads',
                to: `${getRoleBasedRoute('/leads', profile?.role)}?status=all`,
                icon: <img src="/leads-management.png" className="w-5 h-5 object-contain" />,
                onClick: handleLeadsClick,
              },
              ...(profile?.role !== 'administrator'
                ? [{ id: 'create-lead', label: 'Create Lead', to: getRoleBasedRoute('/leads/create-leads', profile?.role), icon: <PlusCircle className="w-5 h-5" /> }]
                : []),
              ...(profile?.role === 'organization'
                ? [{ id: 'import-leads', label: 'Import Leads', to: getRoleBasedRoute('/leads/import', profile?.role), icon: <FileDown className="w-5 h-5" /> }]
                : []),
            ],
          },
        ],
      },
      {
        id: 'deals',
        label: 'Deals Management',
        icon: <img src="/deals-management.png" className="w-5 h-5 object-contain" />,
        visible: hasDealsFeature,
        matchers: ['/deals'],
        groups: [
          {
            id: 'deals-main',
            items: [
              { id: 'view-deals', label: 'View Deals', to: getRoleBasedRoute('/deals', profile?.role), icon: <img src="/deals-management.png" className="w-5 h-5 object-contain" /> },
              { id: 'won-deals', label: 'Won Deals', to: getRoleBasedRoute('/deals/won', profile?.role), icon: <Trophy className="w-5 h-5" /> },
              { id: 'lost-deals', label: 'Lost Deals', to: getRoleBasedRoute('/deals/lost', profile?.role), icon: <Undo className="w-5 h-5 rotate-180" /> },
              { id: 'reopen-deals', label: 'Reopen Requests', to: getRoleBasedRoute('/deals/reopen', profile?.role), icon: <Undo className="w-5 h-5" /> },
              ...(profile?.role === 'agent'
                ? [{ id: 'unit-release-agent', label: 'Unit Release Requests', to: getRoleBasedRoute('/deals/unit-release-requests', profile?.role), icon: <Unlock className="w-5 h-5" /> }]
                : []),
            ],
          },
        ],
      },
      {
        id: 'calls',
        label: 'Call Management',
        icon: <Phone className="w-5 h-5" />,
        visible: hasCallingFeature,
        matchers: ['/calls'],
        groups: [
          {
            id: 'calls-main',
            items: [
              { id: 'call-history', label: 'Call History', to: getRoleBasedRoute('/calls', profile?.role), icon: <Phone className="w-5 h-5" /> },
              { id: 'caller-desk', label: 'Caller Desk', to: getRoleBasedRoute('/calls/caller-desk', profile?.role), icon: <Headset className="w-5 h-5" /> },
            ],
          },
        ],
      },
      {
        id: 'tasks',
        label: 'Task Management',
        icon: <ListTodo className="w-5 h-5" />,
        visible: hasTasksFeature,
        matchers: ['/activities'],
        groups: [
          {
            id: 'tasks-main',
            items: [
              { id: 'open-tasks', label: 'Open Tasks', to: getRoleBasedRoute('/activities', profile?.role), icon: <img src="/task-management-asset.png" className="w-5 h-5 object-contain" />, onClick: handleOpenActivities },
              { id: 'closed-tasks', label: 'Closed Tasks', to: getRoleBasedRoute('/activities/closed', profile?.role), icon: <ShieldCheck className="w-5 h-5" />, onClick: handleOpenActivities },
            ],
          },
        ],
      },
      {
        id: 'integrations',
        label: 'Platform Integrations',
        icon: <Plug className="w-5 h-5" />,
        visible: hasIntegrationsFeature && profile?.role === 'organization',
        matchers: ['/integrations', '/google-ads'],
        groups: [
          {
            id: 'whatsapp-group',
            label: 'WhatsApp',
            items: [
              { id: 'wa-templates', label: 'Templates', to: getRoleBasedRoute('/integrations/whatsapp/templates', profile?.role), icon: <MessageSquare className="w-5 h-5" /> },
              { id: 'wa-conversations', label: 'Conversations', to: getRoleBasedRoute('/integrations/whatsapp/conversations', profile?.role), icon: <MessageSquare className="w-5 h-5" /> },
              { id: 'wa-workflow', label: 'Workflow', to: getRoleBasedRoute('/integrations/whatsapp/workflow', profile?.role), icon: <Network className="w-5 h-5" /> },
            ],
          },
          {
            id: 'google-group',
            label: 'Google Ads',
            items: [
              { id: 'ga-dashboard', label: 'Dashboard', to: '/google-ads/dashboard', icon: <img src="/analytics-asset.png" className="w-5 h-5 object-contain" /> },
              { id: 'ga-campaigns', label: 'Campaigns', to: '/google-ads/campaigns', icon: <Megaphone className="w-5 h-5" /> },
              { id: 'ga-adgroups', label: 'Ad Groups', to: '/google-ads/ad-groups', icon: <Layers className="w-5 h-5" /> },
              { id: 'ga-keywords', label: 'Keywords', to: '/google-ads/keywords', icon: <Key className="w-5 h-5" /> },
              { id: 'ga-ads', label: 'Ads', to: '/google-ads/ads', icon: <Gamepad className="w-5 h-5" /> },
              { id: 'ga-conversions', label: 'Conversions', to: '/google-ads/conversions', icon: <Trophy className="w-5 h-5" /> },
            ],
          },
        ],
      },
      {
        id: 'rules',
        label: 'Rules Management',
        icon: <GitBranch className="w-5 h-5" />,
        visible: hasAssignmentRulesFeature && profile?.role === 'organization',
        matchers: ['/lead-management'],
        groups: [
          {
            id: 'rules-main',
            items: [{ id: 'rules-list', label: 'Rules', to: getRoleBasedRoute('/lead-management', profile?.role), icon: <GitBranch className="w-5 h-5" /> }],
          },
        ],
      },
      {
        id: 'team',
        label: 'Team Management',
        icon: <Users className="w-5 h-5" />,
        visible: hasTeamManagementFeature && (showTeamSection || showManagerOrgSection),
        matchers: ['/my-organization', '/manager/my-team'],
        groups: [
          {
            id: 'team-main',
            items: [
              ...(showTeamSection ? [{ id: 'team-members', label: 'Team Members', to: getRoleBasedRoute('/my-organization', profile?.role), icon: <Users className="w-5 h-5" /> }] : []),
              ...(showTeamSection
                ? [
                    {
                      id: 'team-members',
                      label: 'Team Members',
                      to: getRoleBasedRoute('/my-organization', profile?.role),
                      icon: <Users className="w-5 h-5" />,
                      anyPermissions: ['add_agents', 'add_managers'] as const
                    }
                  ]
                : []),
              ...(showManagerOrgSection
                ? [
                    {
                      id: 'my-team',
                      label: 'My Team',
                      to: getRoleBasedRoute('/manager/my-team', profile?.role),
                      icon: <Users className="w-5 h-5" />,
                      anyPermissions: ['add_agents', 'add_managers'] as const
                    }
                  ]
                : []),
            ],
          },
        ],
      },
      {
        id: 'inventory',
        label: ['administrator', 'agent'].includes(profile?.role || '') ? 'Units' : 'Inventory Management',
        icon: <Warehouse className="w-5 h-5" />,
        visible: hasInventoryManagementFeature && ['administrator', 'organization', 'manager', 'agent'].includes(profile?.role || ''),
        matchers: ['/inventory', '/projects', '/deals/unit-release-requests'],
        groups: [
          {
            id: 'inventory-main',
            items: [
              ...(profile?.role === 'administrator'
                ? [{ id: 'inventory-dashboard', label: 'Dashboard', to: getRoleBasedRoute('/inventory/dashboard', profile?.role), icon: <ChartLine className="w-5 h-5" /> }]
                : []),
              ...(profile?.role !== 'administrator' && profile?.role !== 'agent'
                ? [{ id: 'inventory-projects', label: 'Projects', to: getRoleBasedRoute('/projects', profile?.role), icon: <Warehouse className="w-5 h-5" /> }]
                : []),
              { id: 'overdue-units', label: 'Overdue Units', to: getRoleBasedRoute('/inventory/overdue-units', profile?.role), icon: <ShieldCheck className="w-5 h-5" /> },
              ...(profile?.role === 'manager'
                ? [{ id: 'unit-release-manager', label: 'Unit Release Requests', to: getRoleBasedRoute('/deals/unit-release-requests', profile?.role), icon: <Unlock className="w-5 h-5" /> }]
                : []),
            ],
          },
        ],
      },
      {
        id: 'organizations',
        label: 'Organizations',
        icon: <Building2 className="w-5 h-5" />,
        visible: Boolean(showOrgSection),
        matchers: ['/organizations'],
        groups: [
          {
            id: 'org-main',
            items: [{ id: 'my-orgs', label: 'My Organizations', to: getRoleBasedRoute('/organizations', profile?.role), icon: <Building2 className="w-5 h-5" /> }],
          },
        ],
      },
      {
        id: 'independent',
        label: 'Independent Team',
        icon: <Network className="w-5 h-5" />,
        visible: profile?.role === 'administrator' || profile?.role === 'organization',
        matchers: ['/channel-partners', '/independent-team'],
        groups: [
          {
            id: 'independent-main',
            items: [
              { id: 'channel-partner', label: 'Manage Channel Partner', to: getRoleBasedRoute('/channel-partners', profile?.role), icon: <Briefcase className="w-5 h-5" /> },
              { id: 'independent-team', label: 'Manage Independent Team', to: getRoleBasedRoute('/independent-team', profile?.role), icon: <Users className="w-5 h-5" /> },
            ],
          },
        ],
      },
    ]
  }, [
    hasLeadsFeature,
    hasDealsFeature,
    hasCallingFeature,
    hasTasksFeature,
    hasIntegrationsFeature,
    hasAssignmentRulesFeature,
    hasTeamManagementFeature,
    hasInventoryManagementFeature,
    profile?.role,
    showTeamSection,
    showManagerOrgSection,
    showOrgSection,
    handleLeadsClick,
  ])

  const visibleSections = useMemo(() => {
    return sections
      .map((section) => {
        if (!section.visible) return null

        const groups = section.groups
          .map((group) => ({
            ...group,
            items: group.items.filter((item) => isItemVisibleByPermissions(item)),
          }))
          .filter((group) => group.items.length > 0)

        if (groups.length === 0) {
          return null
        }

        return {
          ...section,
          groups,
        }
      })
      .filter((section): section is SectionConfig => Boolean(section))
  }, [sections, isItemVisibleByPermissions])

  useEffect(() => {
    const matchingSection = visibleSections.find((section) =>
      section.matchers.some((matcher) => location.pathname.includes(matcher))
    )

    if (matchingSection) {
      setActiveSection(matchingSection.id)
      setIsPanelOpen(true)
      return
    }

    setActiveSection((prev) => {
      if (!prev || !visibleSections.some((section) => section.id === prev)) {
        return visibleSections[0]?.id ?? null
      }
      return prev
    })
  }, [location.pathname, visibleSections])

  useEffect(() => {
    try {
      localStorage.setItem(LS_HOVER_ONLY_MODE_KEY, String(hoverOnlyMode))
    } catch {
      // ignore localStorage write issues
    }

    if (hoverOnlyMode) {
      setIsPanelOpen(false)
    }
  }, [hoverOnlyMode])

  const activeSectionConfig = visibleSections.find((section) => section.id === activeSection)

  const filteredGroups = useMemo(() => {
    if (!activeSectionConfig) return []
    if (!searchTerm.trim()) return activeSectionConfig.groups
    const needle = searchTerm.trim().toLowerCase()
    return activeSectionConfig.groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(needle)),
      }))
      .filter((group) => group.items.length > 0)
  }, [activeSectionConfig, searchTerm])

  const handleSidebarMouseEnter = () => {
    if (hoverOnlyMode && activeSection) {
      setIsPanelOpen(true)
    }
  }

  const handleSidebarMouseLeave = () => {
    if (hoverOnlyMode) {
      setIsPanelOpen(false)
    }
  }

  return (
    <div
      className="h-full flex select-none"
      onMouseEnter={handleSidebarMouseEnter}
      onMouseLeave={handleSidebarMouseLeave}
    >
      {/* ── Primary icon rail ─────────────────────────────────────────────── */}
      <div
        style={{ width: PRIMARY_SIDEBAR_WIDTH }}
        className="shrink-0 bg-[linear-gradient(180deg,_#f7fcf8,_#ffffff)] border-r border-[#d8ead9] flex flex-col items-center py-3 gap-1 overflow-y-auto sidebar-scrollbar"
      >
        {/* Logo */}
        <button
          type="button"
          onClick={onLogoClick}
          className="w-10 h-10 flex items-center justify-center mb-1 transition-all shrink-0 rounded-xl border border-transparent hover:border-success/35 hover:bg-success/5"
          title={sidebarBrand}
        >
          <img src="/logo.png" alt={sidebarBrand} className="w-8 h-8 object-contain" />
        </button>
        <div className="w-8 h-px bg-[#d8ead9] mb-1 shrink-0" />

        {/* Dashboard shortcut */}
        <NavLink
          to={getRoleBasedRoute('/dashboard', profile?.role)}
          end
          className={({ isActive }) =>
            `w-10 h-10 rounded-xl border flex items-center justify-center transition-all text-sm font-semibold [&>svg]:stroke-[2.4] ${
              isActive ? 'border-success/35 bg-success/20 text-success shadow-sm' : 'border-transparent text-success hover:bg-success/10 hover:border-success/35 hover:text-success-dark'
            }`
          }
          onClick={onNavigate}
          title="Dashboard"
        >
          <LayoutDashboard className="w-5 h-5" />
        </NavLink>

        {/* Section icons */}
        {visibleSections.map((section) => {
          const isActive = activeSection === section.id && isPanelOpen
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => handleSectionClick(section.id)}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all text-sm font-semibold [&>svg]:stroke-[2.4] ${
                isActive ? 'border-success/35 bg-success/20 text-success shadow-sm' : 'border-transparent text-success hover:bg-success/10 hover:border-success/35 hover:text-success-dark'
              } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
              title={section.label}
              disabled={disabled}
            >
              {section.icon}
            </button>
          )
        })}

        {/* Live messages shortcut */}
        {hasLiveMessagesFeature && (
          <NavLink
            to={getRoleBasedRoute('/live-messages', profile?.role)}
            className={({ isActive }) =>
              `w-10 h-10 rounded-xl border flex items-center justify-center transition-all text-sm font-semibold [&>svg]:stroke-[2.4] ${
                isActive ? 'border-success/35 bg-success/20 text-success shadow-sm' : 'border-transparent text-success hover:bg-success/10 hover:border-success/35 hover:text-success-dark'
              }`
            }
            onClick={onNavigate}
            title="Live Messages"
          >
            <MessageSquare className="w-5 h-5" />
          </NavLink>
        )}

        <div className="mt-auto pt-2">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-[#d8ead9] bg-white/95 p-1.5 shadow-sm">
            <button
              type="button"
              onClick={() => setHoverOnlyMode((mode) => !mode)}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${hoverOnlyMode ? 'bg-success/15 text-success border border-success/30' : 'text-neutral-600 hover:bg-neutral-100 border border-transparent'}`}
              title={hoverOnlyMode ? 'Hover mode ON (opens on hover, closes on mouse out)' : 'Hover mode OFF'}
              disabled={disabled}
            >
              <Briefcase className="w-4 h-4 stroke-[2.4]" />
            </button>
            {!hoverOnlyMode && (
              <button
                type="button"
                onClick={() => setIsPanelOpen((open) => !open)}
                className="w-8 h-8 rounded-lg flex items-center justify-center border border-[#d8ead9] bg-white text-success hover:bg-success/10 hover:text-success-dark transition-colors"
                title={isPanelOpen ? 'Collapse sidebar panel' : 'Open sidebar panel'}
                disabled={disabled}
              >
                {isPanelOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Secondary modules panel (collapsible + resizable) ─────────────── */}
      {isPanelOpen && activeSectionConfig && (
        <div
          className="shrink-0 bg-[linear-gradient(180deg,_#f9fdf9,_#ffffff)] border-r border-[#d8ead9] flex flex-col overflow-hidden relative"
          style={{ width: secondaryWidth }}
        >
          {/* Panel header — shows active section label (align to TopNav height) */}
          <div className="px-4 h-16 min-h-16 flex items-center shrink-0 bg-theme-secondary">
            <p className="text-[10px] font-bold text-success uppercase tracking-[0.14em] truncate">
              {activeSectionConfig.label}
            </p>
          </div>

          {/* Search */}
          <div className="relative px-3 pt-2 pb-2 border-b border-[#eef6ef] shrink-0">
            <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-success/60 w-3 h-3 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search modules…"
              className="w-full rounded-lg border border-[#d8ead9] bg-white pl-8 pr-3 py-1.5 text-xs font-semibold text-success focus:outline-none focus:ring-2 focus:ring-success/25 focus:border-success transition"
            />
          </div>

          {/* Navigation items */}
          <div className="flex-1 overflow-y-auto py-2 sidebar-scrollbar">
            {filteredGroups.length === 0 ? (
              <p className="px-3 py-4 text-xs font-medium text-neutral-500">No modules found.</p>
            ) : (
              <div className="space-y-0.5">
                {filteredGroups.map((group) => (
                  <div key={group.id}>
                    {group.label && (
                      <p className="text-[10px] font-bold text-success uppercase tracking-[0.13em] px-3 pt-3 pb-1">
                        {group.label}
                      </p>
                    )}
                    {group.items.map((item) => (
                      <NavLink
                        key={item.id}
                        to={item.to}
                        onClick={() => {
                          item.onClick?.()
                          onNavigate?.()
                        }}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 mx-2 rounded-lg px-3 py-2 text-sm font-bold transition-colors visited:!text-success ${
                            isActive
                              ? 'bg-success/20 !text-success'
                              : '!text-success hover:bg-success/10 hover:!text-success-dark'
                          }`
                        }
                      >
                        <span className="shrink-0">{item.icon}</span>
                        <span className="truncate !text-success font-bold">{item.label}</span>
                      </NavLink>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Drag-to-resize handle on right edge */}
          <div
            className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize group z-10"
            onMouseDown={handleResizeStart}
          >
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-0.5 h-10 rounded-full bg-[#d8ead9] group-hover:bg-success/45 transition-colors" />
          </div>
        </div>
      )}
    </div>
  )
}
