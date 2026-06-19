import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { SupportTicketService } from '../services/supportTicketService';
import type { TicketWithMessages, TicketStatus, TicketMessage } from '../types/supportTicket';
import { format, formatDistanceToNow } from 'date-fns';
import { useProfile } from '../hooks/useProfile';
import { useSocketContext } from '../hooks/useSocketContext';
import Swal from 'sweetalert2';

export default function SupportTicketDetail() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { socket, isConnected } = useSocketContext();
  const [ticket, setTicket] = useState<TicketWithMessages | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ticketId) {
      loadTicket();
    }
  }, [ticketId]);

  useEffect(() => {
    scrollToBottom();
  }, [ticket?.messages]);

  // ✅ OPTIMIZED: Real-time updates using WebSocket (Socket.IO)
  useEffect(() => {
    if (!socket || !isConnected || !ticketId) return;

    console.log('🔌 Subscribing to support ticket updates:', ticketId);

    // Join the ticket room
    socket.emit('support-ticket:join', ticketId);

    // Listen for new messages in real-time
    const handleNewMessage = (newMessage: TicketMessage) => {
      console.log('📨 Received new message via socket:', newMessage);
      
      setTicket((prev) => {
        if (!prev) return prev;
        
        // Avoid duplicate messages
        const messageExists = prev.messages.some(m => m.id === newMessage.id);
        if (messageExists) return prev;
        
        return {
          ...prev,
          messages: [...prev.messages, newMessage],
          updated_at: new Date().toISOString()
        };
      });
      
      // Auto-scroll to new message
      setTimeout(scrollToBottom, 100);
    };

    // Listen for status updates in real-time
    const handleStatusUpdate = (data: { status: TicketStatus; updated_at: string; resolved_at?: string; closed_at?: string }) => {
      console.log('📊 Received status update via socket:', data);
      
      setTicket((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          status: data.status,
          updated_at: data.updated_at,
          resolved_at: data.resolved_at || prev.resolved_at,
          closed_at: data.closed_at || prev.closed_at
        };
      });
    };

    // Register socket event listeners
    socket.on('support-ticket:new-message', handleNewMessage);
    socket.on('support-ticket:status-update', handleStatusUpdate);

    // Cleanup on unmount or when dependencies change
    return () => {
      console.log('🔌 Unsubscribing from support ticket updates:', ticketId);
      socket.emit('support-ticket:leave', ticketId);
      socket.off('support-ticket:new-message', handleNewMessage);
      socket.off('support-ticket:status-update', handleStatusUpdate);
    };
  }, [socket, isConnected, ticketId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadTicket = async () => {
    if (!ticketId) return;
    
    setIsLoading(true);
    try {
      const data = await SupportTicketService.getTicketById(ticketId);
      setTicket(data);
    } catch (error) {
      console.error('Failed to load ticket:', error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to load ticket details'
      });
      navigate('/support-tickets');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!message.trim() || !ticketId) return;

    setIsSendingMessage(true);
    try {
      const newMessage = await SupportTicketService.addMessage(ticketId, message);
      
      // Optimistically add message to UI immediately
      if (ticket) {
        setTicket({
          ...ticket,
          messages: [...ticket.messages, newMessage]
        });
      }
      
      // ✅ OPTIMIZED: Emit socket event to notify other users in real-time
      if (socket && isConnected) {
        socket.emit('support-ticket:message-sent', {
          ticketId,
          message: newMessage
        });
      }
      
      setMessage('');
      scrollToBottom();
    } catch (error) {
      console.error('Failed to send message:', error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to send message'
      });
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleStatusChange = async (newStatus: TicketStatus) => {
    if (!ticketId || !ticket) return;

    const result = await Swal.fire({
      title: 'Change Ticket Status?',
      text: `Are you sure you want to mark this ticket as ${newStatus.replace('_', ' ')}?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, change status',
      cancelButtonText: 'Cancel'
    });

    if (!result.isConfirmed) return;

    setIsUpdatingStatus(true);
    try {
      const updatedTicket = await SupportTicketService.updateTicketStatus(ticketId, newStatus);
      setTicket({
        ...ticket,
        ...updatedTicket
      });

      Swal.fire({
        icon: 'success',
        title: 'Status Updated',
        text: `Ticket status changed to ${newStatus.replace('_', ' ')}`,
        timer: 2000,
        showConfirmButton: false
      });
    } catch (error) {
      console.error('Failed to update status:', error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to update ticket status'
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const getStatusBadge = (status: TicketStatus) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      in_progress: 'bg-blue-100 text-blue-800 border-blue-200',
      resolved: 'bg-green-100 text-green-800 border-green-200',
      closed: 'bg-gray-100 text-gray-800 border-gray-200',
      cancelled: 'bg-red-100 text-red-800 border-red-200'
    };

    const labels = {
      pending: 'Pending',
      in_progress: 'In Progress',
      resolved: 'Resolved',
      closed: 'Closed',
      cancelled: 'Cancelled'
    };

    return (
      <span className={`px-4 py-2 rounded-full text-sm font-medium border ${styles[status]}`}>
        {labels[status]}
      </span>
    );
  };

  const getPriorityColor = (priority: string) => {
    const colors = {
      low: 'text-green-600',
      medium: 'text-blue-600',
      high: 'text-orange-600',
      urgent: 'text-red-600'
    };
    return colors[priority as keyof typeof colors] || 'text-gray-600';
  };

  const isMessageFromCurrentUser = (msg: TicketMessage) => {
    return msg.user_id === profile?.id;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-5xl text-blue-600 mb-4"></i>
          <p className="text-gray-600 text-lg">Loading ticket details...</p>
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <i className="fas fa-exclamation-circle text-5xl text-red-600 mb-4"></i>
          <p className="text-gray-600 text-lg">Ticket not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/support-tickets')}
                className="text-gray-600 hover:text-gray-900 transition-colors"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h1 className="text-2xl font-bold text-gray-900">
                    {ticket.ticket_number}
                  </h1>
                  {getStatusBadge(ticket.status)}
                </div>
                <p className="text-gray-600">{ticket.subject}</p>
              </div>
            </div>

            {/* Status Actions */}
            <div className="flex items-center gap-2">
              {ticket.status === 'pending' && (
                <button
                  onClick={() => handleStatusChange('in_progress')}
                  disabled={isUpdatingStatus}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  <i className="fas fa-play mr-2"></i>
                  Start Progress
                </button>
              )}
              {ticket.status === 'in_progress' && (
                <button
                  onClick={() => handleStatusChange('resolved')}
                  disabled={isUpdatingStatus}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                >
                  <i className="fas fa-check mr-2"></i>
                  Mark Resolved
                </button>
              )}
              {ticket.status === 'resolved' && (
                <button
                  onClick={() => handleStatusChange('closed')}
                  disabled={isUpdatingStatus}
                  className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50"
                >
                  <i className="fas fa-times-circle mr-2"></i>
                  Close Ticket
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content - Messages */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-sm overflow-hidden flex flex-col" style={{ height: 'calc(100vh - 250px)' }}>
              {/* Messages Container */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {ticket.messages.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <i className="fas fa-comments text-5xl text-gray-300 mb-4"></i>
                      <p className="text-gray-500">No messages yet. Start the conversation!</p>
                    </div>
                  </div>
                ) : (
                  <>
                    {ticket.messages.map((msg, index) => {
                      const isFromCurrentUser = isMessageFromCurrentUser(msg);
                      const showAvatar = index === 0 || ticket.messages[index - 1].user_id !== msg.user_id;

                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isFromCurrentUser ? 'justify-end' : 'justify-start'}`}
                        >
                          <div className={`flex gap-3 max-w-[70%] ${isFromCurrentUser ? 'flex-row-reverse' : 'flex-row'}`}>
                            {/* Avatar */}
                            {showAvatar ? (
                              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold flex-shrink-0 ${
                                isFromCurrentUser ? 'bg-blue-600' : 'bg-gray-600'
                              }`}>
                                {msg.user?.name?.charAt(0).toUpperCase() || 'U'}
                              </div>
                            ) : (
                              <div className="w-10"></div>
                            )}

                            {/* Message Content */}
                            <div className={`flex flex-col ${isFromCurrentUser ? 'items-end' : 'items-start'}`}>
                              {showAvatar && (
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-sm font-medium text-gray-900">
                                    {isFromCurrentUser ? 'You' : msg.user?.name || 'Unknown'}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    {format(new Date(msg.created_at), 'MMM d, h:mm a')}
                                  </span>
                                </div>
                              )}
                              <div
                                className={`px-4 py-3 rounded-2xl ${
                                  isFromCurrentUser
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-100 text-gray-900'
                                }`}
                              >
                                <p className="text-sm whitespace-pre-wrap break-words">{msg.message}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {/* Message Input */}
              <div className="border-t border-gray-200 p-4 bg-gray-50">
                <form onSubmit={handleSendMessage} className="flex gap-3">
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Type your message..."
                    rows={2}
                    className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                    disabled={isSendingMessage || ticket.status === 'closed'}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage(e);
                      }
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!message.trim() || isSendingMessage || ticket.status === 'closed'}
                    className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {isSendingMessage ? (
                      <i className="fas fa-spinner fa-spin"></i>
                    ) : (
                      <i className="fas fa-paper-plane"></i>
                    )}
                    Send
                  </button>
                </form>
                {ticket.status === 'closed' && (
                  <p className="text-sm text-gray-500 mt-2">
                    <i className="fas fa-info-circle mr-1"></i>
                    This ticket is closed. Reopen it to continue the conversation.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Sidebar - Ticket Info */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Ticket Details</h3>
              
              <div className="space-y-4">
                {/* Priority */}
                <div>
                  <label className="text-sm font-medium text-gray-500">Priority</label>
                  <p className={`text-lg font-semibold ${getPriorityColor(ticket.priority)}`}>
                    <i className="fas fa-flag mr-2"></i>
                    {ticket.priority.toUpperCase()}
                  </p>
                </div>

                {/* Creator */}
                <div>
                  <label className="text-sm font-medium text-gray-500">Created By</label>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                      {ticket.creator?.name?.charAt(0).toUpperCase() || 'U'}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{ticket.creator?.name || 'Unknown'}</p>
                      <p className="text-xs text-gray-500">{ticket.creator?.role}</p>
                    </div>
                  </div>
                </div>

                {/* Assigned To */}
                <div>
                  <label className="text-sm font-medium text-gray-500">Assigned To</label>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                      {ticket.assignee?.name?.charAt(0).toUpperCase() || 'U'}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{ticket.assignee?.name || 'Unknown'}</p>
                      <p className="text-xs text-gray-500">{ticket.assignee?.role}</p>
                    </div>
                  </div>
                </div>

                {/* Created Date */}
                <div>
                  <label className="text-sm font-medium text-gray-500">Created</label>
                  <p className="text-sm text-gray-900 mt-1">
                    {format(new Date(ticket.created_at), 'MMM d, yyyy h:mm a')}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true })}
                  </p>
                </div>

                {/* Updated Date */}
                <div>
                  <label className="text-sm font-medium text-gray-500">Last Updated</label>
                  <p className="text-sm text-gray-900 mt-1">
                    {format(new Date(ticket.updated_at), 'MMM d, yyyy h:mm a')}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatDistanceToNow(new Date(ticket.updated_at), { addSuffix: true })}
                  </p>
                </div>

                {/* Resolved Date */}
                {ticket.resolved_at && (
                  <div>
                    <label className="text-sm font-medium text-gray-500">Resolved</label>
                    <p className="text-sm text-gray-900 mt-1">
                      {format(new Date(ticket.resolved_at), 'MMM d, yyyy h:mm a')}
                    </p>
                  </div>
                )}

                {/* Closed Date */}
                {ticket.closed_at && (
                  <div>
                    <label className="text-sm font-medium text-gray-500">Closed</label>
                    <p className="text-sm text-gray-900 mt-1">
                      {format(new Date(ticket.closed_at), 'MMM d, yyyy h:mm a')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
