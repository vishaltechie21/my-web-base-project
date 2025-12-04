import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { formatCallTime } from '../../utils/timeFormat';

interface CallDetails {
  id: string;
  organization_id: string;
  lead_id: string | null;
  agent_id: string | null;
  smartflo_call_id: string;
  call_type: 'inbound' | 'outbound';
  caller_number: string;
  called_number: string | null;
  agent_number: string | null;
  call_status: string;
  call_duration: number;
  call_start_time: string;
  call_end_time: string | null;
  recording_url: string | null;
  call_outcome: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  leads?: {
    id: string;
    full_name: string;
    phone: string;
    email: string;
  };
  users?: {
    id: string;
    name: string;
    phone: string;
  };
}

export default function CallDetails() {
  const { callId } = useParams<{ callId: string }>();
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const [callDetails, setCallDetails] = useState<CallDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (callId && user) {
      void loadCallDetails();
    }
  }, [callId, user?.id, user?.role, user?.organization_id]);

  const loadCallDetails = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!callId) {
        setError('Call ID not provided');
        return;
      }

      if (!user) {
        setError('User not loaded');
        return;
      }

      // Determine organization scope
      const organizationId = user.organization_id || user.id;

      // Base query for this call within the organization
      let query = supabase
        .from('call_logs')
        .select(`
          *,
          leads!left(id, full_name, phone, email),
          users!call_logs_agent_id_fkey(id, name, phone)
        `)
        .eq('id', callId)
        .eq('organization_id', organizationId);

      // Role-based access:
      // - Organization: can see all calls for the org
      // - Manager: can see calls of agents under them
      // - Agent: can see only their own calls (by phone variants or agent_id)
      if (user.role === 'agent') {
        if (user.phone) {
          const normalizePhone = (phone?: string | null): string =>
            phone ? String(phone).replace(/\D/g, '') : '';
          const digits = normalizePhone(user.phone);
          if (digits) {
            const base = digits.length > 10 ? digits.slice(-10) : digits;
            const variants = new Set<string>([base, `0${base}`, `91${base}`]);
            const orParts: string[] = [];
            variants.forEach((v) => {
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
      } else if (user.role === 'manager') {
        const { data: teamAgents } = await supabase
          .from('users')
          .select('id, phone')
          .eq('parent_id', user.id)
          .eq('role', 'agent');

        if (teamAgents && teamAgents.length > 0) {
          const orParts: string[] = [];

          // Match explicit agent_ids
          teamAgents.forEach(agent => {
            orParts.push(`agent_id.eq.${agent.id as string}`);
          });

          // Match by each agent's phone variants
          const normalizePhone = (phone?: string | null): string =>
            phone ? String(phone).replace(/\D/g, '') : '';

          teamAgents.forEach(agent => {
            const digits = normalizePhone((agent as { phone?: string | null }).phone);
            if (!digits) return;
            const base = digits.length > 10 ? digits.slice(-10) : digits;
            const variants = new Set<string>([base, `0${base}`, `91${base}`]);
            variants.forEach(v => {
              orParts.push(`caller_number.ilike.%${v}%`);
              orParts.push(`called_number.ilike.%${v}%`);
            });
          });

          if (orParts.length > 0) {
            query = query.or(orParts.join(','));
          }
        } else {
          // No agents under this manager; effectively no calls
          query = query.eq('id', 'no-matching-calls-manager-no-agents');
        }
      }

      const { data, error } = await query.single();

      if (error) {
        console.error('Error loading call details:', error);
        setError('Failed to load call details');
        return;
      }

      if (!data) {
        setError('Call not found');
        return;
      }

      setCallDetails(data as CallDetails);
    } catch (err) {
      console.error('Error loading call details:', err);
      setError('Failed to load call details');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds: number): string => {
    if (seconds === 0) return '0s';
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }
    return `${remainingSeconds}s`;
  };

  const calculateActualDuration = (startTime: string, endTime: string | null): number => {
    if (!endTime) return 0;

    const start = new Date(startTime);
    const end = new Date(endTime);
    const diffInSeconds = Math.floor((end.getTime() - start.getTime()) / 1000);

    return Math.max(0, diffInSeconds);
  };

  const formatDateTime = (timestamp: string): string => {
    const { date, time } = formatCallTime(timestamp);
    return `${date} ${time}`;
  };

  const getStatusColor = (status: string): string => {
    switch (status.toLowerCase()) {
      case 'answered':
        return 'text-success';
      case 'missed':
        return 'text-error';
      case 'busy':
        return 'text-warning';
      case 'failed':
        return 'text-error';
      default:
        return 'text-neutral-600';
    }
  };

  const getStatusIcon = (status: string): string => {
    switch (status.toLowerCase()) {
      case 'answered':
        return 'fas fa-check-circle';
      case 'missed':
        return 'fas fa-times-circle';
      case 'busy':
        return 'fas fa-clock';
      case 'failed':
        return 'fas fa-exclamation-triangle';
      default:
        return 'fas fa-question-circle';
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i}>
                  <div className="h-4 bg-neutral-200 rounded w-1/4 mb-2"></div>
                  <div className="h-6 bg-neutral-200 rounded"></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !callDetails) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-error/10 border border-error/20 rounded-lg p-6">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error text-xl"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error mb-1">Error</h3>
              <p className="text-sm text-neutral-700">{error || 'Call details not found'}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <button
              onClick={() => navigate(-1)}
              className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-phone text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Call Details</h1>
              <p className="text-neutral-600 text-lg">
                Detailed information about call ID: {callDetails.smartflo_call_id}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Call Information Card */}
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6 mb-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-neutral-800">Call Information</h2>
          <div className={`flex items-center px-3 py-1 rounded-full ${getStatusColor(callDetails.call_status)}`}>
            <i className={`${getStatusIcon(callDetails.call_status)} mr-2`}></i>
            <span className="font-semibold capitalize">{callDetails.call_status}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Call Details */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-phone text-primary mr-2"></i>
                Caller Number
              </label>
              <p className="text-lg font-mono text-neutral-800">{callDetails.caller_number}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-phone-alt text-primary mr-2"></i>
                Called Number
              </label>
              <p className="text-lg font-mono text-neutral-800">{callDetails.called_number || 'N/A'}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-clock text-primary mr-2"></i>
                Call Duration
              </label>
              <p className="text-lg text-neutral-800">
                {formatDuration(callDetails.call_duration)}
                {callDetails.call_duration === 0 && callDetails.call_end_time && (
                  <span className="text-xs text-neutral-500 ml-2">
                    (no duration data from Tata Tele)
                  </span>
                )}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-calendar text-primary mr-2"></i>
                Call Type
              </label>
              <p className="text-lg text-neutral-800 capitalize">{callDetails.call_type}</p>
            </div>
          </div>

          {/* Timing Information */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-play text-primary mr-2"></i>
                Start Time
              </label>
              <p className="text-lg text-neutral-800">{formatDateTime(callDetails.call_start_time)}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-stop text-primary mr-2"></i>
                End Time
              </label>
              <p className="text-lg text-neutral-800">
                {callDetails.call_end_time ? formatDateTime(callDetails.call_end_time) : 'N/A'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-id-badge text-primary mr-2"></i>
                Smartflo Call ID
              </label>
              <p className="text-lg font-mono text-neutral-800">{callDetails.smartflo_call_id}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <i className="fas fa-microphone text-primary mr-2"></i>
                Recording
              </label>
              <div className="text-lg text-neutral-800">
                {callDetails.recording_url ? (
                  <div className="space-y-3">
                    {/* Embedded Audio Player */}
                    <audio
                      controls
                      src={callDetails.recording_url}
                      className="w-full max-w-md"
                      preload="metadata"
                    >
                      Your browser does not support the audio element.
                    </audio>
                  </div>
                ) : (
                  <span className="text-neutral-500 italic">No recording available</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lead Information */}
      {callDetails.leads && (
        <div className="bg-background-secondary rounded-lg shadow-lg border p-6 mb-6">
          <h2 className="text-2xl font-bold text-neutral-800 mb-6">
            <i className="fas fa-user text-primary mr-2"></i>
            Lead Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Full Name</label>
              <p className="text-lg text-neutral-800">{callDetails.leads.full_name}</p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Phone</label>
              <p className="text-lg font-mono text-neutral-800">{callDetails.leads.phone}</p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Email</label>
              <p className="text-lg text-neutral-800">{callDetails.leads.email}</p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Lead ID</label>
              <p className="text-lg font-mono text-neutral-800">{callDetails.leads.id}</p>
            </div>
          </div>
        </div>
      )}

      {/* Agent Information */}
      {callDetails.users && (
        <div className="bg-background-secondary rounded-lg shadow-lg border p-6 mb-6">
          <h2 className="text-2xl font-bold text-neutral-800 mb-6">
            <i className="fas fa-user-tie text-primary mr-2"></i>
            Agent Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Agent Name</label>
              <p className="text-lg text-neutral-800">{callDetails.users.name}</p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Agent Phone</label>
              <p className="text-lg font-mono text-neutral-800">{callDetails.users.phone}</p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Agent ID</label>
              <p className="text-lg font-mono text-neutral-800">{callDetails.users.id}</p>
            </div>
          </div>
        </div>
      )}

      {/* Call Outcome */}
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        <h2 className="text-2xl font-bold text-neutral-800 mb-6">
          <i className="fas fa-clipboard-check text-primary mr-2"></i>
          Call Outcome
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Outcome</label>
            <p className="text-lg text-neutral-800">{callDetails.call_outcome || 'Not specified'}</p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Notes</label>
            <p className="text-lg text-neutral-800">{callDetails.notes || 'No notes available'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
