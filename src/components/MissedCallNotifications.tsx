import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../supabase/lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { formatDateTime } from '../utils/timeFormat';
import { buildPhoneVariants } from '../utils/phoneUtils';

interface MissedCallNotification {
  id: string;
  caller_number: string;
  call_time: string;
  call_id: string;
  lead_name?: string;
  agent_name?: string;
  tata_agent_name?: string;
}

export default function MissedCallNotifications() {
  const { data: user } = useProfile();
  const navigate = useNavigate();
  const [missedCalls, setMissedCalls] = useState<MissedCallNotification[]>([]);
  const [loading, setLoading] = useState(true);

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
          leads!left(full_name),
          agent:users!call_logs_agent_id_fkey(name)
        `)
        .eq('organization_id', orgId)
        .in('call_status', ['missed', 'no_answer'])
        .order('call_start_time', { ascending: false });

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
          tata_agent_name: call.tata_agent_name
        };
      }) || []);
    } catch (err) {
      console.error('Error loading missed calls:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user?.id) {
      loadMissedCalls();
    }
  }, [user?.id, loadMissedCalls]);

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-lg border p-4">
        <div className="animate-pulse">
          <div className="h-4 bg-neutral-200 rounded w-1/3 mb-3"></div>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-neutral-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const handleShowMore = () => {
    navigate('/calls/missed');
  };

  return (
    <div className="bg-white rounded-lg shadow-lg border p-4">
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-semibold text-neutral-800 flex items-center">
            <i className="fas fa-phone-slash text-error mr-2"></i>
            Missed Calls
          </h3>
          <span className="text-sm text-neutral-500">{missedCalls.length} missed</span>
        </div>
        <p className="text-sm text-neutral-600">Latest 5 missed calls</p>
      </div>

      {missedCalls.length === 0 ? (
        <div className="text-center py-8 text-neutral-500">
          <i className="fas fa-check-circle text-3xl mb-2 text-success"></i>
          <p>No missed calls</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-3">
            {missedCalls.map((call) => (
              <div key={call.id} className="flex items-center justify-between p-3 bg-error-light rounded-lg border border-error-light">
                <div className="flex items-center flex-1">
                  <div className="w-10 h-10 bg-error rounded-full flex items-center justify-center mr-3">
                    <i className="fas fa-phone-slash text-white text-sm"></i>
                  </div>
                  <div className="flex-1 mr-3">
                    <div className="text-sm font-medium text-error-dark">
                      {call.lead_name || call.caller_number}
                    </div>
                    <div className="text-xs text-error mt-1">
                      {formatDateTime(call.call_time)}
                    </div>
                  </div>
                  {(call.agent_name || call.tata_agent_name) && (
                    <div className="text-sm text-error-dark flex items-center font-medium mr-3">
                      <i className="fas fa-user mr-1"></i>
                      Agent: {call.agent_name || call.tata_agent_name}
                    </div>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => {
                      // Navigate to call details page
                      navigate(`/calls/${call.id}`);
                    }}
                    className="text-error hover:text-error-dark text-sm cursor-pointer"
                  >
                    <i className="fas fa-eye"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>
          {missedCalls.length > 0 && (
            <div className="flex justify-end pt-2">
              <button
                onClick={handleShowMore}
                className="flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium shadow-sm"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Show More
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}