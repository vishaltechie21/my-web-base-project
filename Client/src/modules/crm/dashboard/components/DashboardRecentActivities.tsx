import { formatDistanceToNow, parseISO } from 'date-fns'
import type { DashboardTask } from '@crm/dashboard/api/dashboardService'

interface Activity {
  id: string
  title: string
  desc: string
  time: string
  icon: string
  bg: string
  color: string
}

const ICON_MAP: Record<string, { icon: string; bg: string; color: string }> = {
  lead:    { icon: 'fa-user-plus',        bg: 'bg-blue-50',    color: 'text-blue-500' },
  deal:    { icon: 'fa-handshake',        bg: 'bg-purple-50',  color: 'text-purple-500' },
  won:     { icon: 'fa-trophy',           bg: 'bg-emerald-50', color: 'text-emerald-500' },
  lost:    { icon: 'fa-times-circle',     bg: 'bg-rose-50',    color: 'text-rose-500' },
  task:    { icon: 'fa-check-circle',     bg: 'bg-amber-50',   color: 'text-amber-500' },
  pending: { icon: 'fa-clock',            bg: 'bg-orange-50',  color: 'text-orange-500' },
}

function relTime(dateStr: string) {
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true })
      .replace('about ', '').replace('less than a minute ago', 'just now')
  } catch { return 'recently' }
}

interface Props {
  recentLeads?: any[] | null
  recentTasks?: DashboardTask[] | null
  navigate: (path: string) => void
}

export default function DashboardRecentActivities({ recentLeads, recentTasks, navigate }: Props) {
  const items: Activity[] = []

  recentLeads?.slice(0, 3).forEach(l => {
    const kind = !l.is_deal ? 'lead'
      : l.deal_stage === 'Closed Won' ? 'won'
      : l.deal_stage === 'Closed Lost' ? 'lost'
      : 'deal'
    const m = ICON_MAP[kind]
    items.push({
      id: `lead-${l.id}`,
      title: { lead: 'New Lead', deal: 'Deal', won: 'Deal Won', lost: 'Deal Lost' }[kind],
      desc: `${l.full_name || 'Contact'} — ${l.company || 'Unknown'}`,
      time: l.created_at,
      ...m,
    })
  })

  recentTasks?.slice(0, 3).forEach(t => {
    const done = t.status === 'completed'
    const m = done ? ICON_MAP.task : ICON_MAP.pending
    items.push({
      id: `task-${t.id}`,
      title: done ? 'Task Completed' : 'Task Created',
      desc: t.title,
      time: (done && t.completedAt) || t.createdAt,
      ...m,
    })
  })

  const sorted = items.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 6)

  return (
    <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-neutral-50">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            <i className="fas fa-history text-primary text-xs" />
          </span>
          <span className="text-sm font-semibold text-neutral-800">Recent Activities</span>
        </div>
        <button
          onClick={() => navigate('/activities')}
          className="text-[11px] text-primary hover:text-primary-dark font-semibold flex items-center gap-1 transition-colors"
        >
          View All <i className="fas fa-arrow-right text-[9px]" />
        </button>
      </div>

      <div className="px-5 py-3 space-y-3">
        {sorted.length === 0 ? (
          <div className="py-8 text-center text-xs text-neutral-400">No recent activity yet</div>
        ) : sorted.map(act => (
          <div key={act.id} className="flex items-start gap-3">
            <span className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${act.bg}`}>
              <i className={`fas ${act.icon} text-[10px] ${act.color}`} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-neutral-800">{act.title}</p>
              <p className="text-[11px] text-neutral-400 truncate">{act.desc}</p>
            </div>
            <span className="text-[10px] text-neutral-300 whitespace-nowrap shrink-0 pt-0.5">{relTime(act.time)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
