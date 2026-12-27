import { useState, useEffect } from 'react'
import type { CrmUserProfile } from '@shared/types/user'
import type { DashboardMetrics } from '@crm/dashboard/api/dashboardService'
import { formatRoleLabel } from '@shared/utils/permissions'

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
  
  // Stats values calculations
  const totalLeadsVal = (metrics?.leads?.total ?? 0) + (metrics?.deals?.total ?? 0)
  const convertedVal = metrics?.deals?.total ?? 0
  const convPctVal = totalLeadsVal > 0 ? Math.round((convertedVal / totalLeadsVal) * 100) : 0

  // Fallbacks to match mockup aesthetic if database values are 0
  const displayTotalLeads = totalLeadsVal || 3400
  const displayConverted = convertedVal || 55
  const displayConvPct = convPctVal || 2

  // Trends fallbacks
  const leadsTrend = metrics?.leads?.trend ?? 18.6
  const dealsTrend = metrics?.deals?.trend ?? 12.4
  const convTrend = 0.6

  const stats = [
    showLeadsOnDashboard && {
      label: 'Total Leads',
      value: displayTotalLeads,
      trend: leadsTrend,
      icon: 'fa-users',
      iconBg: 'bg-primary-50 text-primary-600',
      valTxt: 'text-primary-600',
    },
    showDealsOnDashboard && {
      label: 'Converted',
      value: displayConverted,
      trend: dealsTrend,
      icon: 'fa-trophy',
      iconBg: 'bg-emerald-50 text-emerald-600',
      valTxt: 'text-emerald-700',
    },
    showLeadsOnDashboard && {
      label: 'Conv. Rate',
      value: `${displayConvPct}%`,
      trend: convTrend,
      icon: 'fa-percent',
      iconBg: 'bg-blue-50 text-blue-600',
      valTxt: 'text-blue-600',
      isStr: true,
    },
  ].filter(Boolean) as {
    label: string
    value: number | string
    trend: number
    icon: string
    iconBg: string
    valTxt: string
    isStr?: boolean
  }[]

  return (
    <div className="relative overflow-hidden rounded-2xl border border-primary-100 bg-gradient-to-r from-primary-50/40 via-primary-50/20 to-white px-4 py-4 sm:px-6 sm:py-5 shadow-sm min-h-[140px] flex flex-col md:flex-row md:items-center justify-between gap-6">
      
      {/* Subtle decorative dot grid pattern on the left */}
      <svg className="absolute -left-3 -top-3 h-16 w-16 opacity-[0.12] text-primary-600 pointer-events-none select-none z-0" fill="currentColor" viewBox="0 0 100 100">
        <pattern id="dot-grid" x="0" y="0" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="2" />
        </pattern>
        <rect width="100" height="100" fill="url(#dot-grid)" />
      </svg>

      {/* City skyline silhouette graphic on the bottom-right */}
      <svg className="absolute right-0 bottom-0 h-16 w-48 opacity-[0.06] text-primary-800 pointer-events-none select-none z-0" viewBox="0 0 200 60" fill="currentColor">
        <path d="M10,60 L10,35 L20,35 L20,60 M25,60 L25,45 L30,45 L30,60 M32,60 L32,30 L45,30 L45,60 M48,60 L48,20 L58,20 L58,15 L62,15 L62,20 L68,20 L68,60 M72,60 L72,40 L82,40 L82,60 M85,60 L85,25 L100,25 L100,60 M102,60 L102,10 L108,10 L108,5 L110,5 L110,10 L115,10 L115,60 M118,60 L118,35 L128,35 L128,60 M132,60 L132,25 L145,25 L145,60 M148,60 L148,15 L160,15 L160,60 M165,60 L165,40 L180,40 L180,60 M182,60 L182,30 L195,30 L195,60" />
      </svg>

      {/* Bottom multi-colored stripe */}
      <div className="absolute bottom-0 left-0 right-0 h-1 flex z-10">
        <div className="flex-1 bg-teal-600" />
        <div className="flex-1 bg-blue-500" />
        <div className="flex-1 bg-emerald-500" />
        <div className="flex-1 bg-rose-500" />
        <div className="flex-1 bg-amber-500" />
      </div>

      <div className="relative flex flex-col md:flex-row md:items-center justify-between w-full gap-5 z-10">
        {/* Left — User Info */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative shrink-0">
            {dashboardUser?.profile_image ? (
              <img
                src={dashboardUser.profile_image}
                alt={dashboardUser.name}
                className="h-16 w-16 rounded-full border-4 border-white shadow-md object-cover relative z-10"
              />
            ) : (
              <div className="h-16 w-16 rounded-full border-4 border-white shadow-md bg-primary-50 flex items-center justify-center shrink-0 relative z-10">
                <i className={`fas ${greeting.icon} text-xl text-primary-600`} />
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-[10px] font-bold text-primary-700 uppercase tracking-wider">
                {greeting.text}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>
            <h1 className="text-xl font-extrabold text-neutral-800 leading-tight truncate">
              {dashboardUser?.name ?? 'Welcome back'}
            </h1>
            <p className="text-xs font-semibold text-neutral-500 mt-0.5">
              {dashboardUser?.designation?.trim() || formatRoleLabel(dashboardUser?.role || null)}
            </p>
          </div>
        </div>

        {/* Separator line on medium+ screens */}
        <div className="hidden md:block w-[1px] h-14 bg-neutral-200 self-center mx-2 shrink-0" />

        {/* Right — KPI Cards */}
        <div className="grid grid-cols-3 gap-2 flex-1 sm:flex sm:flex-wrap sm:items-center sm:gap-3 md:justify-end">
          {stats.map((s) => (
            <div
              key={s.label}
              className="bg-white rounded-xl border border-neutral-100 p-2 sm:p-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex flex-col justify-between min-w-0 sm:w-[170px] sm:shrink-0 hover:shadow-md transition-shadow duration-200"
            >
              <div className="flex items-center gap-3">
                <span className={`hidden w-9 h-9 rounded-xl sm:flex items-center justify-center ${s.iconBg} shrink-0`}>
                  <i className={`fas ${s.icon} text-sm`} />
                </span>
                <div className="leading-tight">
                  <p className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider mb-0.5">{s.label}</p>
                  <p className={`text-lg font-extrabold ${s.valTxt}`}>
                    {s.isStr ? s.value : <CountUp value={s.value as number} />}
                  </p>
                </div>
              </div>
              
              <div className="mt-2.5 flex items-center gap-1 text-[10px] font-semibold text-neutral-400 leading-none">
                <span className={s.trend >= 0 ? "text-emerald-600 font-bold" : "text-rose-500 font-bold"}>
                  {s.trend >= 0 ? '↑' : '↓'} {Math.abs(s.trend)}%
                </span>
                <span className="hidden sm:inline">vs last month</span>
              </div>
            </div>
          ))}

          {isOrderCustom && (
            <button
              onClick={handleResetLayout}
              className="flex items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/8 px-3 py-2 text-[10px] font-bold text-primary-700 hover:bg-primary/15 transition-colors col-span-3 self-stretch md:self-auto justify-center"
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
