import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@core/supabase/client'
import { useProfile } from '@shared/hooks/useProfile'
import { formatCallTime } from '@crm/calls/utils/timeFormat'
import { buildPhoneVariants } from '@shared/utils/phoneUtils'
import { getTeamScopeUserIds, hasTeamVisibility } from '@shared/utils/teamVisibility'

interface MissedCall {
  id: string
  caller_number: string
  called_number: string | null
  call_start_time: string
  leads?: { full_name: string | null; phone: string | null } | null
  users?: { name: string } | null
  tata_agent_name?: string | null
  call_type: string
}

const PREVIEW_LIMIT = 5
const ORG_FULL_LIMIT = 500
const MISSED_STATUSES = ['missed', 'no_answer', 'busy'] as const
const CHUNK_SIZE = 80

function chunkIds(ids: string[]): string[][] {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) chunks.push(ids.slice(i, i + CHUNK_SIZE))
  return chunks
}

function normalize(data: unknown): MissedCall[] {
  if (!Array.isArray(data)) return []
  return data.map((row) => {
    const r = row as Record<string, unknown>
    return {
      id: String(r.id ?? ''),
      caller_number: String(r.caller_number ?? ''),
      called_number: (r.called_number as string | null) ?? null,
      call_start_time: String(r.call_start_time ?? ''),
      call_type: String(r.call_type ?? ''),
      tata_agent_name: (r.tata_agent_name as string | null) ?? null,
      leads: Array.isArray(r.leads) ? (r.leads[0] as MissedCall['leads']) ?? null : (r.leads as MissedCall['leads']) ?? null,
      users: Array.isArray(r.users) ? (r.users[0] as MissedCall['users']) ?? null : (r.users as MissedCall['users']) ?? null,
    }
  })
}

interface Props { showAll?: boolean }

export default function MissedCallNotifications({ showAll = false }: Props) {
  const { data: user } = useProfile()
  const navigate = useNavigate()
  const [calls, setCalls]       = useState<MissedCall[]>([])
  const [loading, setLoading]   = useState(true)
  const [tab, setTab]           = useState<'CallerDesk' | 'IvrWale'>('CallerDesk')
  const [total, setTotal]       = useState(0)

  useEffect(() => {
    const fetch = async () => {
      if (!user) { setLoading(false); return }
      const orgId = user.organization_id || user.id
      if (!orgId) { setLoading(false); return }

      try {
        const limit = showAll ? ORG_FULL_LIMIT : PREVIEW_LIMIT

        const base = (agentIds: string[] | null) => {
          let q = supabase
            .from('call_logs')
            .select('id,caller_number,called_number,call_start_time,call_type,tata_agent_name,leads!left(full_name,phone),users!call_logs_agent_id_fkey(name)', { count: 'exact' })
            .eq('organization_id', orgId)
            .in('call_status', [...MISSED_STATUSES])
          if (tab === 'CallerDesk') q = q.eq('calling_platform', 'callerdesk')
          else if (tab === 'IvrWale') q = q.eq('calling_platform', 'ivrwale')
          if (agentIds) q = agentIds.length === 1 ? q.eq('agent_id', agentIds[0]) : q.in('agent_id', agentIds)
          return q
        }

        let rows: MissedCall[] = []
        let count = 0

        if (user.role === 'organization' || user.role === 'administrator') {
          const { data, error, count: c } = await base(null).order('call_start_time', { ascending: false }).limit(limit)
          if (error) throw error
          rows = normalize(data); count = c ?? rows.length
        } else if (hasTeamVisibility(user)) {
          const chunks = chunkIds(getTeamScopeUserIds(user))
          const results = await Promise.all(chunks.map(ids => base(ids).order('call_start_time', { ascending: false }).limit(limit)))
          for (const r of results) if (r.error) throw r.error
          rows = results.flatMap(r => normalize(r.data)).sort((a, b) => new Date(b.call_start_time).getTime() - new Date(a.call_start_time).getTime()).slice(0, limit)
          count = results.reduce((s, r) => s + (r.count ?? 0), 0)
        } else if (user.role === 'agent') {
          let q = base(null)
          const variants = user.phone ? buildPhoneVariants(user.phone) : []
          if (variants.length > 0) {
            const parts = variants.flatMap(v => [`caller_number.ilike.%${v}%`, `called_number.ilike.%${v}%`])
            parts.push(`agent_id.eq.${user.id}`)
            q = q.or(parts.join(','))
          } else q = q.eq('agent_id', user.id)
          const { data, error, count: c } = await q.order('call_start_time', { ascending: false }).limit(limit)
          if (error) throw error
          rows = normalize(data); count = c ?? rows.length
        } else {
          const { data, error, count: c } = await base([user.id]).order('call_start_time', { ascending: false }).limit(limit)
          if (error) throw error
          rows = normalize(data); count = c ?? rows.length
        }

        setCalls(rows); setTotal(count)
      } catch (err) {
        console.error('Error fetching missed calls:', err)
        setCalls([]); setTotal(0)
      } finally { setLoading(false) }
    }
    fetch()
  }, [user, tab, showAll])

  return (
    <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden flex flex-col h-full">

      {/* ── Header ── */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-3 border-b border-neutral-50">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-rose-50 flex items-center justify-center">
            <i className="fas fa-phone-slash text-rose-500 text-xs" />
          </span>
          <span className="text-sm font-semibold text-neutral-800">Missed Calls</span>
        </div>
        {total > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-500">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
            {total.toLocaleString()} missed
          </span>
        )}
      </div>

      {/* ── Tabs ── */}
      <div className="flex items-center gap-0 px-4 border-b border-neutral-100">
        {(['CallerDesk', 'IvrWale'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`relative py-2 px-1 mr-4 text-xs font-semibold transition-colors ${
              tab === t ? 'text-rose-500' : 'text-neutral-400 hover:text-neutral-600'
            }`}
          >
            {t}
            {tab === t && <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-rose-400" />}
          </button>
        ))}
      </div>

      {/* ── List ── */}
      <div className={`flex-1 overflow-y-auto px-3 py-2.5 space-y-1.5 ${showAll ? 'min-h-0' : ''}`}>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-8 gap-2">
            <div className="w-5 h-5 border-2 border-rose-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-[11px] text-neutral-400">Loading…</span>
          </div>
        ) : calls.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 gap-2 text-center">
            <span className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center">
              <i className="fas fa-check text-emerald-500 text-sm" />
            </span>
            <p className="text-xs font-medium text-neutral-400">No missed calls</p>
          </div>
        ) : (
          calls.map(call => {
            const t = formatCallTime(call.call_start_time)
            const name = call.leads?.full_name || call.users?.name || call.tata_agent_name || call.caller_number || 'Unknown'
            const agent = call.tata_agent_name || call.users?.name || 'Unassigned'

            return (
              <div
                key={call.id}
                onClick={() => navigate(`/calls/${call.id}`)}
                className="flex items-center gap-2.5 rounded-xl bg-rose-50/60 border border-rose-100 px-3 py-2 cursor-pointer hover:bg-rose-50 hover:border-rose-200 transition-all group"
              >
                {/* icon */}
                <span className="w-7 h-7 rounded-full bg-rose-500 flex items-center justify-center shrink-0">
                  <i className="fas fa-phone-slash text-white text-[10px]" />
                </span>

                {/* info */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-rose-700 truncate">{name}</p>
                  <p className="text-[10px] text-rose-400 mt-0.5">{t.date} · {t.time}</p>
                </div>

                {/* agent */}
                <div className="flex items-center gap-1 shrink-0">
                  <i className="fas fa-user text-[9px] text-rose-300" />
                  <span className="text-[10px] font-medium text-rose-500 max-w-[80px] truncate">{agent}</span>
                  <i className="fas fa-chevron-right text-[8px] text-rose-300 group-hover:text-rose-400 transition-colors ml-0.5" />
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* ── Footer ── */}
      {!showAll && calls.length > 0 && (
        <div className="px-4 py-2.5 border-t border-neutral-50">
          <button
            onClick={() => navigate('/calls/missed')}
            className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-primary text-white py-2 text-xs font-bold hover:bg-primary-dark transition-colors"
          >
            View All Missed Calls
            <i className="fas fa-arrow-right text-[9px]" />
          </button>
        </div>
      )}
      {showAll && total > ORG_FULL_LIMIT && (
        <div className="px-4 py-2.5 border-t border-neutral-50 flex justify-end">
          <button onClick={() => navigate('/calls/missed')} className="text-[11px] font-semibold text-primary hover:text-primary-dark transition-colors">
            View all {total.toLocaleString()} missed calls
          </button>
        </div>
      )}
    </div>
  )
}
