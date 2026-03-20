import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization';
import { FeedbackService } from '../../services/feedbackService';
import { DocumentService } from '../../services/documentService';
import type { Feedback, FeedbackStatus, FeedbackAttachment } from '../../types/feedback';
import { supabase } from '../../../../supabase/lib/supabase';

export default function FeedbackDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const { organizationId } = useHRMSOrganization();

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Chat state
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadFeedback = React.useCallback(async () => {
    if (!user || !id) return;
    try {
      setLoading(true);
      setError(null);
      const service = new FeedbackService(user, organizationId);
      const data = await service.getFeedbackDetails(id);
      setFeedback(data);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load feedback';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [id, user, organizationId]);

  useEffect(() => {
    loadFeedback();

    if (!id) return;

    // Real-time subscription for message updates
    const channel = supabase
      .channel(`feedback_chat_${id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'feedback',
          filter: `id=eq.${id}`,
        },
        async () => {
          // Re-fetch details when changes occur
          if (user) {
            const service = new FeedbackService(user, organizationId);
            const updatedData = await service.getFeedbackDetails(id);
            setFeedback(updatedData);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, user, organizationId, loadFeedback]);

  useEffect(() => {
    scrollToBottom();
  }, [feedback?.messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleDownload = async (attachment: FeedbackAttachment) => {
    if (!user) return;
    try {
      let downloadUrl = attachment.file_url;

      if (attachment.file_url.startsWith('doc_id:')) {
        const docId = attachment.file_url.split(':')[1];
        const docService = new DocumentService(user);
        const blob = await docService.downloadDocument(docId);
        downloadUrl = URL.createObjectURL(blob);
      }

      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = attachment.file_name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (attachment.file_url.startsWith('doc_id:')) {
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 100);
      }
    } catch (err) {
      console.error('Download failed', err);
      alert('Failed to download attachment');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !id || !newMessage.trim()) return;

    setSending(true);
    try {
      const service = new FeedbackService(user, organizationId);
      await service.sendMessage({
        feedback_id: id,
        content: newMessage,
        is_internal: false
      });

      setNewMessage('');
      // The real-time subscription will trigger a re-fetch
    } catch (err) {
      console.error('Error sending message:', err);
      alert('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (newStatus: FeedbackStatus) => {
    if (!user || !id) return;
    try {
      const service = new FeedbackService(user, organizationId);
      await service.updateStatus(id, newStatus);
      if (feedback) {
        setFeedback({ ...feedback, status: newStatus });
      }
    } catch (err) {
      console.error('Error updating status:', err);
      alert('Failed to update status');
    }
  };

  const canManageStatus = ['administrator', 'hr', 'manager', 'organization'].includes(user?.role || '');

  if (loading) return (
    <div className="flex justify-center items-center h-screen bg-gray-50">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
    </div>
  );

  if (!feedback) return (
    <div className="flex flex-col items-center justify-center h-screen bg-gray-50">
      <i className="fas fa-exclamation-triangle text-4xl text-yellow-500 mb-4"></i>
      <h2 className="text-xl font-bold text-gray-700">Feedback not found</h2>
      <button onClick={() => navigate('/feedback')} className="mt-4 text-primary hover:underline">Return to list</button>
    </div>
  );

  if (error) return (
    <div className="flex flex-col items-center justify-center h-screen bg-gray-50">
      <i className="fas fa-exclamation-circle text-4xl text-red-500 mb-4"></i>
      <h2 className="text-xl font-bold text-gray-700">Error loading feedback</h2>
      <p className="text-gray-500 mt-2">{error}</p>
      <button onClick={() => navigate('/feedback')} className="mt-4 text-primary hover:underline">Return to list</button>
    </div>
  );

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 z-10">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/feedback')}
            className="w-10 h-10 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
          >
            <i className="fas fa-arrow-left"></i>
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-gray-900">{feedback.title}</h1>
              <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${feedback.priority === 'high' ? 'bg-red-50 text-red-700 border-red-200' :
                feedback.priority === 'medium' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                  'bg-green-50 text-green-700 border-green-200'
                }`}>
                {feedback.priority.toUpperCase()}
              </span>
            </div>
            <div className="text-sm text-gray-500 flex flex-wrap gap-x-4 gap-y-1 mt-1">
              <span className="capitalize flex items-center"><i className="fas fa-tag text-gray-400 mr-1.5"></i> {feedback.type}</span>
              <span className="flex items-center"><i className="far fa-calendar-alt text-gray-400 mr-1.5"></i> {new Date(feedback.created_at).toLocaleDateString()}</span>
              {feedback.is_anonymous && <span className="flex items-center text-amber-600"><i className="fas fa-user-secret mr-1.5"></i> Anonymous</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 ml-auto">
          <div className="flex items-center bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
            <span className="mr-2 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</span>
            {canManageStatus ? (
              <select
                value={feedback.status}
                onChange={(e) => handleStatusChange(e.target.value as FeedbackStatus)}
                className="bg-transparent border-none text-sm font-medium text-gray-900 focus:ring-0 cursor-pointer py-0 pl-0 pr-8 capitalize"
              >
                <option value="new">New</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting">Waiting</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            ) : (
              <span className="text-sm font-medium text-gray-900 capitalize px-1">{feedback.status.replace('_', ' ')}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
        <div className="flex-1 flex flex-col min-w-0 bg-white shadow-xl m-4 rounded-xl border border-gray-200 overflow-hidden">
          <div className="p-6 border-b bg-gray-50/50">
            <div className="flex items-start gap-3">
              <i className="fas fa-quote-left text-gray-300 text-xl mt-1"></i>
              <div className="flex-1">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Description</h3>
                <p className="text-gray-800 whitespace-pre-wrap leading-relaxed">{feedback.description}</p>

                {feedback.attachments && feedback.attachments.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Attachments ({feedback.attachments.length})</h4>
                    <div className="flex flex-wrap gap-3">
                      {feedback.attachments.map((file, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleDownload(file)}
                          className="flex items-center px-3 py-2 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-primary hover:shadow-md transition-all text-left"
                        >
                          <i className={`fas ${file.file_type.includes('image') ? 'fa-image' : file.file_type.includes('pdf') ? 'fa-file-pdf' : 'fa-file-alt'} mr-2 text-gray-400`}></i>
                          <span className="text-sm font-medium text-gray-700 truncate max-w-[150px]">{file.file_name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {feedback.messages?.map((msg) => {
              const isMe = msg.sender_id === user?.id;
              const senderName = isMe ? 'You' : (msg.sender?.full_name || 'User');
              return (
                <div key={msg.id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${isMe ? 'bg-primary/10 text-primary-dark' : 'bg-gray-200 text-gray-600'}`}>
                    {senderName.charAt(0).toUpperCase()}
                  </div>
                  <div className={`flex flex-col max-w-[75%] ${isMe ? 'items-end' : 'items-start'}`}>
                    <div className={`rounded-2xl px-5 py-3 shadow-sm ${isMe ? 'bg-primary text-white rounded-br-none' : 'bg-gray-100 text-gray-800 rounded-bl-none border border-gray-200'}`}>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
                    </div>
                    <div className="text-[10px] text-gray-400 mt-1 flex gap-2">
                      <span>{senderName}</span>
                      <span>•</span>
                      <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 bg-white border-t border-gray-100">
            {feedback.status !== 'closed' ? (
              <form onSubmit={handleSendMessage} className="flex gap-2 items-end max-w-4xl mx-auto">
                <textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 bg-gray-100 rounded-2xl border-none focus:ring-2 focus:ring-primary p-3 resize-none text-sm"
                  rows={2}
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={sending || !newMessage.trim()}
                  className="w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center shadow-lg disabled:opacity-50"
                >
                  {sending ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-paper-plane"></i>}
                </button>
              </form>
            ) : (
              <div className="text-center py-2 text-gray-500 text-sm">This conversation is closed.</div>
            )}
          </div>
        </div>

        <div className="w-80 bg-white border-l border-gray-200 hidden md:flex flex-col">
          <div className="p-6 border-b">
            <h3 className="font-bold text-gray-800">Feedback Details</h3>
          </div>
          <div className="p-6 space-y-6">
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase mb-2 block">Sender</label>
              <p className="text-sm font-medium">{feedback.is_anonymous ? 'Anonymous' : feedback.sender?.full_name || 'Unknown'}</p>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase mb-2 block">Recipient</label>
              <p className="text-sm font-medium capitalize">{feedback.recipient_type}</p>
            </div>
            <div className="pt-6 border-t font-mono text-[10px] text-gray-400">
              ID: {feedback.id}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
