import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { FeedbackService } from '../../services/feedbackService';
import type { Feedback, FeedbackMessage, FeedbackStatus } from '../../types/feedback';

export default function FeedbackDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: user } = useProfile();
  
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Chat state
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadFeedback();
  }, [id, user]);

  useEffect(() => {
    scrollToBottom();
  }, [feedback?.messages]);

  const loadFeedback = async () => {
    if (!user || !id) return;
    try {
      setLoading(true);
      const service = new FeedbackService(user);
      const data = await service.getFeedbackDetails(id);
      setFeedback(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !id || !newMessage.trim()) return;

    setSending(true);
    try {
      const service = new FeedbackService(user);
      const message = await service.sendMessage({
        feedback_id: id,
        content: newMessage,
        is_internal: false // TODO: Add checkbox for internal notes if user is admin/hr
      });

      // Optimistic update or reload
      // For simplicity, we just reload or append manually if structure matches
      // But reloading is safer to get updated 'updated_at' etc.
      // Or just append to local state:
      setFeedback(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          messages: [...(prev.messages || []), { ...message, sender: { id: user.id, full_name: user.name || 'Me' } }]
        };
      });
      setNewMessage('');
    } catch (err: any) {
      alert('Failed to send message: ' + err.message);
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (newStatus: FeedbackStatus) => {
    if (!user || !id) return;
    try {
      const service = new FeedbackService(user);
      await service.updateStatus(id, newStatus);
      if (feedback) {
        setFeedback({ ...feedback, status: newStatus });
      }
    } catch (err: any) {
      alert('Failed to update status: ' + err.message);
    }
  };

  const canManageStatus = ['administrator', 'hr', 'manager', 'organization'].includes(user?.role || '');

  if (loading) return <div className="p-6">Loading...</div>;
  if (!feedback) return <div className="p-6">Feedback not found</div>;

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/feedback')} className="text-gray-500 hover:text-gray-700">
            ← Back
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">{feedback.title}</h1>
            <div className="text-sm text-gray-500 flex gap-4 mt-1">
              <span className="capitalize">Type: {feedback.type}</span>
              <span className="capitalize">Priority: {feedback.priority}</span>
              <span>{new Date(feedback.created_at).toLocaleDateString()}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center">
            <span className="mr-2 text-sm text-gray-600">Status:</span>
            {canManageStatus ? (
              <select
                value={feedback.status}
                onChange={(e) => handleStatusChange(e.target.value as FeedbackStatus)}
                className="border-gray-300 rounded-md shadow-sm text-sm focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="new">New</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting">Waiting</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            ) : (
              <span className="px-2 py-1 bg-gray-100 rounded text-sm font-medium capitalize">{feedback.status.replace('_', ' ')}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
        {/* Main Content (Chat) */}
        <div className="flex-1 flex flex-col min-w-0 bg-white border-r">
            {/* Description Section */}
            <div className="p-6 border-b bg-gray-50">
                <h3 className="text-sm font-medium text-gray-700 mb-2">Description</h3>
                <p className="text-gray-800 whitespace-pre-wrap">{feedback.description}</p>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {feedback.messages && feedback.messages.length > 0 ? (
                    feedback.messages.map((msg) => {
                        const isMe = msg.sender_id === user?.id;
                        return (
                            <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-[80%] rounded-lg p-3 ${
                                    isMe ? 'bg-blue-100 text-blue-900' : 'bg-gray-100 text-gray-900'
                                }`}>
                                    <div className="text-xs text-gray-500 mb-1 flex justify-between gap-4">
                                        <span className="font-semibold">{msg.sender?.full_name || 'Unknown'}</span>
                                        <span>{new Date(msg.created_at).toLocaleString()}</span>
                                    </div>
                                    <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="text-center text-gray-500 py-10">No messages yet.</div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-4 border-t bg-white">
                <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="Type a message..."
                        className="flex-1 border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                        disabled={sending}
                    />
                    <button
                        type="submit"
                        disabled={sending || !newMessage.trim()}
                        className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
                    >
                        Send
                    </button>
                </form>
            </div>
        </div>

        {/* Sidebar Info (Optional) */}
        <div className="w-80 bg-gray-50 p-6 hidden md:block overflow-y-auto">
            <h3 className="font-medium text-gray-900 mb-4">Details</h3>
            
            <div className="space-y-4">
                <div>
                    <label className="text-xs font-medium text-gray-500 uppercase">Sender</label>
                    <div className="mt-1 text-sm text-gray-900">
                        {feedback.is_anonymous ? 'Anonymous' : feedback.sender?.full_name || 'Unknown'}
                    </div>
                </div>

                <div>
                    <label className="text-xs font-medium text-gray-500 uppercase">Recipient</label>
                    <div className="mt-1 text-sm text-gray-900">
                        {feedback.recipient_type === 'individual' ? feedback.recipient?.full_name : <span className="capitalize">{feedback.recipient_type}</span>}
                    </div>
                </div>

                <div>
                    <label className="text-xs font-medium text-gray-500 uppercase">Organization ID</label>
                    <div className="mt-1 text-sm text-gray-500 font-mono truncate" title={feedback.organization_id}>
                        {feedback.organization_id}
                    </div>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
}
