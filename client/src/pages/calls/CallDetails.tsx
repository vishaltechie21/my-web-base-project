import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { formatDateTime } from '../../utils/timeFormat';
import { buildPhoneVariants } from '../../utils/phoneUtils';
import Swal from 'sweetalert2';
import {
  AlertTriangle,
  ArrowLeft,
  Phone,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  ArrowRight,
  Hash,
  MapPin,
  Play,
  PhoneOutgoing,
  Square,
  Bell,
  IdCard,
  Mic,
  User,
  Info,
  PhoneForwarded,
  HelpCircle,
  Loader2
} from 'lucide-react';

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
  description: string | null;
  created_at: string;
  updated_at: string;
  calling_platform?: 'tata_tele' | 'callerdesk' | null;
  tata_agent_name?: string | null;
  tata_agent_id?: string | null;
  tata_agent_number?: string | null;
  webhook_metadata?: {
    uuid?: string;
    call_to_number?: string;
    caller_id_number?: string;
    start_stamp?: string;
    answer_stamp?: string | null;
    end_stamp?: string | null;
    hangup_cause?: string;
    billsec?: number;
    digits_dialed?: string;
    direction?: string;
    duration?: number;
    answered_agent?: string | null;
    answered_agent_name?: string | null;
    answered_agent_number?: string | null;
    missed_agent?: string | null;
    call_flow?: string;
    broadcast_lead_fields?: string | null;
    recording_url?: string | null;
    call_status?: string;
    call_id?: string;
    outbound_sec?: number;
    agent_ring_time?: number;
    agent_transfer_ring_time?: number;
    billing_circle?: string;
    call_connected?: boolean;
    aws_call_recording_identifier?: string | null;
    customer_number_with_prefix?: string;
    campaign_name?: string | null;
    campaign_id?: string | null;
    customer_ring_time?: number;
    reason_key?: string | null;
  } | null;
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

interface AnsweredAgent {
  id?: string;
  name?: string;
  number?: string;
  agent_number?: string;
}


export default function CallDetails() {
  const { callId } = useParams<{ callId: string }>();
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const [callDetails, setCallDetails] = useState<CallDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [description, setDescription] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const loadCallDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      if (!callId) {
        setError('Call ID not provided');
        setLoading(false);
        return;
      }

      if (!user) {
        setError('User not loaded');
        setLoading(false);
        return;
      }

      // Determine organization scope
      const organizationId = user.organization_id || user.id;

      // First, fetch the call to verify it exists and belongs to the organization
      const { data: callData, error: callError } = await supabase
        .from('call_logs')
        .select(`
          *,
          leads!left(id, full_name, phone, email),
          users!call_logs_agent_id_fkey(id, name, phone)
        `)
        .eq('id', callId)
        .eq('organization_id', organizationId)
        .single();

      if (callError || !callData) {
        console.error('Error loading call details:', callError);
        setError('Call not found or you do not have permission to view it');
        setLoading(false);
        return;
      }

      // Verify role-based access permissions
      let hasAccess = false;

      if (user.role === 'organization') {
        // Organization can see all calls in their org
        hasAccess = true;
      } else if (user.role === 'other' && user.profile_type === 'trainer') {
        // Trainer can see all calls (since they are essentially an admin for calls)
        hasAccess = true;
      } else if (user.role === 'agent') {
        // Agent can see their own calls
        if (callData.agent_id === user.id) {
          hasAccess = true;
        } else if (user.phone) {
          // Check if call matches agent's phone variants
          const variants = buildPhoneVariants(user.phone);
          const callerMatch = variants.some(v =>
            callData.caller_number?.includes(v) ||
            callData.called_number?.includes(v)
          );
          if (callerMatch) {
            hasAccess = true;
          }
        }
      } else if (user.role === 'manager') {
        // Manager can see calls from agents under them
        if (callData.agent_id) {
          const { data: agentData } = await supabase
            .from('users')
            .select('id, parent_id')
            .eq('id', callData.agent_id)
            .eq('role', 'agent')
            .single();

          if (agentData && agentData.parent_id === user.id) {
            hasAccess = true;
          }
        }

        // Also check by phone variants if agent_id doesn't match
        if (!hasAccess) {
          const { data: teamAgents } = await supabase
            .from('users')
            .select('id, phone')
            .eq('parent_id', user.id)
            .eq('role', 'agent');

          if (teamAgents && teamAgents.length > 0) {
            for (const agent of teamAgents) {
              if (agent.phone) {
                const variants = buildPhoneVariants(agent.phone);
                const callerMatch = variants.some(v =>
                  callData.caller_number?.includes(v) ||
                  callData.called_number?.includes(v)
                );
                if (callerMatch) {
                  hasAccess = true;
                  break;
                }
              }
            }
          }
        }
      }

      if (!hasAccess) {
        setError('You do not have permission to view this call');
        setLoading(false);
        return;
      }

      let mappedUser = callData.users;

      // Attempt dynamic matching if agent_id isn't mapped but we have an agent name
      if (!mappedUser && callData.tata_agent_name) {
        const baseName = callData.tata_agent_name.replace(/-Extension/i, '').trim();
        if (baseName) {
          try {
            const { data: matchedUsers } = await supabase
              .from('users')
              .select('id, name, phone')
              .eq('organization_id', organizationId)
              .ilike('name', `%${baseName}%`)
              .limit(1);

            if (matchedUsers && matchedUsers.length > 0) {
              mappedUser = matchedUsers[0];
            }
          } catch (e) {
            console.error('Could not match agent dynamically by name:', e);
          }
        }
      }

      setCallDetails({ ...callData, users: mappedUser } as CallDetails);
      setDescription(callData.description || '');
    } catch (err) {
      console.error('Error loading call details:', err);
      setError('Failed to load call details');
    } finally {
      setLoading(false);
    }
  }, [callId, user]);

  // Effect to fetch description from timeline if not available
  useEffect(() => {
    const fetchDescriptionFromTimeline = async () => {
      if (!callDetails || !callDetails.lead_id || description || callDetails.description) return;
      if (callDetails.call_status !== 'answered' && callDetails.call_status !== 'completed') return;

      try {
        // Fetch timeline events for this lead after the call started
        const { data: events, error } = await supabase
          .from('timeline_events')
          .select('metadata, event_type, title, created_at')
          .eq('lead_id', callDetails.lead_id)
          .eq('title', 'Lead Updated') // Look specifically for Lead Updated events
          .gte('created_at', callDetails.created_at) // Occurred after call started
          .order('created_at', { ascending: true }) // Get the earliest one after the call
          .limit(5);

        if (error) {
          console.error('Error fetching timeline events:', error);
          return;
        }

        if (events && events.length > 0) {
          // Find first event with a new description
          for (const event of events) {
            const metadata = event.metadata as Record<string, unknown>;
            if (metadata && typeof metadata.new_description === 'string' && metadata.new_description) {
              console.log('Found description in timeline event:', metadata.new_description);
              setDescription(metadata.new_description);

              // Optional: You could auto-save this to the call log if desired, 
              // but user said "do't use another column", which might mean 
              // "don't rely on it being stored there yet, fetch and display it".
              // We'll just set the state for now so the user sees it in the edit box.
              break;
            }
          }
        }
      } catch (err) {
        console.error('Error in fetchDescriptionFromTimeline:', err);
      }
    };

    if (callDetails) {
      void fetchDescriptionFromTimeline();
    }
  }, [callDetails, description]);


  const getAnsweredAgentId = (
    value: string | null | undefined
  ): string => {
    if (!value) return 'N/A';

    try {
      const parsed: AnsweredAgent =
        typeof value === 'string' ? JSON.parse(value) : value;

      return parsed.id ?? 'N/A';
    } catch {
      return 'N/A';
    }
  };

  useEffect(() => {
    if (callId && user) {
      void loadCallDetails();
    } else if (!user) {
      setLoading(false);
    }
  }, [callId, user, loadCallDetails]);

  const formatDuration = (seconds: number, call?: CallDetails | null): string => {
    let effectiveSeconds = seconds;
    
    // If duration is 0 but we have start and end times, calculate it
    if (effectiveSeconds === 0 && call?.call_start_time && call?.call_end_time) {
      const start = new Date(call.call_start_time).getTime();
      const end = new Date(call.call_end_time).getTime();
      if (end > start) {
        effectiveSeconds = Math.floor((end - start) / 1000);
      }
    }

    if (effectiveSeconds === 0) return '0s';
    const minutes = Math.floor(effectiveSeconds / 60);
    const remainingSeconds = effectiveSeconds % 60;

    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }
    return `${remainingSeconds}s`;
  };

  // Helper function to check if a value is a placeholder variable
  const isPlaceholder = (value: unknown): boolean => {
    if (typeof value !== 'string') return false;
    return value.startsWith('$') && value.length > 1;
  };

  // Helper function to parse JSON strings safely
  const parseJsonSafely = (value: unknown): unknown => {
    if (typeof value === 'string') {
      // Check if it's a JSON string
      if ((value.startsWith('{') && value.endsWith('}')) || (value.startsWith('[') && value.endsWith(']'))) {
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }
      }
    }
    return value;
  };

  // Helper function to format billing circle object
  const formatBillingCircle = (value: unknown): string => {
    if (isPlaceholder(value)) return 'N/A';

    const parsed = parseJsonSafely(value);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      const circle = obj.circle;
      const operator = obj.operator;

      if (circle || operator) {
        const parts: string[] = [];
        if (circle) parts.push(`Circle: ${circle}`);
        if (operator) parts.push(`Operator: ${operator}`);
        return parts.join(', ') || 'N/A';
      }
      return 'N/A';
    }
    return typeof value === 'string' ? value : 'N/A';
  };

  // Helper function to format call flow array
  const formatCallFlow = (value: unknown): React.ReactNode => {
    if (isPlaceholder(value)) return <span className="text-neutral-500 italic">N/A</span>;

    const parsed = parseJsonSafely(value);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return (
        <div className="space-y-2">
          {parsed.map((item: unknown, index: number) => {
            if (typeof item === 'object' && item !== null) {
              const obj = item as Record<string, unknown>;
              const type = obj.type || 'Unknown';
              const time = obj.time ? new Date(Number(obj.time) * 1000).toLocaleString() : 'N/A';

              return (
                <div key={index} className="bg-neutral-50 p-3 rounded border border-neutral-200">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-neutral-800 capitalize">{String(type)}</span>
                    <span className="text-xs text-neutral-600">{time}</span>
                  </div>
                  <div className="text-xs text-neutral-700 space-y-1">
                    {Object.entries(obj).map(([key, val]) => {
                      if (key === 'type' || key === 'time') return null;
                      if (val === null || val === undefined) return null;
                      return (
                        <div key={key} className="flex">
                          <span className="font-medium mr-2 capitalize">{key.replace(/_/g, ' ')}:</span>
                          <span>{String(val)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            }
            return (
              <div key={index} className="text-sm text-neutral-800 bg-neutral-50 p-2 rounded">
                {String(item)}
              </div>
            );
          })}
        </div>
      );
    }
    return <span className="text-neutral-500 italic">N/A</span>;
  };

  // Helper function to safely render webhook metadata values
  // Handles cases where values might be objects instead of strings
  const renderWebhookValue = (value: unknown): string => {
    if (value === null || value === undefined) {
      return '';
    }
    if (isPlaceholder(value)) {
      return 'N/A';
    }

    // If value is a string that looks like an ISO timestamp, format it
    if (typeof value === 'string' && (
      /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(value) ||
      /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/.test(value)
    )) {
      try {
        return formatDateTime(value);
      } catch {
        return value;
      }
    }

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    if (typeof value === 'object') {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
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

  const renderStatusIcon = (status: string, className: string = 'w-4 h-4') => {
    switch (status.toLowerCase()) {
      case 'answered':
        return <CheckCircle2 className={`${className} text-success`} />
      case 'missed':
        return <XCircle className={`${className} text-error`} />
      case 'busy':
        return <Clock className={`${className} text-warning`} />
      case 'failed':
        return <AlertTriangle className={`${className} text-error`} />
      default:
        return <HelpCircle className={`${className} text-neutral-400`} />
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
              <AlertTriangle className="w-6 h-6 text-error" />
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
              className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer flex items-center"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <Phone className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Call Details</h1>
              <p className="text-neutral-600 text-lg">
                Detailed information about {callDetails.calling_platform === 'tata_tele' ? 'Smartflo Call ID' : 'Caller Desk ID'}: {callDetails.smartflo_call_id}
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
            <span className="mr-2">
              {renderStatusIcon(callDetails.call_status)}
            </span>
            <span className="font-semibold capitalize">{callDetails.call_status}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Call Details */}
          <div className="space-y-4">




            <div>

            </div>





            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1 flex items-center">
                <Phone className="w-4 h-4 text-primary mr-2" />
                Caller Number
              </label>
              <p className="text-lg font-mono text-neutral-800">
                {callDetails.call_type === 'outbound'
                  ? (callDetails.users?.phone || callDetails.tata_agent_number || callDetails.agent_number || callDetails.webhook_metadata?.answered_agent_number?.replace(/"/g, '') || 'N/A')
                  : (callDetails.leads?.phone || callDetails.caller_number)}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1 flex items-center">
                <PhoneForwarded className="w-4 h-4 text-primary mr-2" />
                Called Number
              </label>
              <p className="text-lg font-mono text-neutral-800">
                {callDetails.call_type === 'outbound'
                  ? (callDetails.leads?.phone || callDetails.caller_number || 'N/A')
                  : (callDetails.users?.phone || callDetails.tata_agent_number || callDetails.agent_number || callDetails.called_number || 'N/A')}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1 flex items-center">
                <Clock className="w-4 h-4 text-primary mr-2" />
                Call Duration
              </label>
              <p className="text-lg text-neutral-800">
                {formatDuration(callDetails.call_duration, callDetails)}
                {callDetails.call_duration === 0 && callDetails.call_end_time && (
                  <span className="text-xs text-neutral-500 ml-2">
                    (no duration data from Tata Tele)
                  </span>
                )}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1 flex items-center">
                <Calendar className="w-4 h-4 text-primary mr-2" />
                Call Type
              </label>
              <p className="text-lg text-neutral-800 capitalize">{callDetails.call_type}</p>
            </div>

            {callDetails.webhook_metadata?.outbound_sec !== undefined && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  <ArrowRight className="w-4 h-4 text-primary mr-2" />
                  Outbound Duration
                </label>
                <p className="text-lg text-neutral-800">{callDetails.webhook_metadata.outbound_sec}s</p>
              </div>
            )}

            {callDetails.webhook_metadata?.digits_dialed && !isPlaceholder(callDetails.webhook_metadata.digits_dialed) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  <Hash className="w-4 h-4 text-primary mr-2" />
                  Digits Dialed
                </label>
                <p className="text-lg font-mono text-neutral-800">{renderWebhookValue(callDetails.webhook_metadata.digits_dialed)}</p>
              </div>
            )}

            {callDetails.webhook_metadata?.customer_number_with_prefix && !isPlaceholder(callDetails.webhook_metadata.customer_number_with_prefix) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  <Phone className="w-4 h-4 text-primary mr-2" />
                  Customer Number
                </label>
                <p className="text-lg font-mono text-neutral-800">{renderWebhookValue(callDetails.webhook_metadata.customer_number_with_prefix)}</p>
              </div>
            )}

            {callDetails.webhook_metadata?.billing_circle && !isPlaceholder(callDetails.webhook_metadata.billing_circle) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  <MapPin className="w-4 h-4 text-primary mr-2" />
                  Billing Circle
                </label>
                <p className="text-lg text-neutral-800">{formatBillingCircle(callDetails.webhook_metadata.billing_circle)}</p>
              </div>
            )}
          </div>

          {/* Timing Information */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <Play className="w-4 h-4 text-primary mr-2" />
                Start Time
              </label>
              <p className="text-lg text-neutral-800">{formatDateTime(callDetails.call_start_time)}</p>
            </div>

            {callDetails.webhook_metadata?.answer_stamp && !isPlaceholder(callDetails.webhook_metadata.answer_stamp) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  <PhoneOutgoing className="w-4 h-4 text-primary mr-2" />
                  Answer Time
                </label>
                <p className="text-lg text-neutral-800">{renderWebhookValue(callDetails.webhook_metadata.answer_stamp)}</p>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                <Square className="w-4 h-4 text-primary mr-2" />
                End Time
              </label>
              <p className="text-lg text-neutral-800">
                {callDetails.call_end_time ? formatDateTime(callDetails.call_end_time) : 'N/A'}
              </p>
            </div>

            {callDetails.webhook_metadata?.agent_ring_time !== undefined && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  <Bell className="w-4 h-4 text-primary mr-2" />
                  Agent Ring Time
                </label>
                <p className="text-lg text-neutral-800">{callDetails.webhook_metadata.agent_ring_time}s</p>
              </div>
            )}

            {callDetails.webhook_metadata?.customer_ring_time !== undefined && !isPlaceholder(callDetails.webhook_metadata.customer_ring_time) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  <Bell className="w-4 h-4 text-primary mr-2" />
                  Customer Ring Time
                </label>
                <p className="text-lg text-neutral-800">{callDetails.webhook_metadata.customer_ring_time}s</p>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1 flex items-center">
                <IdCard className="w-4 h-4 text-primary mr-2" />
                {callDetails?.calling_platform === 'tata_tele' ? 'Smartflo Call ID' : 'Caller Desk ID'}
              </label>
              <p className="text-lg font-mono text-neutral-800">{callDetails?.smartflo_call_id}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1 flex items-center">
                <Mic className="w-4 h-4 text-primary mr-2" />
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
      {(callDetails.leads || callDetails.webhook_metadata?.campaign_name || callDetails.webhook_metadata?.campaign_id || callDetails.webhook_metadata?.broadcast_lead_fields) && (
        <div className="bg-background-secondary rounded-lg shadow-lg border p-6 mb-6">
          <h2 className="text-2xl font-bold text-neutral-800 mb-6 flex items-center">
            <User className="w-6 h-6 text-primary mr-2" />
            Lead Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {callDetails.leads && (
              <>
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
              </>
            )}
            {callDetails.webhook_metadata?.campaign_name && !isPlaceholder(callDetails.webhook_metadata.campaign_name) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">Campaign Name</label>
                <p className="text-lg text-neutral-800">{renderWebhookValue(callDetails.webhook_metadata.campaign_name)}</p>
              </div>
            )}
            {callDetails.webhook_metadata?.campaign_id && !isPlaceholder(callDetails.webhook_metadata.campaign_id) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">Campaign ID</label>
                <p className="text-lg font-mono text-neutral-800">{renderWebhookValue(callDetails.webhook_metadata.campaign_id)}</p>
              </div>
            )}
            {callDetails.webhook_metadata?.broadcast_lead_fields && !isPlaceholder(callDetails.webhook_metadata.broadcast_lead_fields) && (
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-neutral-700 mb-1">Broadcast Lead Fields</label>
                <p className="text-lg text-neutral-800 break-all">{renderWebhookValue(callDetails.webhook_metadata.broadcast_lead_fields)}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Agent Information */}
      {(callDetails.users || callDetails.tata_agent_name || callDetails.agent_number || callDetails.agent_id || callDetails.webhook_metadata?.answered_agent || callDetails.webhook_metadata?.missed_agent) && (
        <div className="bg-background-secondary rounded-lg shadow-lg border p-6 mb-6">
          <h2 className="text-2xl font-bold text-neutral-800 mb-6">
            <i className="fas fa-user-tie text-primary mr-2"></i>
            Agent Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Agent Name</label>
              <p className="text-lg text-neutral-800">
                {(() => {
                  // Try to get agent name from various sources
                  if (callDetails.users?.name) return callDetails.users.name;
                  if (callDetails.tata_agent_name) return callDetails.tata_agent_name;
                  if (callDetails.webhook_metadata?.answered_agent_name && !isPlaceholder(callDetails.webhook_metadata.answered_agent_name)) {
                    const parsed = parseJsonSafely(callDetails.webhook_metadata.answered_agent_name);
                    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
                      const obj = parsed as Record<string, unknown>;
                      return obj.agent_name ? String(obj.agent_name).replace(/\+/g, ' ') : String(callDetails.webhook_metadata.answered_agent_name).replace(/\+/g, ' ');
                    }
                    return String(callDetails.webhook_metadata.answered_agent_name).replace(/\+/g, ' ');
                  }
                  return 'Unknown';
                })()}
              </p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Agent Phone</label>
              <p className="text-lg font-mono text-neutral-800">
                {callDetails.users?.phone || callDetails.tata_agent_number ||
                  (callDetails.webhook_metadata?.answered_agent_number && !isPlaceholder(callDetails.webhook_metadata.answered_agent_number)
                    ? renderWebhookValue(callDetails.webhook_metadata.answered_agent_number)
                    : 'N/A')}
              </p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Agent ID</label>
              <p className="text-lg font-mono text-neutral-800">
                {callDetails.users?.id || callDetails.agent_id || getAnsweredAgentId(callDetails.webhook_metadata?.answered_agent) || 'N/A'}
              </p>
            </div>
            {callDetails.webhook_metadata?.missed_agent && !isPlaceholder(callDetails.webhook_metadata.missed_agent) && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">Missed Agent</label>
                <p className="text-lg font-mono text-neutral-800 text-warning">{renderWebhookValue(callDetails.webhook_metadata.missed_agent)}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Call Outcome */}
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6 mb-6">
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
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Call Status</label>
            <p className="text-lg capitalize text-neutral-800">{callDetails.call_status}</p>
          </div>

          {callDetails.webhook_metadata?.hangup_cause && !isPlaceholder(callDetails.webhook_metadata.hangup_cause) && (
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Hangup Cause</label>
              <p className="text-lg text-neutral-800">{renderWebhookValue(callDetails.webhook_metadata.hangup_cause)}</p>
            </div>
          )}

          {callDetails.webhook_metadata?.call_connected !== undefined && (
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Call Connected</label>
              <p className="text-lg text-neutral-800">
                {callDetails.webhook_metadata.call_connected ? (
                  <span className="text-success font-semibold">Yes</span>
                ) : (
                  <span className="text-error font-semibold">No</span>
                )}
              </p>
            </div>
          )}

          {callDetails.webhook_metadata?.billsec !== undefined && (
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Talk Time (Billable)</label>
              <p className="text-lg text-neutral-800">{callDetails.webhook_metadata.billsec} sec</p>
            </div>
          )}

          {callDetails.webhook_metadata?.reason_key && !isPlaceholder(callDetails.webhook_metadata.reason_key) && (
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Reason</label>
              <p className="text-lg text-neutral-800">{renderWebhookValue(callDetails.webhook_metadata.reason_key)}</p>
            </div>
          )}

          <div className="md:col-span-2">
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Notes</label>
            <p className="text-lg text-neutral-800">{callDetails.notes || 'No notes available'}</p>
          </div>

          {callDetails.webhook_metadata?.aws_call_recording_identifier && !isPlaceholder(callDetails.webhook_metadata.aws_call_recording_identifier) && (
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-neutral-700 mb-1">AWS Recording Identifier</label>
              <p className="text-lg font-mono text-neutral-800 break-all">{renderWebhookValue(callDetails.webhook_metadata.aws_call_recording_identifier)}</p>
            </div>
          )}

          {callDetails.webhook_metadata?.call_flow && !isPlaceholder(callDetails.webhook_metadata.call_flow) && (
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-neutral-700 mb-1">Call Flow</label>
              <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200 max-h-96 overflow-y-auto">
                {formatCallFlow(callDetails.webhook_metadata.call_flow)}
              </div>
            </div>
          )}
        </div>
      </div>


      {/* Call Description */}
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6 mb-6">
        <h2 className="text-2xl font-bold text-neutral-800 mb-6 flex items-center justify-between">
          <div className="flex items-center">
            <i className="fas fa-edit text-primary mr-2"></i>
            Call Description
          </div>
          {callDetails.description !== description && (
            <button
              onClick={async () => {
                try {
                  setIsSaving(true);
                  const { error: updateError } = await supabase
                    .from('call_logs')
                    .update({ description })
                    .eq('id', callId);

                  if (updateError) throw updateError;

                  setCallDetails(prev => prev ? { ...prev, description } : null);
                  Swal.fire({
                    icon: 'success',
                    title: 'Saved!',
                    text: 'Call description has been updated successfully.',
                    toast: true,
                    position: 'top-end',
                    showConfirmButton: false,
                    timer: 3000,
                    timerProgressBar: true,
                  });
                } catch (err) {
                  console.error('Error saving description:', err);
                  Swal.fire({
                    icon: 'error',
                    title: 'Error',
                    text: 'Failed to save description. Please try again.',
                  });
                } finally {
                  setIsSaving(false);
                }
              }}
              disabled={isSaving}
              className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors text-sm font-semibold flex items-center cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Saving...
                </>
              ) : (
                <>
                  <i className="fas fa-save mr-2"></i>
                  Save Description
                </>
              )}
            </button>
          )}
        </h2>

        <div className="space-y-4">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Enter detailed call description..."
            className="w-full h-40 p-4 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent resize-none text-neutral-800 bg-white"
          />
        </div>
      </div>

      {/* Raw Webhook JSON for Verification */}
      {/* comment by anish */}
      {/* {callDetails.webhook_metadata && (
        <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
          <details className="group">
            <summary className="cursor-pointer text-lg font-semibold text-neutral-700 hover:text-primary transition-colors flex items-center">
              <i className="fas fa-code text-primary mr-2"></i>
              View Raw Webhook JSON (Verification)
              <i className="fas fa-chevron-down ml-2 group-open:rotate-180 transition-transform"></i>
            </summary>
            <div className="mt-4 bg-neutral-50 rounded-lg p-4 border border-neutral-200">
              <pre className="text-xs font-mono text-neutral-700 overflow-x-auto">
                {JSON.stringify(callDetails.webhook_metadata, null, 2)}
              </pre>
            </div>
          </details>
        </div>
      )} */}
    </div>
  );
}

