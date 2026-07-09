/**
 * WelcomeBanner.tsx
 * Top banner greeting the user with their name, role, and quick metric chips.
 */
import React from 'react'
import type { CrmUserProfile } from '../../../types/user'
import type { DashboardMetrics } from '../../../services/dashboardService'
import { formatRoleLabel } from '../../../utils/permissions'

interface CountUpProps { value: number; duration?: number }

export function CountUp({ value, duration = 800 }: CountUpProps) {
  const [count, setCount] = React.useState(0)
  React.useEffect(() => {
    let start = 0
    const end = value
    if (start === end) { setCount(end); return }
    const totalMs = duration
    const incrementTime = Math.max(Math.floor(totalMs / end), 15)
    const timer = setInterval(() => {
      start += Math.ceil(end / (totalMs / incrementTime))
      if (start >= end) { clearInterval(timer); setCount(end) }
      else setCount(start)
    }, incrementTime)
    return () => clearInterval(timer)
  }, [value, duration])
  return <>{count.toLocaleString()}</>
}

interface WelcomeBannerProps {
  user: CrmUserProfile | null
  metrics: DashboardMetrics | null
  showLeads: boolean
  showDeals: boolean
  isOrderCustom: boolean
  onResetLayout: () => void
}

export default function WelcomeBanner({
  user,
  metrics,
  showLeads,
  showDeals,
  isOrderCustom,
  onResetLayout,
}: WelcomeBannerProps) {
  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return { text: 'Good morning', icon: 'fa-sun text-amber-500' }
    if (hour < 17) return { text: 'Good afternoon', icon: 'fa-cloud-sun text-orange-400' }
    return { text: 'Good evening', icon: 'fa-moon text-indigo-400' }
  }
  const greeting = getGreeting()

  return (
    <div className="relative overflow-hidden rounded-2xl border border-primary-200 bg-gradient-welcome-banner p-8 shadow-md mb-8">
      {/* Decorative blobs */}
      <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-primary-light/20 blur-3xl pointer-events-none" />
      <div className="absolute -left-16 -bottom-16 w-64 h-64 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
      <div className="absolute right-6 bottom-0 translate-y-6 text-primary-800/5 text-8xl pointer-events-none select-none">
        <i className="fas fa-city" />
      </div>

      <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        {/* Left: Avatar + Name */}
        <div className="flex items-center gap-4">
          {user?.profile_image ? (
            <div className="w-14 h-14 rounded-2xl overflow-hidden shadow-lg shadow-primary/20 flex-shrink-0 border border-primary/20">
              <img src={user.profile_image} alt={user.name || 'User'} className="h-full w-full object-cover" />
            </div>
          ) : (
            <div className="w-14 h-14 bg-gradient-to-tr from-primary to-primary-light rounded-2xl flex items-center justify-center shadow-lg shadow-primary/20 text-white flex-shrink-0">
              <i className={`fas ${greeting.icon} text-2xl`} />
            </div>
          )}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-xs font-bold text-neutral-600 tracking-wider uppercase">{greeting.text}</span>
              <span className="inline-flex items-center rounded-full bg-primary-50 px-2.5 py-0.5 text-[10px] font-bold text-primary ring-1 ring-inset ring-primary-200">
                <span className="h-1.5 w-1.5 rounded-full bg-primary mr-1" />
                Live
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-neutral-800 tracking-tight">
              Welcome back, {user?.name}!
            </h1>
            <p className="text-neutral-500 text-xs mt-0.5">
              Designation:{' '}
              <span className="font-semibold text-neutral-700">
                {user?.designation?.trim() || formatRoleLabel(user?.role || null)}
              </span>
            </p>
          </div>
        </div>

        {/* Right: Metric chips */}
        {metrics && (
          <div className="flex flex-wrap gap-4 items-center">
            {showLeads && (
              <div className="px-5 py-3 rounded-2xl border border-primary-200 bg-primary-50 text-sm flex items-center gap-4 shadow-lg hover:bg-primary-100 hover:-translate-y-0.5 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center flex-shrink-0 shadow-md shadow-primary/30">
                  <i className="fas fa-users text-base" />
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-neutral-600 tracking-wider">Total Leads</div>
                  <div className="text-xl font-extrabold text-neutral-900 mt-0.5">
                    <CountUp value={(metrics?.leads?.total || 0) + (metrics?.deals?.total || 0)} />
                  </div>
                </div>
              </div>
            )}
            {showDeals && (
              <div className="px-5 py-3 rounded-2xl border border-success/30 bg-success-light text-sm flex items-center gap-4 shadow-lg hover:bg-success-light/85 hover:-translate-y-0.5 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-success text-white flex items-center justify-center flex-shrink-0 shadow-md shadow-success/30">
                  <i className="fas fa-handshake text-base" />
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-neutral-600 tracking-wider">Leads Converted</div>
                  <div className="text-xl font-extrabold text-neutral-900 mt-0.5">
                    <CountUp value={metrics?.deals?.total || 0} />
                  </div>
                </div>
              </div>
            )}
            {showLeads && (
              <div className="px-5 py-3 rounded-2xl border border-warning/30 bg-warning-light text-sm flex items-center gap-4 shadow-lg hover:bg-warning-light/85 hover:-translate-y-0.5 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-warning text-white flex items-center justify-center flex-shrink-0 shadow-md shadow-warning/30">
                  <i className="fas fa-clock text-base" />
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-neutral-600 tracking-wider">Remaining Leads</div>
                  <div className="text-xl font-extrabold text-neutral-900 mt-0.5">
                    <CountUp value={metrics?.leads?.total || 0} />
                  </div>
                </div>
              </div>
            )}
            {isOrderCustom && (
              <button
                onClick={onResetLayout}
                className="px-4 py-2.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/25 text-white text-xs font-bold shadow-sm flex items-center gap-2 transition-all duration-200 cursor-pointer"
                title="Restore original metric card order"
              >
                <i className="fas fa-undo" />
                Reset Layout
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
