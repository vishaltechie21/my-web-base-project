import { useState, useEffect, useCallback } from 'react';
import type { MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { tataTeleAPI } from '@crm/calls/api/tata-tele-api';
import { formatDateTime } from '@crm/calls/utils/timeFormat';
import Loader from '@shared/components/Loader';
import { CallLogService, type CallLog } from '@crm/calls/api/callLogService';

type CallStatus = 'initiated' | 'ringing' | 'answered' | 'completed' | 'failed' | 'busy' | 'no_answer' | 'missed';
type CallOutcome = 'interested' | 'not_interested' | 'callback_requested' | 'wrong_number' | 'no_response' | 'other' | null;

const toCallStatus = (status: string): CallStatus => {
  const knownStatuses: CallStatus[] = ['initiated', 'ringing', 'answered', 'completed', 'failed', 'busy', 'no_answer', 'missed'];
  return knownStatuses.includes(status as CallStatus) ? status as CallStatus : 'initiated';
};

const toCallOutcome = (outcome: string | null): CallOutcome => {
  const knownOutcomes: Exclude<CallOutcome, null>[] = ['interested', 'not_interested', 'callback_requested', 'wrong_number', 'no_response', 'other'];
  return outcome && knownOutcomes.includes(outcome as Exclude<CallOutcome, null>) ? outcome as CallOutcome : null;
};

/** Strips a phone string to digits only for comparison. */
const normalizePhoneNumber = (phone: string | null | undefined): string => {
  return (phone || '').replace(/\D/g, '');
};

interface CallHistoryProps {
  leadId: string;
  leadPhone?: string | null;
  leadMobile?: string | null;
  className?: string;
}

export default function CallHistory({ leadId, className = '' }: CallHistoryProps) {
  const { loading: profileLoading } = useProfile();
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playingRecordingId, setPlayingRecordingId] = useState<string | null>(null);
  const navigate = useNavigate();

  const handlePlayRecording = (event: MouseEvent<HTMLButtonElement>, callId: string) => {
    event.stopPropagation();
    setPlayingRecordingId(playingRecordingId === callId ? null : callId);
  };

  const loadCallHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch calls strictly matching this leadId
      const result = await CallLogService.listCallLogs({ leadId });

      // Secondary guard: strictly filter by lead_id === leadId
      const leadCalls = (result.data || []).filter(call => call.lead_id === leadId);

      // Filter out call logs with invalid or matching caller/called numbers
      const validCalls = leadCalls.filter(call => {
        const callerClean = normalizePhoneNumber(call.caller_number);
        const calledClean = normalizePhoneNumber(call.called_number);
        // Both must be valid 10+ digit numbers and different from each other
        return callerClean.length >= 10 && calledClean.length >= 10 && callerClean !== calledClean;
      });

      setCallLogs(validCalls);
    } catch (err) {
      console.error('Error loading call history:', err);
      setError('Failed to load call history');
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    if (profileLoading) {
      return;
    }
    loadCallHistory();
  }, [profileLoading, loadCallHistory]);

  const handleViewCallDetails = (call: CallLog) => {
    navigate(`/calls/${call.id}`);
  };

  const handleCardClick = (call: CallLog) => {
    handleViewCallDetails(call);
  };

  const getCallStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return 'fas fa-check-circle text-success';
      case 'answered':
        return 'fas fa-phone text-success';
      case 'initiated':
        return 'fas fa-clock text-info';
      case 'ringing':
        return 'fas fa-phone-volume text-warning';
      case 'missed':
        return 'fas fa-phone-slash text-error';
      case 'no_answer':
        return 'fas fa-times-circle text-error';
      case 'failed':
        return 'fas fa-exclamation-triangle text-error';
      case 'busy':
        return 'fas fa-phone-slash text-warning';
      default:
        return 'fas fa-question-circle text-neutral-500';
    }
  };

  const getCallTypeIcon = (type: string) => {
    return type === 'inbound' ? 'fas fa-phone-volume' : 'fas fa-phone';
  };

  if (loading) {
    return <Loader embedded label="Loading call data..." />
  }

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-neutral-800">Call History</h3>
        <span className="text-sm text-neutral-500">{callLogs.length} calls</span>
      </div>

      {error && (
        <div className="text-sm text-error bg-error-light p-3 rounded">
          <i className="fas fa-exclamation-triangle mr-2"></i>
          {error}
        </div>
      )}

      {callLogs.length === 0 ? (
        <div className="text-center py-8 text-neutral-500">
          <i className="fas fa-phone-slash text-3xl mb-2"></i>
          <p>No call history for this lead</p>
        </div>
      ) : (
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-2">
          {callLogs.map((call) => (
            <div
              key={call.id}
              role="button"
              tabIndex={0}
              onClick={() => handleCardClick(call)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  handleCardClick(call);
                }
              }}
              className="bg-white border border-neutral-200 rounded-lg p-4 hover:shadow-md transition-shadow duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center">
                  <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center mr-3">
                    <i className={`${getCallTypeIcon(call.call_type)} text-white text-sm`}></i>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-neutral-900 capitalize">
                      {call.call_type} Call
                    </div>
                    <div className="text-xs text-neutral-500">
                      {call.call_start_time ? formatDateTime(call.call_start_time) : 'Unknown time'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${tataTeleAPI.getCallStatusColor(toCallStatus(call.call_status))}`}>
                    <i className={`${getCallStatusIcon(call.call_status)} mr-1`}></i>
                    {call.call_status}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm mt-2">
                <div className="flex items-center">
                  <span className="text-neutral-500">Duration:</span>
                  <span className="ml-1 font-medium">{tataTeleAPI.formatCallDuration(call.call_duration ?? 0)}</span>
                </div>
                <div className="flex items-center">
                  <span className="text-neutral-500">Phone:</span>
                  <span className="ml-1 font-medium truncate max-w-[120px]">
                    {call.caller_number || 'Unknown'}
                  </span>
                </div>
              </div>

              {call.call_outcome && (
                <div className="mt-2 flex items-center">
                  <span className="text-neutral-500 text-sm">Outcome:</span>
                  <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${tataTeleAPI.getCallOutcomeColor(toCallOutcome(call.call_outcome))}`}>
                    {call.call_outcome}
                  </span>
                </div>
              )}

              {call.notes && (
                <div className="mt-2">
                  <span className="text-neutral-500 text-sm">Notes:</span>
                  <p className="text-sm text-neutral-700 mt-1 line-clamp-2">{call.notes}</p>
                </div>
              )}

              {call.recording_url && (
                <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={(e) => handlePlayRecording(e, call.id)}
                    className="inline-flex items-center text-primary hover:text-primary-dark text-sm font-medium"
                  >
                    <i className={`fas ${playingRecordingId === call.id ? 'fa-pause' : 'fa-play'} mr-1`}></i>
                    {playingRecordingId === call.id ? 'Pause' : 'Play Recording'}
                  </button>
                  {playingRecordingId === call.id && (
                    <div className="mt-2">
                      <audio
                        controls
                        autoPlay
                        className="w-full h-10"
                        onEnded={() => setPlayingRecordingId(null)}
                      >
                        <source src={call.recording_url} type="audio/mpeg" />
                        <source src={call.recording_url} type="audio/wav" />
                        Your browser does not support the audio element.
                      </audio>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
