import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { formatDateTime } from '../utils/timeFormat';
import { buildPhoneVariants } from '../utils/phoneUtils';
import {
  PhoneOff,
  CheckCircle2,
  User,
  Eye,
  ArrowRight
} from 'lucide-react';

interface MissedCallNotification {
  id: string;
  caller_number: string;
  call_time: string;
  call_id: string;
  lead_name?: string;
  agent_name?: string;
  tata_agent_name?: string;
  calling_platform?: string;
}

export default function MissedCallNotifications() {
  const { data: user } = useProfile();
  const navigate = useNavigate();
  const [missedCalls, setMissedCalls] = useState<MissedCallNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'tata_tele' | 'callerdesk'>('all');

  const loadMissedCalls = useCallback(async () => {
    try {
      setLoading(true);

      // Determine the organization ID based on user role
      let orgId: string | undefined;
      if (user?.role === 'organization') {
        orgId = user.id;
      } else if (user?.organization_id) {
        orgId = user.organization_id;
      }

      // If no organization ID found, show empty state
      if (!orgId) {
        setLoading(false);
        setMissedCalls([]);
        return;
      }

      // Base query: latest missed/no_answer calls in this organization
      let query = supabase
        .from('call_logs')
        .select(`
          id,
          caller_number,
          call_start_time,
          smartflo_call_id,
          tata_agent_name,
          calling_platform,
          leads!left(full_name),
          agent:users!call_logs_agent_id_fkey(name)
        `)
        .eq('organization_id', orgId)
        .in('call_status', ['missed', 'no_answer'])
        .order('call_start_time', { ascending: false });

      if (activeTab !== 'all') {
        query = query.eq('calling_platform', activeTab);
      }

      // Role-based visibility:
      // - Organization: last 5 org-wide missed calls
      // - Manager: last 5 missed calls for their agents
      // - Agent: last 5 missed calls of their own
      if (user?.role === 'agent') {
        if (user.phone) {
          const variants = buildPhoneVariants(user.phone);
          if (variants.length > 0) {
            const orParts: string[] = [];
            variants.forEach(v => {
              orParts.push(`caller_number.ilike.%${v}%`);
              orParts.push(`called_number.ilike.%${v}%`);
            });
            orParts.push(`agent_id.eq.${user.id}`);
            query = query.or(orParts.join(','));
          } else {
            query = query.eq('agent_id', user.id);
          }
        } else {
          query = query.eq('agent_id', user.id);
        }
      } else if (user?.role === 'manager') {
        const { data: teamAgents } = await supabase
          .from('users')
          .select('id, phone')
          .eq('parent_id', user.id)
          .eq('role', 'agent');

        if (teamAgents && teamAgents.length > 0) {
          const orParts: string[] = [];

          teamAgents.forEach(agent => {
            orParts.push(`agent_id.eq.${agent.id as string}`);
          });

          teamAgents.forEach(agent => {
            const variants = buildPhoneVariants((agent as { phone?: string | null }).phone);
            variants.forEach(v => {
              orParts.push(`caller_number.ilike.%${v}%`);
              orParts.push(`called_number.ilike.%${v}%`);
            });
          });

          if (orParts.length > 0) {
            query = query.or(orParts.join(','));
          }
        } else {
          query = query.eq('id', 'no-matching-missed-calls-manager-no-agents');
        }
      }

      const { data, error } = await query.limit(5);

      if (error) {
        console.error('Error loading missed calls:', error);
        return;
      }

      setMissedCalls(data?.map(call => {
        const leads = call.leads as { full_name?: string } | null;
        const agent = call.agent as { name?: string } | null;
        return {
          id: call.id,
          caller_number: call.caller_number || 'Unknown',
          call_time: call.call_start_time || '',
          call_id: call.smartflo_call_id,
          lead_name: leads?.full_name,
          agent_name: agent?.name,
          tata_agent_name: call.tata_agent_name,
          calling_platform: call.calling_platform
        };
      }) || []);
    } catch (err) {
      console.error('Error loading missed calls:', err);
    } finally {
      setLoading(false);
    }
  }, [user, activeTab]);

  useEffect(() => {
    if (user?.id) {
      loadMissedCalls();
    }
  }, [user?.id, loadMissedCalls]);

  const handleShowMore = () => {
    navigate('/calls/missed');
  };

  return (
    <div className="rounded-[24px] border border-[#d8ead9] bg-[linear-gradient(180deg,_rgba(247,252,248,0.98),_rgba(255,255,255,0.96))] p-5 shadow-[0_18px_40px_rgba(15,23,42,0.08)]">
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-semibold text-neutral-800 flex items-center">
            <span className="mr-2 flex h-9 w-9 items-center justify-center rounded-2xl border border-[#cfe8d1] bg-[#edf9ef] text-success shadow-sm">
              <PhoneOff className="w-4 h-4" />
            </span>
            Missed Calls
          </h3>
          {loading ? (
            <div className="h-4 bg-neutral-200 rounded w-16 animate-pulse"></div>
          ) : (
            <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">{missedCalls.length} missed</span>
          )}
        </div>

        <div className="mt-2 mb-4 border-b border-[#dbe7dc]">
          <nav className="-mb-px flex space-x-6" aria-label="Tabs">
            <button
              onClick={() => setActiveTab('all')}
              className={`${activeTab === 'all'
                ? 'border-success text-success'
                : 'border-transparent text-neutral-500 hover:text-success hover:border-success/30'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm transition-all duration-200`}
            >
              All
            </button>
            {/* <button
              onClick={() => setActiveTab('tata_tele')}
              className={`${activeTab === 'tata_tele'
                ? 'border-error text-error'
                : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm transition-all duration-200`}
            >
              Tata Tele
            </button> */}
            <button
              onClick={() => setActiveTab('callerdesk')}
              className={`${activeTab === 'callerdesk'
                ? 'border-success text-success'
                : 'border-transparent text-neutral-500 hover:text-success hover:border-success/30'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm transition-all duration-200`}
            >
              CallerDesk
            </button>
          </nav>
        </div>

        <p className="text-sm text-neutral-600">Latest 5 missed calls</p>
      </div>

      {loading ? (
        <div className="animate-pulse">
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-neutral-200 rounded-lg"></div>
            ))}
          </div>
        </div>
      ) : missedCalls.length === 0 ? (
        <div className="text-center py-8 text-neutral-500">
          <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-success" />
          <p>No missed calls</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-3">
            {missedCalls.map((call) => (
              <div key={call.id} className="flex items-center justify-between rounded-2xl border border-[#d7ead8] bg-white px-4 py-3 shadow-sm transition-colors duration-200 hover:bg-[#f7fcf8]">
                <div className="flex items-center flex-1">
                  <div className="mr-3 flex h-10 w-10 items-center justify-center rounded-full bg-success text-white shadow-sm">
                    <PhoneOff className="w-4 h-4 text-white" />
                  </div>
                  <div className="flex-1 mr-3">
                    <div className="text-sm font-semibold text-neutral-900">
                      {call.lead_name || call.caller_number}
                    </div>
                    <div className="mt-1 text-xs text-success">
                      {formatDateTime(call.call_time)}
                    </div>
                  </div>
                  {(call.agent_name || call.tata_agent_name) && (
                    <div className="mr-3 flex items-center text-sm font-medium text-neutral-600">
                      <User className="w-3 h-3 mr-1 text-success" />
                      <span className="truncate max-w-[120px]" title={call.agent_name || call.tata_agent_name}>
                        Agent: {call.agent_name || call.tata_agent_name}
                      </span>
                      {/* {call.calling_platform && (
                        <span className={`ml-2 text-xs px-2 py-0.5 rounded-full font-semibold ${call.calling_platform === 'tata_tele'
                            ? 'bg-primary/10 text-primary-dark border border-primary/20'
                            : call.calling_platform === 'callerdesk'
                              ? 'bg-purple-100 text-purple-800 border border-purple-200'
                              : 'bg-neutral-100 text-neutral-800 border border-neutral-200'
                          }`}>
                          {call.calling_platform === 'tata_tele' ? 'Tata Tele' : call.calling_platform === 'callerdesk' ? 'CallerDesk' : call.calling_platform}
                        </span>
                      )} */}
                    </div>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => {
                      // Navigate to call details page
                      navigate(`/calls/${call.id}`);
                    }}
                    className="cursor-pointer text-success transition-colors hover:text-success-dark text-sm"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          {missedCalls.length > 0 && (
            <div className="flex justify-end pt-2">
              <button
                onClick={handleShowMore}
                className="flex items-center rounded-full bg-success px-4 py-2 font-medium text-white shadow-sm transition-colors duration-200 hover:bg-success-dark"
              >
                <ArrowRight className="w-4 h-4 mr-2" />
                Show More
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

