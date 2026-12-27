import type { CrmUserProfile } from '@shared/types/user'
import type { DashboardMetrics } from '@crm/dashboard/api/dashboardService'
import { formatRoleLabel } from '@shared/utils/permissions'

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return { text: 'Good morning', icon: 'fa-sun' }
  if (h < 17) return { text: 'Good afternoon', icon: 'fa-cloud-sun' }
  return { text: 'Good evening', icon: 'fa-moon' }
}

interface WelcomeBannerProps {
  dashboardUser: CrmUserProfile | null
  showLeadsOnDashboard: boolean
  showDealsOnDashboard: boolean
  metrics: DashboardMetrics | null
  isOrderCustom: boolean
  handleResetLayout: () => void
}

export default function WelcomeBanner({
  dashboardUser,
  isOrderCustom,
  handleResetLayout,
}: WelcomeBannerProps) {
  const greeting = getGreeting()

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-2xs">
      <div className="flex items-center gap-3 min-w-0">
        {dashboardUser?.profile_image ? (
          <img
            src={dashboardUser.profile_image}
            alt={dashboardUser.name}
            className="h-9 w-9 rounded-full border border-neutral-200 object-cover shrink-0"
          />
        ) : (
          <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <i className={`fas ${greeting.icon} text-sm`} aria-hidden />
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm sm:text-base font-bold text-neutral-900 leading-tight">
              {greeting.text}, {dashboardUser?.name ?? 'User'}
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 leading-none">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Live
            </span>
          </div>
          <p className="truncate text-xs text-neutral-500 leading-tight mt-0.5">
            {dashboardUser?.designation?.trim() || formatRoleLabel(dashboardUser?.role || null)}
          </p>
        </div>
      </div>

      {isOrderCustom && (
        <button
          type="button"
          onClick={handleResetLayout}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors cursor-pointer shrink-0"
        >
          <i className="fas fa-undo text-[10px]" aria-hidden />
          <span>Reset Layout</span>
        </button>
      )}
    </div>
  )
}
