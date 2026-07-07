import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { formatCallTime } from '../utils/timeFormat';
import { buildPhoneVariants } from '../utils/phoneUtils';
import { getTeamScopeUserIds, hasTeamVisibility } from '../utils/teamVisibility';

interface MissedCall {
  id: string;
  caller_number: string;
  called_number: string | null;
  call_start_time: string;
  leads?: { full_name: string | null; phone: string | null } | null;
  users?: { name: string } | null;
  tata_agent_name?: string | null;
  call_type: string;
}

const PREVIEW_LIMIT = 5;
const ORG_FULL_LIMIT = 500;
const MISSED_STATUSES = ['missed', 'no_answer', 'busy'] as const;
const AGENT_ID_CHUNK_SIZE = 80;

function chunkIds(ids: string[]): string[][] {
  if (ids.length <= AGENT_ID_CHUNK_SIZE) {
    return [ids];
  }
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += AGENT_ID_CHUNK_SIZE) {
    chunks.push(ids.slice(i, i + AGENT_ID_CHUNK_SIZE));
  }
  return chunks;
}

function normalizeMissedCalls(data: unknown): MissedCall[] {
  if (!Array.isArray(data)) {
    return [];
  }

  return data.map((row) => {
    const record = row as Record<string, unknown>;
    const leads = record.leads;
    const users = record.users;

    return {
      id: String(record.id ?? ''),
      caller_number: String(record.caller_number ?? ''),
      called_number: (record.called_number as string | null) ?? null,
      call_start_time: String(record.call_start_time ?? ''),
      call_type: String(record.call_type ?? ''),
      tata_agent_name: (record.tata_agent_name as string | null) ?? null,
      leads: Array.isArray(leads)
        ? (leads[0] as MissedCall['leads']) ?? null
        : (leads as MissedCall['leads']) ?? null,
      users: Array.isArray(users)
        ? (users[0] as MissedCall['users']) ?? null
        : (users as MissedCall['users']) ?? null,
    };
  });
}

interface MissedCallNotificationsProps {
  /** When true, loads all org missed calls (scrollable) instead of the latest 5 preview. */
  showAll?: boolean;
}

export default function MissedCallNotifications({ showAll = false }: MissedCallNotificationsProps) {
  const { data: user } = useProfile();
  const navigate = useNavigate();
  const [missedCalls, setMissedCalls] = useState<MissedCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'CallerDesk' | 'IvrWale'>('CallerDesk');
  const [totalCount, setTotalCount] = useState<number>(0);

  useEffect(() => {
    const fetchMissedCalls = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      const organizationId = user.organization_id || user.id;
      if (!organizationId) {
        setLoading(false);
        return;
      }

      try {
        const resultLimit = showAll ? ORG_FULL_LIMIT : PREVIEW_LIMIT;

        const buildScopedQuery = (agentIds: string[] | null) => {
          let q = supabase
            .from('call_logs')
            .select(
              'id, caller_number, called_number, call_start_time, call_type, tata_agent_name, leads!left(full_name, phone), users!call_logs_agent_id_fkey(name)',
              { count: 'exact' }
            )
            .eq('organization_id', organizationId)
            .in('call_status', [...MISSED_STATUSES]);

          if (activeTab === 'CallerDesk') {
            q = q.eq('calling_platform', 'callerdesk');
          } else if (activeTab === 'IvrWale') {
            q = q.eq('calling_platform', 'ivrwale');
          }

          if (agentIds) {
            q = agentIds.length === 1 ? q.eq('agent_id', agentIds[0]) : q.in('agent_id', agentIds);
          }

          return q;
        };

        let rows: MissedCall[] = [];
        let count = 0;

        if (user.role === 'organization' || user.role === 'administrator') {
          const { data, error, count: total } = await buildScopedQuery(null)
            .order('call_start_time', { ascending: false })
            .limit(resultLimit);
          if (error) throw error;
          rows = normalizeMissedCalls(data);
          count = total ?? rows.length;
        } else if (hasTeamVisibility(user)) {
          const teamUserIds = getTeamScopeUserIds(user);
          const chunks = chunkIds(teamUserIds);
          const chunkResults = await Promise.all(
            chunks.map((agentIds) =>
              buildScopedQuery(agentIds)
                .order('call_start_time', { ascending: false })
                .limit(resultLimit)
            )
          );

          for (const result of chunkResults) {
            if (result.error) {
              throw result.error;
            }
          }

          rows = chunkResults
            .flatMap((result) => normalizeMissedCalls(result.data))
            .sort(
              (a, b) =>
                new Date(b.call_start_time).getTime() - new Date(a.call_start_time).getTime()
            )
            .slice(0, resultLimit);

          count = chunkResults.reduce((sum, result) => sum + (result.count ?? 0), 0);
        } else if (user.role === 'agent') {
          let q = buildScopedQuery(null);
          const variants = user.phone ? buildPhoneVariants(user.phone) : [];
          if (variants.length > 0) {
            const orParts: string[] = [];
            variants.forEach((v) => {
              orParts.push(`caller_number.ilike.%${v}%`);
              orParts.push(`called_number.ilike.%${v}%`);
            });
            orParts.push(`agent_id.eq.${user.id}`);
            q = q.or(orParts.join(','));
          } else {
            q = q.eq('agent_id', user.id);
          }
          const { data, error, count: total } = await q
            .order('call_start_time', { ascending: false })
            .limit(resultLimit);
          if (error) throw error;
          rows = normalizeMissedCalls(data);
          count = total ?? rows.length;
        } else {
          const { data, error, count: total } = await buildScopedQuery([user.id])
            .order('call_start_time', { ascending: false })
            .limit(resultLimit);
          if (error) throw error;
          rows = normalizeMissedCalls(data);
          count = total ?? rows.length;
        }

        setMissedCalls(rows);
        setTotalCount(count);
      } catch (err) {
        console.error('Error fetching missed calls:', err);
        setMissedCalls([]);
        setTotalCount(0);
      } finally {
        setLoading(false);
      }
    };

    fetchMissedCalls();
  }, [user, activeTab, showAll]);

  return (
    <div className="bg-white rounded-lg border border-black p-4 shadow-sm h-full flex flex-col min-w-0">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[20px] font-bold text-[#1e3a5f] flex items-center">
          <i className="fas fa-phone-slash text-[#cf3833] mr-2"></i>
          Missed Calls
        </h2>
        <span className="text-[12px] font-medium text-neutral-400">{totalCount} missed</span>
      </div>

      <div className="flex items-center gap-6 border-b border-neutral-200 mb-5">
        <button
          onClick={() => setActiveTab('CallerDesk')}
          className={`pb-1 text-[15px] font-semibold transition-colors relative ${activeTab === 'CallerDesk' ? 'text-[#cf3833]' : 'text-neutral-500 hover:text-neutral-700'}`}
        >
          CallerDesk
          {activeTab === 'CallerDesk' && <div className="absolute bottom-[-1px] left-0 right-0 h-[3px] bg-[#cf3833]"></div>}
        </button>
        <button
          onClick={() => setActiveTab('IvrWale')}
          className={`pb-1 text-[15px] font-semibold transition-colors relative ${activeTab === 'IvrWale' ? 'text-[#cf3833]' : 'text-neutral-500 hover:text-neutral-700'}`}
        >
          IvrWale
          {activeTab === 'IvrWale' && <div className="absolute bottom-[-1px] left-0 right-0 h-[3px] bg-[#cf3833]"></div>}
        </button>
      </div>

      <div className="mb-3">
        <h3 className="text-[14px] font-medium text-[#466a87]">
          {showAll
            ? activeTab === 'CallerDesk'
              ? 'All missed calls from CallerDesk'
              : 'All missed calls from IvrWale'
            : activeTab === 'CallerDesk'
              ? 'Latest 5 missed calls from CallerDesk'
              : 'Latest 5 missed calls from IvrWale'}
        </h3>
      </div>

      <div className={`flex-1 flex flex-col${showAll ? ' min-h-0' : ''}`}>
        {loading ? (
          <div className="flex-1 flex flex-col justify-center items-center py-6">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#cf3833] mb-2"></div>
            <p className="text-sm text-neutral-500">Loading missed calls...</p>
          </div>
        ) : missedCalls.length > 0 ? (
          <div className={`space-y-2.5${showAll ? ' flex-1 min-h-0 overflow-y-auto pr-1' : ''}`}>
            {missedCalls.map((call) => {
              const timeInfo = formatCallTime(call.call_start_time);
              const displayName =
                call.leads?.full_name ||
                call.users?.name ||
                call.tata_agent_name ||
                call.caller_number ||
                'Unknown Caller';

              return (
                <div
                  key={call.id}
                  onClick={() => navigate(`/calls/${call.id}`)}
                  className="bg-[#faecec] p-3 rounded-xl border border-neutral-800 cursor-pointer hover:shadow-md transition-all duration-200 flex items-center justify-between group"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-[42px] h-[42px] rounded-full bg-[#d53e39] flex items-center justify-center shrink-0 shadow-sm">
                      <i className="fas fa-phone-slash text-white text-[15px]"></i>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold text-[#c83a34] text-[15px] truncate">{displayName}</span>
                      <span className="text-[#db5855] text-[13px] mt-0.5">
                        {timeInfo.date} {timeInfo.time}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 ml-4">
                    <span className="text-[#c83a34] text-[14px] font-semibold flex items-center gap-1.5 truncate max-w-[160px]">
                      <i className="fas fa-user text-[12px] mb-[1px]"></i>
                      Agent: {call.tata_agent_name || call.users?.name || 'Unassigned'}
                    </span>
                    <i className="fas fa-eye text-[#c83a34] text-[15px] group-hover:text-[#db5855] ml-1"></i>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 rounded-lg border border-neutral-200 bg-neutral-50">
            <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mb-3">
              <i className="fas fa-check-circle text-xl text-neutral-400"></i>
            </div>
            <p className="text-sm text-neutral-500">No missed calls found.</p>
          </div>
        )}
      </div>

      {!showAll && missedCalls.length > 0 && (
        <div className="mt-5 flex justify-end">
          <button
            onClick={() => navigate('/calls/missed')}
            className="flex items-center bg-[#346bb4] text-white px-5 py-2 rounded-lg text-[15px] font-semibold hover:bg-[#2b5894] transition-colors shadow-sm"
          >
            <i className="fas fa-arrow-right mr-2 text-[13px]"></i> Show More
          </button>
        </div>
      )}
      {showAll && totalCount > ORG_FULL_LIMIT && (
        <div className="mt-4 flex justify-end">
          <button
            onClick={() => navigate('/calls/missed')}
            className="text-[13px] font-semibold text-[#346bb4] hover:text-[#2b5894] transition-colors"
          >
            View all {totalCount} missed calls
          </button>
        </div>
      )}
    </div>
  );
}
