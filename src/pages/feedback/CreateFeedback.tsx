import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { FeedbackService } from '../../services/feedbackService';
import type { CreateFeedbackDTO, FeedbackPriority, FeedbackRecipientType, FeedbackType } from '../../types/feedback';

export default function CreateFeedback() {
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState<CreateFeedbackDTO>({
    title: '',
    description: '',
    type: 'suggestion',
    priority: 'medium',
    recipient_type: 'hr',
    is_anonymous: false
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setLoading(true);
    setError(null);

    try {
      const service = new FeedbackService(user);
      await service.createFeedback(formData);
      navigate('/feedback');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <button
            onClick={() => navigate('/feedback')}
            className="text-gray-500 hover:text-gray-900 flex items-center gap-2 transition-colors"
          >
            <i className="fas fa-arrow-left"></i> Back to List
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
          {/* Header */}
          <div className="bg-primary px-6 py-4 flex items-center">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center text-white mr-4">
              <i className="fas fa-edit text-xl"></i>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">New Feedback</h1>
              <p className="text-white/80 text-sm">Submit your complaints, suggestions, or appreciation.</p>
            </div>
          </div>

          <div className="p-8">
            {error && (
              <div className="bg-red-50 border-l-4 border-red-400 p-4 mb-6 rounded-r">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <i className="fas fa-exclamation-circle text-red-400"></i>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-red-700">{error}</p>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">

              {/* Title */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Subject / Title</label>
                <div className="relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <i className="fas fa-heading text-gray-400"></i>
                  </div>
                  <input
                    type="text"
                    name="title"
                    required
                    value={formData.title}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-primary focus:border-primary sm:text-sm"
                    placeholder="Briefly describe the topic..."
                  />
                </div>
              </div>

              {/* Grid for Type and Priority */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Feedback Type</label>
                  <div className="relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <i className="fas fa-tag text-gray-400"></i>
                    </div>
                    <select
                      name="type"
                      value={formData.type}
                      onChange={handleChange}
                      className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-primary focus:border-primary sm:text-sm"
                    >
                      <option value="suggestion">Suggestion 💡</option>
                      <option value="complaint">Complaint ⚠️</option>
                      <option value="appreciation">Appreciation ❤️</option>
                      <option value="issue">Issue 🐛</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Priority Level</label>
                  <div className="relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <i className="fas fa-sort-amount-up text-gray-400"></i>
                    </div>
                    <select
                      name="priority"
                      value={formData.priority}
                      onChange={handleChange}
                      className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-primary focus:border-primary sm:text-sm"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Recipient Type */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Recipient</label>
                <div className="relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <i className="fas fa-user-friends text-gray-400"></i>
                  </div>
                  <select
                    name="recipient_type"
                    value={formData.recipient_type}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-primary focus:border-primary sm:text-sm"
                  >
                    <option value="hr">Human Resources (HR)</option>
                    <option value="manager">My Manager</option>
                  </select>
                </div>
                <p className="mt-1 text-xs text-gray-500">Choose who should receive this feedback.</p>
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Detailed Description</label>
                <div className="mt-1">
                  <textarea
                    name="description"
                    required
                    rows={6}
                    value={formData.description}
                    onChange={handleChange}
                    className="shadow-sm focus:ring-primary focus:border-primary block w-full sm:text-sm border border-gray-300 rounded-md p-3"
                    placeholder="Please provide as much detail as possible..."
                  />
                </div>
              </div>

              {/* Anonymous Toggle */}
              <div className="flex items-center bg-gray-50 p-4 rounded-md border border-gray-200">
                <div className="flex items-center h-5">
                  <input
                    type="checkbox"
                    name="is_anonymous"
                    id="is_anonymous"
                    checked={formData.is_anonymous}
                    onChange={handleChange}
                    className="focus:ring-primary h-4 w-4 text-primary border-gray-300 rounded"
                  />
                </div>
                <div className="ml-3 text-sm">
                  <label htmlFor="is_anonymous" className="font-medium text-gray-700 select-none cursor-pointer">Submit Anonymously</label>
                  <p className="text-gray-500">If selected, your name will be hidden from the recipient.</p>
                </div>
              </div>

              <div className="pt-6 flex justify-end border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => navigate('/feedback')}
                  className="mr-3 px-6 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 flex items-center"
                >
                  {loading ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i> Submitting...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-paper-plane mr-2"></i> Submit Feedback
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
