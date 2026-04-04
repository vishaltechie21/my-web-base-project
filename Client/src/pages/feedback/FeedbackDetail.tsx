import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization';
import { FeedbackService } from '../../services/feedbackService';
import { DocumentService } from '../../services/documentService';
import type { Feedback, FeedbackStatus, FeedbackAttachment } from '../../types/feedback';
import { supabase } from '../../lib/supabase';

export default function FeedbackDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const { organizationId } = useHRMSOrganization();

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastMessageCount, setLastMessageCount] = useState(0);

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
      setLastMessageCount(data.messages?.length || 0);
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
            
            // Check if there are new messages that were not sent by current user
            if (updatedData.messages && updatedData.messages.length > lastMessageCount) {
              const latestMessage = updatedData.messages[updatedData.messages.length - 1];
              if (latestMessage.sender_id !== user.id) {
                // Show browser notification
                if (Notification.permission === 'granted') {
                  new Notification(`New message for: ${updatedData.title}`, {
                    body: `${latestMessage.sender?.full_name || 'System'}: ${latestMessage.content}`,
                    icon: '/favicon.ico'
                  });
                }
              }
            }
            
            setFeedback(updatedData);
            setLastMessageCount(updatedData.messages?.length || 0);
          }
        }
      )
      .subscribe();

    // Request notification permission on mount
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }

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
      const newMessageData = await service.sendMessage({
        feedback_id: id,
        content: newMessage,
        is_internal: false
      });

      setNewMessage('');
      
      // Update lastMessageCount to current count + 1 to prevent self-notification
      setLastMessageCount((prev) => prev + 1);

      // Manually update the state with the new message to make it visible immediately
      if (feedback) {
        setFeedback({
          ...feedback,
          messages: [...(feedback.messages || []), {
            ...newMessageData,
            sender: {
              id: user.id,
              full_name: user.full_name || user.name || 'You',
              email: user.email || '',
              role: user.role
            }
          }]
        });
      }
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(e as unknown as React.FormEvent);
    }
  };

  const canManageStatus = ['administrator', 'hr', 'manager', 'organization'].includes(user?.role || '');

  if (loading && !feedback) return (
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
              <span className="text-sm font-medium text-gray-900 capitalize px-1">{feedback.status.replace("_", " ")}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex">
        {/* Chat Section */}
        <div className="flex-1 flex flex-col min-w-0 bg-white shadow-xl m-4 rounded-xl border border-gray-200 overflow-hidden">
          {/* Feedback Description Area */}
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
                          <i className={`fas ${file.file_type.includes("image") ? "fa-image" : file.file_type.includes("pdf") ? "fa-file-pdf" : "fa-file-alt"} mr-2 text-gray-400`}></i>
                          <span className="text-sm font-medium text-gray-700 truncate max-w-[150px]">{file.file_name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30">
            {feedback.messages?.map((msg, idx) => {
              const isMe = msg.sender_id === user?.id;
              const showAvatar = idx === 0 || feedback.messages[idx - 1].sender_id !== msg.sender_id;
              const senderName = isMe ? "You" : (msg.sender?.full_name || "User");
              
              return (
                <div key={msg.id || idx} className={`flex gap-3 ${isMe ? "flex-row-reverse" : "flex-row"} ${!showAvatar ? "mt-[-1.25rem]" : ""}`}>
                  <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold transition-all duration-200 ${isMe ? "bg-primary/10 text-primary" : "bg-gray-200 text-gray-600"} ${!showAvatar ? "opacity-0 scale-0" : "opacity-100 scale-100"}`}>
                    {senderName.charAt(0).toUpperCase()}
                  </div>
                  <div className={`flex flex-col max-w-[80%] ${isMe ? "items-end" : "items-start"}`}>
                    <div className={`group relative rounded-2xl px-5 py-3 shadow-sm transition-all duration-200 hover:shadow-md ${
                      isMe 
                        ? "bg-primary text-white rounded-tr-none" 
                        : "bg-white text-gray-800 rounded-tl-none border border-gray-100"
                    }`}>
                      <p className="whitespace-pre-wrap text-[15px] leading-relaxed select-text">{msg.content}</p>
                      
                      <div className={`absolute bottom-full mb-1 px-2 py-1 bg-gray-900/80 text-white text-[10px] rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none ${isMe ? "right-0" : "left-0"}`}>
                        {new Date(msg.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                      </div>
                    </div>
                    {showAvatar && (
                      <div className={`text-[10px] text-gray-400 mt-1 flex gap-2 mx-1 ${isMe ? "flex-row-reverse" : "flex-row"}`}>
                        <span className="font-semibold text-gray-500 opacity-80">{senderName}</span>
                        <span className="opacity-40">�</span>
                        <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {feedback.messages?.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-2 py-10">
                <i className="far fa-comments text-4xl mb-2 opacity-20"></i>
                <p className="text-sm font-medium">No messages yet</p>
                <p className="text-xs">Start the conversation below</p>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-4 bg-white border-t border-gray-100">
            {feedback.status !== "closed" ? (
              <div className="max-w-4xl mx-auto">
                <div className="relative group bg-gray-50 border border-gray-200 rounded-2xl shadow-sm focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary focus-within:bg-white transition-all duration-200 px-1 py-1">
                  <form onSubmit={handleSendMessage} className="flex items-center gap-1">
                    <textarea
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Type a message... (Shift + Enter for new line)"
                      className="flex-1 bg-transparent border-none focus:ring-0 p-3 resize-none text-[15px] max-h-40 min-h-[48px] placeholder:text-gray-400"
                      rows={1}
                      disabled={sending}
                      style={{ height: newMessage.split("\n").length > 1 ? "auto" : "48px" }}
                    />
                    <div className="pr-1">
                      <button
                        type="submit"
                        disabled={sending || !newMessage.trim()}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 ${
                          newMessage.trim() 
                            ? "bg-primary text-white shadow-lg shadow-primary/20 hover:scale-105 active:scale-95" 
                            : "text-gray-300"
                        }`}
                      >
                        {sending ? (
                          <i className="fas fa-spinner fa-spin text-sm"></i>
                        ) : (
                          <i className="fas fa-paper-plane text-sm"></i>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
                <div className="flex justify-between items-center mt-2 px-1">
                  <p className="text-[11px] text-gray-400">
                    <i className="far fa-keyboard mr-1 opacity-60"></i> Press <kbd className="font-sans px-1.5 py-0.5 rounded border bg-white shadow-sm font-bold text-gray-600">Enter</kbd> to send
                  </p>
                  <p className="text-[11px] text-gray-400">
                    <kbd className="font-sans px-1.5 py-0.5 rounded border bg-white shadow-sm font-bold text-gray-600">Shift + Enter</kbd> for new line
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center py-4 bg-gray-100/50 rounded-xl border border-dashed border-gray-300">
                <i className="fas fa-lock text-gray-400 mr-2"></i>
                <span className="text-sm font-medium text-gray-500">This conversation is closed and read-only.</span>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar Details Area */}
        <div className="hidden lg:flex flex-col w-96 bg-white m-4 ml-0 rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b bg-gray-50/30">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <i className="fas fa-info-circle text-primary"></i>
              Feedback Details
            </h3>
          </div>
          
          <div className="p-5 flex-1 overflow-y-auto space-y-6">
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2">Sender</label>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold border border-blue-100">
                  {feedback.sender?.full_name?.charAt(0) || feedback.sender_id?.charAt(0) || "U"}
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">{feedback.sender?.full_name || "System User"}</p>
                  <p className="text-xs text-gray-500 capitalize">{feedback.sender?.role?.replace("_", " ") || "User"}</p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2">Recipient</label>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100">
                  <i className="fas fa-user-tag text-sm"></i>
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    {feedback.recipient_type === "individual" ? feedback.recipient?.full_name : <span className="capitalize">{feedback.recipient_type}</span>}
                  </p>
                  <p className="text-xs text-gray-500">Service Department</p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100 flex flex-col gap-2">
               <div className="flex justify-between items-center text-[11px]">
                  <span className="text-gray-400">Feedback ID</span>
                  <span className="font-mono text-gray-600 bg-gray-50 px-1.5 py-0.5 rounded border">{feedback.id.substring(0, 8)}...</span>
               </div>
               <div className="flex justify-between items-center text-[11px]">
                  <span className="text-gray-400">Created On</span>
                  <span className="text-gray-600 font-medium">{new Date(feedback.created_at).toLocaleDateString()}</span>
               </div>
               <div className="flex justify-between items-center text-[11px]">
                  <span className="text-gray-400">Last Active</span>
                  <span className="text-gray-600 font-medium">{new Date(feedback.updated_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
               </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
