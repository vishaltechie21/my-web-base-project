import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization';
import { FeedbackService } from '../../services/feedbackService';
import { DocumentService } from '../../services/documentService';
import type { Feedback, FeedbackStatus, FeedbackAttachment } from '../../types/feedback';
import type { CrmUserProfile } from '../../types/user';
import { supabase } from '../../lib/supabase';

function AttachmentPreview({ attachment, onDownload, user }: { attachment: FeedbackAttachment, onDownload: (a: FeedbackAttachment) => void, user: CrmUserProfile | null }) {
  const [isOpen, setIsOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const isImage = attachment.file_type.toLocaleLowerCase().includes('image');
  const isPDF = attachment.file_type.toLocaleLowerCase().includes('pdf');

  useEffect(() => {
    if (!isOpen) return;

    const url = attachment.file_url;
    let objectUrl: string | null = null;

    if (attachment.file_url.startsWith('doc_id:')) {
      if (!user) return;
      const docId = attachment.file_url.split(':')[1];
      const docService = new DocumentService(user);
      docService.downloadDocument(docId).then(blob => {
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      }).catch(err => {
        console.error('Failed to load preview blob', err);
      });
    } else {
      setPreviewUrl(url);
    }

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, attachment.file_url, user]);

  if (!isOpen) {
    return (
      <div className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-primary transition-all mb-2">
        <div className="flex items-center gap-2 overflow-hidden">
          <i className={`fas ${isImage ? 'fa-image text-blue-500' : isPDF ? 'fa-file-pdf text-red-500' : 'fa-file-alt text-gray-500'} flex-shrink-0`}></i>
          <span className="text-sm font-medium text-gray-700 truncate">{attachment.file_name}</span>
        </div>
        <div className="flex items-center gap-8 ">
          <button
            onClick={() => setIsOpen(true)}
            className="text-sm font-semibold text-primary cursor-pointer hover:text-primary-dark flex justify-center items-center gap-2"
          >
            <i className='fas fa-eye'></i>
            <p>Show Preview</p>
          </button>
          <button
            onClick={() => onDownload(attachment)}
            className="text-sm font-semibold text-gray-500 cursor-pointer  flex justify-center items-center gap-2 hover:text-gray-800"
          >
            <i className='fas fa-download '></i>
            <p>Download</p>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 p-4 bg-gray-100 rounded-xl border border-gray-200 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 overflow-hidden mr-4">
          <i className={`fas ${isImage ? 'fa-image text-blue-500' : isPDF ? 'fa-file-pdf text-red-500' : 'fa-file-alt text-gray-500'} flex-shrink-0`}></i>
          <span className="text-sm font-bold text-gray-800 truncate">{attachment.file_name}</span>
        </div>
        <div className="flex items-center gap-8 ">
          <button
            onClick={() => setIsOpen(false)}
            className="text-sm font-semibold text-primary cursor-pointer hover:text-primary-dark flex justify-center items-center gap-2"
          >
            <i className='fas fa-eye-slash'></i>
            <p>Close Preview</p>
          </button>
          <button
            onClick={() => onDownload(attachment)}
            className="text-sm font-semibold text-gray-500 cursor-pointer hover:text-gray-800 flex justify-center items-center gap-2"
          >
            <i className='fas fa-download '></i>
            <p>Download</p>
          </button>
        </div>
      </div>

      {isImage && previewUrl && (
        <div className="mt-2 rounded-lg overflow-hidden border border-gray-200 bg-white shadow-inner">
          <img
            src={previewUrl}
            alt={attachment.file_name}
            className="max-h-96 mx-auto object-contain"
            onError={(e) => (e.currentTarget.src = 'https://placehold.co/400x300?text=Preview+Unavailable')}
          />
        </div>
      )}

      {isPDF && previewUrl && (
        <div className="mt-2 rounded-lg overflow-hidden border border-gray-200 bg-white h-[500px] shadow-inner">
          <iframe
            src={`${previewUrl}#toolbar=0`}
            className="w-full h-full border-none"
            title={attachment.file_name}
          />
        </div>
      )}

      {!isImage && !isPDF && (
        <div className="mt-2 p-10 border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center bg-gray-50 text-gray-400">
          <i className="fas fa-file-alt text-4xl mb-3"></i>
          <p className="text-sm font-medium">Preview not available</p>
          <p className="text-xs mt-1">Please download the file to view its contents</p>
        </div>
      )}

      {!previewUrl && (isImage || isPDF) && (
        <div className="mt-2 py-20 flex flex-col items-center justify-center bg-white rounded-lg border">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-3"></div>
          <p className="text-xs text-gray-500 font-medium tracking-wide">Loading preview...</p>
        </div>
      )}
    </div>
  );
}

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
          event: '*', // Listen to all events to be more robust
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
  }, [id, user, organizationId, loadFeedback, lastMessageCount]);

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
    <div className="flex flex-col bg-gray-50 h-full">
      {/* Header */}
      <div className='flex gap-6 justify-between items-start w-full '>
        <div className='w-full flex flex-col rounded-lg border overflow-hidden border-gray-900'>
          <div className="bg-white shadow-sm border-b border-gray-400 pl-3 pr-5 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 z-10">
            <div className="flex items-center gap-2">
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

            <div className="flex items-center gap-4">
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

          <div className="overflow-hidden flex flex-col md:flex-row">
            <div className="flex-1 flex flex-col min-w-0 bg-white gap-4 shadow-xl border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 bg-gray-50/50 border-b border-gray-900">
                <div className="flex items-start gap-3">
                  <i className="fas fa-quote-left text-gray-500 text-sm"></i>
                  <div className="flex-1">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Description</h3>
                    <p className="text-gray-800 whitespace-pre-wrap leading-relaxed">{feedback.description}</p>

                    {feedback.attachments && feedback.attachments.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-gray-200">
                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Attachments ({feedback.attachments.length})</h4>
                        <div className="space-y-4">
                          {feedback.attachments.map((file, idx) => (
                            <AttachmentPreview
                              key={idx}
                              attachment={file}
                              onDownload={handleDownload}
                              user={user}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              <div className='flex justify-start gap-3 px-6 items-center mb-6'>
                <i className='fas fa-quote-left text-gray-500'></i>
                <h1 className='text-lg font-bold'>Chat</h1>
              </div>
              <div className="px-6 overflow-y-auto scrollbar-thin h-full space-y-4 bg-gray-50/30">
                {(!feedback.messages || feedback.messages.length === 0) ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 py-12">
                    <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                      <i className="far fa-comments text-2xl"></i>
                    </div>
                    <p className="text-sm font-medium">No messages yet</p>
                    <p className="text-xs mt-1">Start a conversation using the form below</p>
                  </div>
                ) : (
                  feedback.messages.map((msg) => {
                    const isMe = msg.sender_id === user?.id;
                    const senderName = isMe ? 'You' : (msg.sender?.full_name || 'User');
                    return (
                      <div key={msg.id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shadow-sm flex-shrink-0 ${isMe ? 'bg-info text-white' : 'bg-white text-gray-600 border'}`}>
                          {senderName.charAt(0).toUpperCase()}
                        </div>
                        <div className={`flex flex-col max-w-[85%] sm:max-w-[75%] ${isMe ? 'items-end' : 'items-start'}`}>
                          <div className={`rounded-2xl px-5 py-3 shadow-sm ${isMe ? 'bg-info text-white rounded-br-none' : 'bg-white text-gray-800 rounded-bl-none border border-gray-100'}`}>
                            <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="mt-3 space-y-2">
                                {msg.attachments.map((file, fIdx) => (
                                  <div key={fIdx} className={isMe ? 'text-white' : 'text-gray-800'}>
                                    <AttachmentPreview
                                      attachment={file}
                                      onDownload={handleDownload}
                                      user={user}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="text-[10px] text-gray-400 mt-1 flex gap-2 px-1">
                            <span className="font-medium">{senderName}</span>
                            <span>•</span>
                            <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-4 bg-white border-t border-gray-100">
                {feedback.status !== 'closed' ? (
                  <form onSubmit={handleSendMessage} className="flex gap-2 items-center max-w-4xl mx-auto">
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
          </div>
        </div>

        <div className="w-100 rounded-lg pb-4 bg-white border border-gray-900 hidden md:flex flex-col">
          <div className="px-6 py-4">
            <h3 className="font-bold text-xl text-gray-800">Feedback Details</h3>
          </div>
          <div className="px-6 space-y-6">
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase mb-2 block">Sender</p>
              <p className="text-sm font-medium">{feedback.is_anonymous ? 'Anonymous' : feedback.sender?.full_name || 'Unknown'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase mb-2 block">Recipient</p>
              <p className="text-sm font-medium capitalize">{feedback.recipient_type}</p>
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
