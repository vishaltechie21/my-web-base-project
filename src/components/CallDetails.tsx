import { useState } from 'react';
import type { TataTeleCallLog } from '../lib/tata-tele-api';
import { tataTeleAPI } from '../lib/tata-tele-api';
import CallOutcomeUpdate from './CallOutcomeUpdate';
import { formatDateTime } from '../utils/timeFormat';

interface CallDetailsProps {
  call: TataTeleCallLog;
  onClose: () => void;
  onUpdate: () => void;
}

export default function CallDetails({ call, onClose, onUpdate }: CallDetailsProps) {
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);

  const getCallStatusIcon = (status: TataTeleCallLog['call_status']) => {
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

  const getCallTypeIcon = (type: TataTeleCallLog['call_type']) => {
    return type === 'inbound' ? 'fas fa-phone-volume' : 'fas fa-phone';
  };

  return (
    <>
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between p-6 border-b border-neutral-200">
            <h3 className="text-xl font-bold text-neutral-800">Call Details</h3>
            <button
              onClick={onClose}
              className="text-neutral-400 hover:text-neutral-600 cursor-pointer text-xl"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
          
          <div className="p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Column - Basic Information */}
              <div className="space-y-6">
                <div>
                  <h4 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                    <i className="fas fa-info-circle text-primary mr-2"></i>
                    Call Information
                  </h4>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">Call Type</label>
                      <div className="flex items-center">
                        <i className={`${getCallTypeIcon(call.call_type)} text-primary mr-2`}></i>
                        <p className="text-sm text-neutral-900 capitalize">{call.call_type}</p>
                      </div>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">Phone Number</label>
                      <p className="text-sm text-neutral-900 font-mono">
                        {call.call_type === 'inbound' ? call.caller_number : call.called_number}
                      </p>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">Status</label>
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${tataTeleAPI.getCallStatusColor(call.call_status)}`}>
                        <i className={`${getCallStatusIcon(call.call_status)} mr-2`}></i>
                        {call.call_status}
                      </span>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">Duration</label>
                      <p className="text-sm text-neutral-900 font-mono">{tataTeleAPI.formatCallDuration(call.call_duration)}</p>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">Start Time</label>
                      <p className="text-sm text-neutral-900">
                        {call.call_start_time ? formatDateTime(call.call_start_time) : 'N/A'}
                      </p>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">End Time</label>
                      <p className="text-sm text-neutral-900">
                        {call.call_end_time ? formatDateTime(call.call_end_time) : 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Lead Information */}
                {call.leads && (
                  <div>
                    <h4 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                      <i className="fas fa-user text-primary mr-2"></i>
                      Lead Information
                    </h4>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">Name</label>
                        <p className="text-sm text-neutral-900">{call.leads.full_name}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">Phone</label>
                        <p className="text-sm text-neutral-900 font-mono">{call.leads.phone}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">Email</label>
                        <p className="text-sm text-neutral-900">{call.leads.email}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Agent Information */}
                {call.users && (
                  <div>
                    <h4 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                      <i className="fas fa-user-tie text-primary mr-2"></i>
                      Agent Information
                    </h4>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">Name</label>
                        <p className="text-sm text-neutral-900">{call.users.name}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">Phone</label>
                        <p className="text-sm text-neutral-900 font-mono">{call.users.phone}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column - Recording and Additional Details */}
              <div className="space-y-6">
                {/* Call Recording */}
                {call.recording_url ? (
                  <div>
                    <h4 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                      <i className="fas fa-volume-up text-primary mr-2"></i>
                      Call Recording
                    </h4>
                    <div className="bg-neutral-50 rounded-lg p-4">
                      <audio 
                        controls 
                        className="w-full"
                        preload="metadata"
                      >
                        <source src={call.recording_url} type="audio/mpeg" />
                        <source src={call.recording_url} type="audio/wav" />
                        <source src={call.recording_url} type="audio/ogg" />
                        Your browser does not support the audio element.
                      </audio>
                      <div className="mt-3 flex items-center justify-between">
                        <p className="text-xs text-neutral-500">
                          Duration: {tataTeleAPI.formatCallDuration(call.call_duration)}
                        </p>
                        <a 
                          href={call.recording_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-primary hover:text-primary-dark text-sm flex items-center"
                        >
                          <i className="fas fa-download mr-1"></i>
                          Download
                        </a>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <h4 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                      <i className="fas fa-volume-mute text-neutral-400 mr-2"></i>
                      Call Recording
                    </h4>
                    <div className="bg-neutral-50 rounded-lg p-6 text-center">
                      <i className="fas fa-volume-mute text-neutral-400 text-3xl mb-3"></i>
                      <p className="text-sm text-neutral-500">No recording available for this call</p>
                    </div>
                  </div>
                )}

                {/* Call Outcome */}
                <div>
                  <h4 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                    <i className="fas fa-chart-line text-primary mr-2"></i>
                    Call Outcome
                  </h4>
                  <div className="space-y-3">
                    {call.call_outcome ? (
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">Outcome</label>
                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${tataTeleAPI.getCallOutcomeColor(call.call_outcome)}`}>
                          {call.call_outcome.replace('_', ' ')}
                        </span>
                      </div>
                    ) : (
                      <div className="bg-warning-light border border-warning-light rounded-lg p-3">
                        <p className="text-sm text-warning-dark">
                          <i className="fas fa-exclamation-triangle mr-1"></i>
                          No outcome recorded yet
                        </p>
                      </div>
                    )}
                    
                    {call.notes && (
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">Notes</label>
                        <div className="bg-neutral-50 rounded-lg p-3">
                          <p className="text-sm text-neutral-900 whitespace-pre-wrap">{call.notes}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Technical Details */}
                <div>
                  <h4 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center">
                    <i className="fas fa-cog text-primary mr-2"></i>
                    Technical Details
                  </h4>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">Call ID</label>
                      <p className="text-xs text-neutral-600 font-mono break-all">{call.smartflo_call_id}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">Created</label>
                      <p className="text-sm text-neutral-900">
                        {new Date(call.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Action Buttons */}
            <div className="flex justify-end space-x-3 mt-8 pt-6 border-t border-neutral-200">
              <button
                onClick={() => setShowOutcomeModal(true)}
                className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark cursor-pointer flex items-center"
              >
                <i className="fas fa-edit mr-2"></i>
                Update Outcome
              </button>
              <button
                onClick={onClose}
                className="px-6 py-2 text-neutral-600 hover:text-neutral-800 cursor-pointer border border-neutral-300 rounded-lg hover:bg-neutral-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Call Outcome Update Modal */}
      {showOutcomeModal && (
        <CallOutcomeUpdate
          call={call}
          onUpdate={onUpdate}
          onClose={() => setShowOutcomeModal(false)}
        />
      )}
    </>
  );
}
