import { useState } from 'react';
import { tataTeleAPI } from '../lib/tata-tele-api';
import type { TataTeleCallLog } from '../lib/tata-tele-api';

interface CallOutcomeUpdateProps {
  call: TataTeleCallLog;
  onUpdate: () => void;
  onClose: () => void;
}

export default function CallOutcomeUpdate({ call, onUpdate, onClose }: CallOutcomeUpdateProps) {
  const [outcome, setOutcome] = useState<TataTeleCallLog['call_outcome']>(call.call_outcome || 'interested');
  const [notes, setNotes] = useState(call.notes || '');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpdate = async () => {
    try {
      setUpdating(true);
      setError(null);

      const success = await tataTeleAPI.updateCallOutcome(call.id, { outcome: outcome!, notes });
      
      if (success) {
        onUpdate();
        onClose();
      } else {
        setError('Failed to update call outcome');
      }
    } catch (err) {
      console.error('Error updating call outcome:', err);
      setError('Failed to update call outcome');
    } finally {
      setUpdating(false);
    }
  };

  const outcomeOptions: { value: TataTeleCallLog['call_outcome']; label: string; description: string }[] = [
    { value: 'interested', label: 'Interested', description: 'Lead is interested in our services' },
    { value: 'not_interested', label: 'Not Interested', description: 'Lead is not interested' },
    { value: 'callback_requested', label: 'Callback Requested', description: 'Lead requested a callback' },
    { value: 'wrong_number', label: 'Wrong Number', description: 'Called wrong number' },
    { value: 'no_response', label: 'No Response', description: 'No response from lead' },
    { value: 'other', label: 'Other', description: 'Other outcome' }
  ];

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-md flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-neutral-800">Update Call Outcome</h3>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-600 cursor-pointer"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Call Outcome</label>
            <div className="space-y-2">
              {outcomeOptions.map((option) => (
                <label key={option.value} className="flex items-start">
                  <input
                    type="radio"
                    name="outcome"
                    value={option.value || ''}
                    checked={outcome === option.value}
                    onChange={(e) => setOutcome(e.target.value as TataTeleCallLog['call_outcome'])}
                    className="mt-1 mr-3 text-primary focus:ring-primary"
                  />
                  <div>
                    <div className="text-sm font-medium text-neutral-900">{option.label}</div>
                    <div className="text-xs text-neutral-500">{option.description}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add any additional notes about the call..."
              rows={3}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 text-sm text-error bg-error-light p-3 rounded">
            <i className="fas fa-exclamation-triangle mr-2"></i>
            {error}
          </div>
        )}
        
        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-neutral-600 hover:text-neutral-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleUpdate}
            disabled={updating}
            className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {updating ? 'Updating...' : 'Update Outcome'}
          </button>
        </div>
      </div>
    </div>
  );
}
