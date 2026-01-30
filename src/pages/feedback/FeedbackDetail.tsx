import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { FeedbackService } from '../../services/feedbackService';
import { DocumentService } from '../../services/documentService';
import type { Feedback, FeedbackStatus, FeedbackAttachment } from '../../types/feedback';
import { supabase } from '../../../supabase/lib/supabase';

export default function FeedbackDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: user } = useProfile();

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setError] = useState<string | null>(null);

  // Chat state
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadFeedback = React.useCallback(async () => {
    if (!user || !id) return;
    try {
      setLoading(true);
      const service = new FeedbackService(user);
      const data = await service.getFeedbackDetails(id);
      setFeedback(data);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load feedback';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [id, user]);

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
          // When a change occurs (new message added to JSONB), reload the feedback to get full details
          // We reload instead of just appending from payload because payload only gives raw JSONB,
          // but we need enriched sender details (names, etc.) which come from the Service.
          // To be more efficient, we could optimistically update if we are the sender, but for others we fetch.
          // For simplicity and correctness, we re-fetch the details.
          const service = new FeedbackService(user!); // user exists if we are here usually
          const updatedData = await service.getFeedbackDetails(id);
          setFeedback(updatedData);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, user, loadFeedback]);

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

      // Trigger download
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
      const errorMessage = err instanceof Error ? err.message : 'Unknown error during download';
      alert('Failed to download attachment: ' + errorMessage);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !id || !newMessage.trim()) return;

    setSending(true);
    try {
      const service = new FeedbackService(user);
      await service.sendMessage({
        feedback_id: id,
        content: newMessage,
        is_internal: false // TODO: Add checkbox for internal notes if user is admin/hr
      });

      // Optimistic update:
      // We manually construct the message object to show it immediately.
      // Note: Real-time subscription will also trigger a re-fetch shortly, ensuring consistency.
      const optimisticMessage: import('../../types/feedback').FeedbackMessage = {
        id: 'temp-' + Date.now(),
        content: newMessage,
        sender_id: user.id,
        is_internal: false,
        created_at: new Date().toISOString(),
        sender: {
          id: user.id,
          full_name: user.name || user.email?.split('@')[0] || 'Me'
        },
        attachments: []
      };

      setFeedback(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          messages: [...(prev.messages || []), optimisticMessage]
        };
      });
      setNewMessage('');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error while sending message';
      alert('Failed to send message: ' + errorMessage);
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
        // optionally force reload to ensure consistency if needed
        // loadFeedback();
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error while updating status';
      alert('Failed to update status: ' + errorMessage);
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

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 z-10">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/feedback')}
            className="w-10 h-10 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            title="Back to List"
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
        {/* Main Content (Chat) */}
        <div className="flex-1 flex flex-col min-w-0 bg-white shadow-xl m-4 rounded-xl border border-gray-200 overflow-hidden">
          {/* Description Section */}
          <div className="p-6 border-b bg-gray-50/50">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 mt-1">
                <i className="fas fa-quote-left text-gray-300 text-xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Description</h3>
                <p className="text-gray-800 whitespace-pre-wrap leading-relaxed">{feedback.description}</p>

                {/* Attachments */}
                {feedback.attachments && feedback.attachments.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Attachments ({feedback.attachments.length})</h4>
                    <div className="flex flex-wrap gap-3">
                      {feedback.attachments.map((file, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleDownload(file)}
                          className="group flex items-center px-3 py-2 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-primary hover:shadow-md transition-all text-left"
                          title="Click to download"
                        >
                          <div className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 flex items-center justify-center mr-3 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                            <i className={`fas ${file.file_type.includes('image') ? 'fa-image' : file.file_type.includes('pdf') ? 'fa-file-pdf' : 'fa-file-alt'}`}></i>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-700 group-hover:text-blue-600 truncate max-w-[150px]">{file.file_name}</p>
                            <p className="text-[10px] text-gray-400 uppercase">Download</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-white relative">
            {feedback.status === 'closed' && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-5 z-0">
                <div className="transform -rotate-12 text-9xl font-black text-gray-900 select-none border-8 border-gray-900 p-8 rounded-3xl">
                  CLOSED
                </div>
              </div>
            )}

            <div className="relative z-10 space-y-6">
              {feedback.messages && feedback.messages.length > 0 ? (
                feedback.messages.map((msg) => {
                  const isMe = msg.sender_id === user?.id;
                  const senderName = isMe ? 'You' : (msg.sender?.full_name || 'Unknown User');
                  const senderInitial = senderName.charAt(0).toUpperCase();

                  return (
                    <div key={msg.id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                      {/* Avatar */}
                      <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shadow-sm ${isMe ? 'bg-blue-100 text-blue-700' : 'bg-gray-200 text-gray-600'
                        }`}>
                        {senderInitial}
                      </div>

                      <div className={`flex flex-col max-w-[75%] ${isMe ? 'items-end' : 'items-start'}`}>
                        <div className={`rounded-2xl px-5 py-3 shadow-sm ${isMe
                          ? 'bg-blue-600 text-white rounded-br-none'
                          : 'bg-gray-100 text-gray-800 rounded-bl-none border border-gray-200'
                          }`}>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1.5 flex gap-2">
                          <span className="font-medium">{senderName}</span>
                          <span>•</span>
                          <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-400 py-12">
                  <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-3">
                    <i className="far fa-comments text-2xl text-gray-300"></i>
                  </div>
                  <p>No messages yet.</p>
                  {feedback.status !== 'closed' && <p className="text-sm">Start the conversation below.</p>}
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input Area */}
          <div className="p-4 bg-white border-t border-gray-100">
            {feedback.status === 'closed' ? (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl flex items-center justify-center text-gray-500 gap-2">
                <i className="fas fa-lock text-gray-400"></i>
                <span className="text-sm font-medium">This conversation is closed.</span>
              </div>
            ) : (
              <>
                <form onSubmit={handleSendMessage} className="flex gap-2 items-end max-w-4xl mx-auto">
                  <div className="flex-1 relative bg-gray-100 rounded-3xl flex items-center px-4 py-2 focus-within:ring-2 focus-within:ring-blue-500 focus-within:bg-gray-50 transition-colors">
                    <textarea
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage(e);
                        }
                      }}
                      placeholder="Type a message..."
                      className="w-full bg-transparent border-none focus:ring-0 p-0 resize-none text-gray-800 placeholder-gray-500 leading-relaxed max-h-32 focus:outline-none"
                      rows={1}
                      style={{ minHeight: '24px' }}
                      disabled={sending}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sending || !newMessage.trim()}
                    className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 shadow-md transition-all transform active:scale-95 flex-shrink-0"
                    title="Send Message"
                  >
                    {sending ? <i className="fas fa-spinner fa-spin text-sm"></i> : <i className="fas fa-paper-plane text-sm pl-0.5"></i>}
                  </button>
                </form>
                <div className="text-[10px] text-gray-400 mt-2 text-center select-none">
                  Press <strong>Enter</strong> to send
                </div>
              </>
            )}
          </div>
        </div>

        {/* Sidebar Info */}
        <div className="w-80 bg-white border-l border-gray-200 hidden md:flex flex-col overflow-y-auto">
          <div className="p-6 border-b border-gray-100">
            <h3 className="font-bold text-gray-800 mb-1">Feedback Details</h3>
            <p className="text-xs text-gray-500">Additional information</p>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 block">Sender</label>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center text-xs font-bold">
                  {feedback.is_anonymous ? '?' : (feedback.sender?.full_name?.charAt(0) || 'U')}
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {feedback.is_anonymous ? 'Anonymous' : feedback.sender?.full_name || 'Unknown'}
                  </p>
                  {!feedback.is_anonymous && feedback.sender?.email && (
                    <p className="text-xs text-gray-500">{feedback.sender.email}</p>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 block">Recipient</label>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold">
                  <i className="fas fa-user-tag"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900 capitalize">
                    {feedback.recipient_type === 'individual' ? feedback.recipient?.full_name : feedback.recipient_type}
                  </p>
                  <p className="text-xs text-gray-500">Assigned To</p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-100">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 block">Organization</label>
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                <div className="flex items-center gap-2 mb-1">
                  <i className="fas fa-building text-gray-400 text-xs"></i>
                  <p className="text-xs font-mono text-gray-600 truncate w-full" title={feedback.organization_id}>
                    ID: {feedback.organization_id}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
