import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { EssService } from '../api/essService'
import PageHeader from '@shared/components/ui/PageHeader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { StatCardRow } from '@shared/components/StatCards'
import { Button } from '@shared/components/ui'

export default function MyTeam() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()

  const { data, isLoading } = useQuery({
    queryKey: ['ess-team', profile?.id],
    queryFn: () => EssService.getTeamOverview(),
    enabled: Boolean(profile?.id),
    refetchInterval: 30000,
  })

  const members = data?.members || []
  const presentToday = members.filter((m) => Boolean(m.today_attendance)).length
  const onLeaveToday = members.filter((m) => m.on_leave_today).length
  const clockedOut = members.filter((m) => Boolean(m.today_attendance?.check_out_time)).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Team"
        subtitle="Live team attendance, punch status, and upcoming away calendar (refreshes every 30s)."
        icon="fas fa-users"
        actions={
          <Button size="sm" onClick={() => navigate('/hrms/me/approvals')}>
            <i className="fa-solid fa-inbox text-xs" />
            <span>Open Approvals</span>
          </Button>
        }
      />

      <StatCardRow
        items={[
          { key: 'total', title: 'Team Size', value: members.length, icon: 'fa-solid fa-users', variant: 'primary', subtext: 'Direct & HR scope' },
          { key: 'present', title: 'Present Today', value: presentToday, icon: 'fa-solid fa-user-check', variant: 'success', subtext: `${clockedOut} clocked out` },
          { key: 'leave', title: 'On Leave Today', value: onLeaveToday, icon: 'fa-solid fa-umbrella-beach', variant: 'warning', subtext: 'Approved leaves' },
          { key: 'absent', title: 'Not Punched', value: Math.max(0, members.length - presentToday - onLeaveToday), icon: 'fa-regular fa-clock', variant: 'info', subtext: 'Pending check-in' },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
          <h3 className="text-sm font-semibold text-neutral-900">Team Members Today</h3>
          {isLoading ? (
            <p className="text-xs text-neutral-400">Loading team...</p>
          ) : members.length === 0 ? (
            <p className="text-xs text-neutral-500 py-4">No direct reports assigned to your account.</p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {members.map((m) => {
                const att = m.today_attendance
                const statusLabel = m.on_leave_today ? 'ON LEAVE' : att?.check_out_time ? 'COMPLETED' : att ? 'CLOCKED IN' : 'NOT PUNCHED'
                const tone = m.on_leave_today ? 'amber' : att?.check_out_time ? 'neutral' : att ? 'teal' : 'rose'
                return (
                  <div key={m.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-800 flex items-center justify-center font-bold shrink-0">
                        {m.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-neutral-900 truncate">{m.name}</p>
                        <p className="text-[11px] text-neutral-400 truncate">{m.designation || m.department || m.role}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {att?.check_in_time && (
                        <span className="text-[11px] font-mono text-neutral-500 hidden sm:inline">
                          In {new Date(att.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                      <StatusBadge label={statusLabel} tone={tone} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
          <h3 className="text-sm font-semibold text-neutral-900">Upcoming Away (14 Days)</h3>
          {(data?.away_upcoming || []).length === 0 ? (
            <p className="text-xs text-neutral-500">No upcoming approved leaves in the next 2 weeks.</p>
          ) : (
            <div className="space-y-2">
              {data?.away_upcoming.map((l) => (
                <div key={l.id} className="p-3 rounded-lg bg-neutral-50 text-xs space-y-0.5">
                  <p className="font-semibold text-neutral-900">{l.users?.name || 'Team member'}</p>
                  <p className="text-[11px] text-neutral-500">{l.leave_types?.name || 'Leave'} • {l.total_days}d</p>
                  <p className="text-[11px] font-mono text-primary-700">{l.start_date} → {l.end_date}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
