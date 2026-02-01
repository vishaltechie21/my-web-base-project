import { useState } from 'react';
import { supabase } from '../../supabase/lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { FeedbackService } from '../services/feedbackService';
import type { FeedbackType, FeedbackPriority } from '../types/feedback';
import type { TataTeleCallLog } from '../lib/tata-tele-api';

interface CallReviewModalProps {
  call: TataTeleCallLog;
  onUpdate: () => void;
  onClose: () => void;
}

export default function CallReviewModal({ call, onUpdate, onClose }: CallReviewModalProps) {
  const [rating, setRating] = useState<number>(call.rating || 0);
  const [description, setDescription] = useState(call.description || '');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: user } = useProfile();

  const handleUpdate = async () => {
    try {
      setUpdating(true);
      setError(null);

      const { error: updateError } = await supabase
        .from('call_logs')
        .update({ rating, description })
        .eq('id', call.id);

      if (updateError) throw updateError;

      // Create feedback record if agent exists and user is loaded
      if (user && call.agent_id && (rating > 0 || description)) {
        try {
          const feedbackService = new FeedbackService(user);

          // Determine type based on rating
          let type: FeedbackType = 'suggestion';
          if (rating >= 4) type = 'appreciation';
          if (rating <= 2 && rating > 0) type = 'complaint';

          await feedbackService.createFeedback({
            title: `Call Review from ${user.name || 'User'}`,
            description: `Rating: ${rating}/5\n\n${description}`,
            type: type,
            priority: 'medium',
            recipient_type: 'individual',
            recipient_id: call.agent_id,
            is_anonymous: false
          });
        } catch (feedbackErr) {
          console.error('Error creating linked feedback:', feedbackErr);
          // We don't block the UI here, just log it as the primary action (call log update) succeeded.
        }
      }

      onUpdate();
      onClose();
    } catch (err) {
      console.error('Error updating call review:', err);
      setError('Failed to save review');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-md flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-2xl animate-fade-in-up">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-neutral-800">Add Review</h3>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-600 cursor-pointer transition-colors">
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <div className="space-y-6">
          {/* Star Rating */}
          <div className="flex flex-col items-center justify-center p-4 bg-neutral-50 rounded-lg border border-neutral-100">
            <label className="block text-sm font-semibold text-neutral-700 mb-3 uppercase tracking-wide">Rate Call Quality</label>
            <div className="flex space-x-3">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onClick={() => setRating(star)}
                  className={`text-4xl focus:outline-none transition-transform hover:scale-110 ${rating >= star ? 'text-yellow-400 drop-shadow-sm' : 'text-neutral-200 hover:text-yellow-200'
                    }`}
                  type="button"
                >
                  <i className="fas fa-star"></i>
                </button>
              ))}
            </div>
            <p className="text-xs text-neutral-400 mt-2 h-4">
              {rating === 1 && "Poor"}
              {rating === 2 && "Fair"}
              {rating === 3 && "Good"}
              {rating === 4 && "Very Good"}
              {rating === 5 && "Excellent"}
            </p>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Feedback Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter your feedback or review description..."
              rows={4}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none text-sm"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 text-sm text-error bg-error-light p-3 rounded flex items-center">
            <i className="fas fa-exclamation-triangle mr-2"></i>
            {error}
          </div>
        )}

        <div className="mt-8 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 text-neutral-600 hover:text-neutral-800 font-medium transition-colors"
            disabled={updating}
          >
            Cancel
          </button>
          <button
            onClick={handleUpdate}
            disabled={updating}
            className="px-5 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark font-medium flex items-center disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all hover:shadow-md"
          >
            {updating ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Save Review
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
