import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';
import { formatCallTime } from '../utils/timeFormat';
import { API_BASE_URL, getAuthHeaders } from '../api';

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

const PREVIEW_LIMIT = 7;
const ORG_FULL_LIMIT = 500;

interface MissedCallNotificationsProps {
  /** When true, loads all org missed calls (scrollable) instead of the latest 7 preview. */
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

      try {
        const params: Record<string, string> = {
          status: 'missed',
          page: '1',
          limit: String(showAll ? ORG_FULL_LIMIT : PREVIEW_LIMIT),
          sortField: 'call_start_time',
          sortOrder: 'desc'
        };

        if (activeTab === 'CallerDesk') {
          params.platform = 'callerdesk';
        } else if (activeTab === 'IvrWale') {
          params.platform = 'ivrwale';
        }

        const qs = new URLSearchParams(params).toString();
        const response = await fetch(`${API_BASE_URL}/api/call-logs?${qs}`, {
          headers: getAuthHeaders()
        });

        if (!response.ok) {
          throw new Error('Failed to fetch missed calls');
        }

        const result = await response.json();
        const rawLogs = result.data || [];

        setMissedCalls(rawLogs as MissedCall[]);
        if (result.count !== undefined) {
          setTotalCount(result.count);
        }
      } catch (err) {
        console.error('Error fetching missed calls:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMissedCalls();
  }, [user, activeTab, showAll]);


  return (
    <div className="bg-white rounded-lg border border-black p-4 shadow-sm h-full flex flex-col min-w-0">

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[20px] font-bold text-[#1e3a5f] flex items-center">
          <i className="fas fa-phone-slash text-[#cf3833] mr-2"></i>
          Missed Calls
        </h2>
        <span className="text-[12px] font-medium text-neutral-400">{totalCount} missed</span>
      </div>

      {/* Tabs */}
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

      {/* Sub Header */}
      <div className="mb-3">
        <h3 className="text-[14px] font-medium text-[#466a87]">
          {showAll
            ? activeTab === 'CallerDesk'
              ? 'All missed calls from CallerDesk'
              : 'All missed calls from IvrWale'
            : activeTab === 'CallerDesk'
              ? 'Latest 7 missed calls from CallerDesk'
              : 'Latest 7 missed calls from IvrWale'}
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
              const displayName = call.leads?.full_name || call.users?.name || call.tata_agent_name || call.caller_number || 'Unknown Caller';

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
                      <span className="text-[#db5855] text-[13px] mt-0.5">{timeInfo.date} {timeInfo.time}</span>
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
