import { useState, useEffect } from 'react'
import type { CrmUserProfile } from '../../../types/user'
import type { DashboardMetrics } from '../../../services/dashboardService'
import { formatRoleLabel } from '../../../utils/permissions'

function CountUp({ value, duration = 800 }: { value: number; duration?: number }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (value === 0) { setCount(0); return }
    let start = 0
    const inc = Math.max(Math.floor(duration / value), 15)
    const timer = setInterval(() => {
      start += Math.ceil(value / (duration / inc))
      if (start >= value) { clearInterval(timer); setCount(value) }
      else setCount(start)
    }, inc)
    return () => clearInterval(timer)
  }, [value, duration])
  return <>{count.toLocaleString()}</>
}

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
  showLeadsOnDashboard,
  showDealsOnDashboard,
  metrics,
  isOrderCustom,
  handleResetLayout,
}: WelcomeBannerProps) {
  const greeting = getGreeting()
  const totalLeads = (metrics?.leads?.total ?? 0) + (metrics?.deals?.total ?? 0)
  const converted  = metrics?.deals?.total ?? 0
  const convPct    = totalLeads > 0 ? Math.round((converted / totalLeads) * 100) : 0

  const stats = [
    showLeadsOnDashboard && {
      label: 'Total Leads', value: totalLeads, icon: 'fa-users',
      bg: 'bg-primary/8', border: 'border-primary/15', iconBg: 'bg-primary/15', iconTxt: 'text-primary', valTxt: 'text-primary',
    },
    showDealsOnDashboard && {
      label: 'Converted', value: converted, icon: 'fa-handshake',
      bg: 'bg-emerald-50/80', border: 'border-emerald-200/60', iconBg: 'bg-emerald-100', iconTxt: 'text-emerald-600', valTxt: 'text-emerald-700',
    },
    showLeadsOnDashboard && converted > 0 && {
      label: 'Conv. Rate', value: `${convPct}%`, icon: 'fa-percent', isStr: true,
      bg: 'bg-teal-50/80', border: 'border-teal-200/60', iconBg: 'bg-teal-100', iconTxt: 'text-teal-600', valTxt: 'text-teal-700',
    },
  ].filter(Boolean) as {
    label: string; value: number | string; icon: string
    bg: string; border: string; iconBg: string; iconTxt: string; valTxt: string; isStr?: boolean
  }[]

  return (
    /* Light greenish banner */
    <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-[#e8faf7] via-[#f0fdf9] to-[#e4f8f4] px-5 py-4 shadow-sm">
      {/* Subtle decorative blobs */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-primary/8 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-primary/6 blur-2xl" />
      {/* Faint city silhouette */}
      <i className="fas fa-city pointer-events-none absolute right-5 bottom-0 translate-y-2 text-7xl text-primary/5 select-none" />

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        {/* Left — user */}
        <div className="flex items-center gap-3 min-w-0">
          {dashboardUser?.profile_image ? (
            <img
              src={dashboardUser.profile_image}
              alt={dashboardUser.name}
              className="h-11 w-11 rounded-xl object-cover ring-2 ring-primary/20 shrink-0"
            />
          ) : (
            <div className="h-11 w-11 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
              <i className={`fas ${greeting.icon} text-lg text-primary`} />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-[10px] font-bold text-primary/70 uppercase tracking-wider">
                {greeting.text}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/20 px-2 py-0.5 text-[9px] font-bold text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                Live
              </span>
            </div>
            <h1 className="text-base font-extrabold text-neutral-800 leading-tight truncate">
              {dashboardUser?.name ?? 'Welcome back'}
            </h1>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              {dashboardUser?.designation?.trim() || formatRoleLabel(dashboardUser?.role || null)}
            </p>
          </div>
        </div>

        {/* Right — stat pills */}
        <div className="flex flex-wrap items-center gap-2">
          {stats.map((s) => (
            <div
              key={s.label}
              className={`flex items-center gap-2 rounded-xl border ${s.bg} ${s.border} px-3 py-2`}
            >
              <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${s.iconBg} shrink-0`}>
                <i className={`fas ${s.icon} text-[10px] ${s.iconTxt}`} />
              </span>
              <div className="leading-none">
                <p className="text-[9px] font-bold text-neutral-400 uppercase tracking-wide mb-0.5">{s.label}</p>
                <p className={`text-sm font-extrabold ${s.valTxt}`}>
                  {s.isStr ? s.value : <CountUp value={s.value as number} />}
                </p>
              </div>
            </div>
          ))}

          {isOrderCustom && (
            <button
              onClick={handleResetLayout}
              className="flex items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/8 px-3 py-2 text-[10px] font-bold text-primary hover:bg-primary/15 transition-colors"
            >
              <i className="fas fa-undo text-[9px]" />
              Reset Layout
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
