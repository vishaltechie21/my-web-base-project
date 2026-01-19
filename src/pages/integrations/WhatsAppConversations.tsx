import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { metaSocket } from '../../lib/socket';
import { timelineService } from '../../services/timelineService';
import { whatsappService } from '../../services/whatsappService';
import { createWhatsAppTimelineEvent } from '../../utils/timelineUtils';
import axios from 'axios';
import { API_BASE_URL } from '../../api';

interface Conversation {
  lead_id: string;
  name: string;
  phoneNumber: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
}

interface Message {
  id: string;
  sender: 'lead' | 'agent';
  message: string;
  timestamp: string;
  type: string;
}

export default function WhatsAppConversations() {
  const { data: profile } = useProfile();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedLead, setSelectedLead] = useState<Conversation | null>(null);
  const [chatHistory, setChatHistory] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchingHistory, setFetchingHistory] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [sessionMessage, setSessionMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // Socket connection and global message listener
  useEffect(() => {
    const socket = metaSocket.getSocket();
    if (!socket) {
      metaSocket.connect();
      return;
    }

    setSocketConnected(metaSocket.isConnected());

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    const onMessageReceived = (data: any) => {
      console.log('📬 Live Chat: Global message received', data);

      // 1. Update/Add to conversations list
      setConversations(prev => {
        const leadId = data.lead_id;
        const exists = prev.find(c => c.lead_id === leadId);

        const newConv: Conversation = {
          lead_id: leadId,
          name: data.full_name || 'Known Lead',
          phoneNumber: data.phone_number,
          lastMessage: data.message,
          lastMessageTime: new Date().toISOString(),
          unreadCount: (exists?.unreadCount || 0) + (selectedLead?.lead_id === leadId ? 0 : 1)
        };

        const filtered = prev.filter(c => c.lead_id !== leadId);
        return [newConv, ...filtered];
      });

      // 2. If it's for the currently selected lead, update chat history
      if (selectedLead && data.lead_id === selectedLead.lead_id) {
        setChatHistory(prev => [...prev, {
          id: Math.random().toString(36),
          sender: 'lead',
          message: data.message,
          timestamp: new Date().toLocaleString([], { hour: '2-digit', minute: '2-digit' }),
          type: 'text'
        }]);
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('whatsapp-message-received', onMessageReceived);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('whatsapp-message-received', onMessageReceived);
    };
  }, [selectedLead, setConversations]);


  // Initial load: Fetch conversations (leads with whatsapp_data)
  useEffect(() => {
    const fetchConversations = async () => {
      if (!profile) return;
      setLoading(true);
      try {
        // 1. Fetch from whatsapp_data
        const { data: whatsappItems, error: waError } = await supabase
          .from('whatsapp_data')
          .select('phone_number, updated_at, last_message_sent_at')
          .order('updated_at', { ascending: false });

        if (waError) throw waError;

        if (!whatsappItems || whatsappItems.length === 0) {
          setConversations([]);
          setLoading(false);
          return;
        }

        // 2. Fetch leads for these phone numbers
        const phoneNumbers = whatsappItems.map(item => item.phone_number);

        // We need to match phones. Since we use ilike in lead_whatsapp, we do a best effort here.
        // For a clean list, we'll fetch leads that contain these numbers.
        const { data: leads, error: leadError } = await supabase
          .from('leads')
          .select('id, full_name, phone, mobile')
          .or(phoneNumbers.map(p => `phone.ilike.%${p}%,mobile.ilike.%${p}%`).join(','));

        if (leadError) throw leadError;

        // 3. Map them together
        const formatted: Conversation[] = whatsappItems.map((item: any) => {
          // Find first lead that matches this phone
          const lead = leads?.find(l =>
            l.phone?.includes(item.phone_number) || l.mobile?.includes(item.phone_number)
          );

          return {
            lead_id: lead?.id || `unlinked-${item.phone_number}`,
            name: lead?.full_name || `Unknown (${item.phone_number})`,
            phoneNumber: item.phone_number,
            lastMessage: 'View chat history',
            lastMessageTime: item.updated_at || item.last_message_sent_at || new Date().toISOString(),
            unreadCount: 0
          };
        });

        setConversations(formatted);
      } catch (err) {
        console.error('Error fetching conversations:', err);
      } finally {
        setLoading(false);
      }
    };


    fetchConversations();
  }, [profile]);

  // Fetch history when selecting a lead
  useEffect(() => {
    const fetchHistory = async () => {
      if (!selectedLead) return;
      setFetchingHistory(true);
      try {
        let messages: any[] = [];
        let usedMetadata = false;

        // 1. Try fetching from whatsapp_data metadata.messages
        try {
          const { data, error } = await supabase
            .from('whatsapp_data')
            .select('metadata')
            .eq('phone_number', selectedLead.phoneNumber)
            .single();

          if (!error && data?.metadata?.messages && Array.isArray(data.metadata.messages)) {
            messages = data.metadata.messages;
            usedMetadata = true;
          }
        } catch (e) {
          // Ignore error
        }

        if (usedMetadata) {
           const history: Message[] = messages.map((m: any) => ({
            id: m.id,
            sender: m.direction === 'incoming' ? 'lead' : 'agent',
            message: m.message || '',
            timestamp: new Date(m.timestamp || Date.now()).toLocaleString([], {
              month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            }),
            type: m.type || 'text'
           }));
           setChatHistory(history);
        } else {
          // 2. Fallback to timeline events
          const events = await timelineService.getLeadTimelineEvents(selectedLead.lead_id);
          const history: Message[] = events
            .filter((e: any) => {
              const meta = e.metadata as any;
              return meta?.platform === 'whatsapp' || e.title?.toLowerCase().includes('whatsapp');
            })
            .map((e: any) => ({
              id: e.id,
              sender: (e.event_subtype === 'email_received' || e.event_subtype === 'whatsapp_received' || e.title?.toLowerCase().includes('received') ? 'lead' : 'agent') as 'lead' | 'agent',
              message: ((e.metadata as any)?.message_content as string) || e.description || '',
              timestamp: new Date(e.event_date || Date.now()).toLocaleString([], {
                month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
              }),
              type: 'text'
            }));
          setChatHistory(history);
        }

        // Reset unread for this lead
        setConversations(prev => prev.map(c =>
          c.lead_id === selectedLead.lead_id ? { ...c, unreadCount: 0 } : c
        ));
      } catch (err) {
        console.error('Error fetching history:', err);
      } finally {
        setFetchingHistory(false);
      }
    };
    fetchHistory();
  }, [selectedLead]);

  const handleSendMessage = async () => {
    if (!sessionMessage.trim() || !selectedLead || sending) return;

    setSending(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/api/whatsapp/send`, {
        phoneNumber: selectedLead.phoneNumber,
        message: sessionMessage
      });

      if (response.data.success) {
        // Add locally
        const newMessage: Message = {
          id: Math.random().toString(36),
          sender: 'agent',
          message: sessionMessage,
          timestamp: new Date().toLocaleString([], { hour: '2-digit', minute: '2-digit' }),
          type: 'text'
        };
        setChatHistory(prev => [...prev, newMessage]);

        // Log to timeline
        await createWhatsAppTimelineEvent(
          selectedLead.lead_id,
          selectedLead.phoneNumber,
          'message_sent',
          sessionMessage
        );

        setSessionMessage('');

        // Update sidebar
        setConversations(prev => {
          const exists = prev.find(c => c.lead_id === selectedLead.lead_id);
          const newConv = {
            ...selectedLead,
            lastMessage: sessionMessage,
            lastMessageTime: new Date().toISOString()
          };
          const filtered = prev.filter(c => c.lead_id !== selectedLead.lead_id);
          return [newConv, ...filtered];
        });
      }
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setSending(false);
    }
  };

  const filteredConversations = conversations.filter(c =>
    c.name.toLowerCase().includes(searchText.toLowerCase()) ||
    c.phoneNumber.includes(searchText)
  );

  return (
    <div className="flex h-[calc(100vh-120px)] bg-white rounded-2xl shadow-2xl overflow-hidden border border-neutral-200">
      {/* SIDEBAR */}
      <div className="w-1/3 border-r border-neutral-100 flex flex-col bg-neutral-50/50">
        <div className="p-6 bg-white border-b border-neutral-100">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-neutral-800 flex items-center">
              <i className="fab fa-whatsapp text-green-500 mr-3 text-3xl"></i>
              WhatsApp
            </h1>
            <div className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-wider ${socketConnected ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
              {socketConnected ? '• CONNECTED' : '• RECONNECTING'}
            </div>
          </div>

          <div className="relative">
            <input
              type="text"
              placeholder="Search conversations..."
              className="w-full pl-10 pr-4 py-3 bg-neutral-100 rounded-xl border-none focus:ring-2 focus:ring-primary/20 transition-all outline-none text-sm"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full text-neutral-400 space-y-4">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
              <span className="text-xs font-medium uppercase tracking-widest">Loading Chats</span>
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-neutral-400 p-8 text-center">
              <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                <i className="fas fa-comments text-2xl"></i>
              </div>
              <p className="text-sm">No conversations found</p>
            </div>
          ) : (
            filteredConversations.map(conv => (
              <div
                key={conv.lead_id}
                onClick={() => setSelectedLead(conv)}
                className={`flex items-center p-5 cursor-pointer transition-all border-b border-neutral-50 hover:bg-white active:scale-[0.98] ${selectedLead?.lead_id === conv.lead_id ? 'bg-white border-l-4 border-l-primary shadow-sm' : ''}`}
              >
                <div className="relative">
                  <div className="w-14 h-14 bg-gradient-to-tr from-primary to-blue-400 rounded-2xl flex items-center justify-center text-white font-bold text-xl shadow-md uppercase">
                    {conv.name[0]}
                  </div>
                  {conv.unreadCount > 0 && (
                    <div className="absolute -top-1 -right-1 bg-green-500 text-white text-[10px] font-bold w-6 h-6 rounded-full flex items-center justify-center border-2 border-white">
                      {conv.unreadCount}
                    </div>
                  )}
                </div>

                <div className="ml-4 flex-1 min-w-0">
                  <div className="flex justify-between items-start mb-1">
                    <h3 className={`font-semibold text-neutral-800 truncate ${conv.unreadCount > 0 ? 'text-neutral-950 font-bold' : ''}`}>
                      {conv.name}
                    </h3>
                    <span className="text-[10px] text-neutral-400 whitespace-nowrap font-medium uppercase">
                      {new Date(conv.lastMessageTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="flex items-center text-sm">
                    <p className={`truncate flex-1 ${conv.unreadCount > 0 ? 'text-neutral-900 font-medium' : 'text-neutral-500'}`}>
                      {conv.lastMessage}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* CHAT WINDOW */}
      <div className="flex-1 flex flex-col bg-[#F0F2F5] relative">
        {!selectedLead ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-12">
            <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center shadow-xl mb-6 text-green-500">
              <i className="fab fa-whatsapp text-5xl"></i>
            </div>
            <h2 className="text-2xl font-bold text-neutral-800 mb-2">WhatsApp for Business</h2>
            <p className="text-neutral-500 max-w-sm">
              Select a lead from the sidebar to start corresponding with them in real-time.
            </p>
            <div className="mt-8 flex items-center text-[10px] text-neutral-400 font-bold tracking-widest uppercase">
              <i className="fas fa-lock mr-2 text-[8px]"></i> End-to-end encrypted
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="px-6 py-4 bg-[#F0F2F5] border-b border-neutral-200 flex items-center justify-between z-10 shadow-sm backdrop-blur-sm bg-opacity-90">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-sm">
                  {selectedLead.name[0]}
                </div>
                <div className="ml-4">
                  <h2 className="font-bold text-neutral-800">{selectedLead.name}</h2>
                  <p className="text-xs text-neutral-500 flex items-center font-medium">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full mr-1.5"></span>
                    {selectedLead.phoneNumber}
                  </p>
                </div>
              </div>
              <div className="flex space-x-2">
                <button className="w-10 h-10 rounded-full hover:bg-neutral-200 transition-colors flex items-center justify-center text-neutral-500">
                  <i className="fas fa-search"></i>
                </button>
                <button className="w-10 h-10 rounded-full hover:bg-neutral-200 transition-colors flex items-center justify-center text-neutral-500">
                  <i className="fas fa-ellipsis-v"></i>
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-8 bg-[url('https://user-images.githubusercontent.com/15075759/28719144-86dc0f70-73b1-11e7-911d-60d70fcded21.png')] bg-repeat">
              {fetchingHistory ? (
                <div className="flex items-center justify-center h-full">
                  <div className="animate-pulse bg-white/50 backdrop-blur-md px-6 py-3 rounded-full flex items-center space-x-3 text-neutral-600 font-medium">
                    <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <span>Fetching History</span>
                  </div>
                </div>
              ) : chatHistory.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-neutral-400 space-y-4">
                  <div className="bg-white/80 p-6 rounded-2xl shadow-sm text-center">
                    <p className="text-sm font-medium">No messages yet.</p>
                    <p className="text-[10px] mt-1 text-neutral-400">Say hello to get things started!</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {chatHistory.map((msg, i) => (
                    <div
                      key={msg.id || i}
                      className={`flex ${msg.sender === 'agent' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[70%] px-4 py-2.5 rounded-2xl shadow-sm relative group animate-in slide-in-from-bottom-2 ${msg.sender === 'agent'
                          ? 'bg-[#D9FDD3] text-neutral-800 rounded-tr-none'
                          : 'bg-white text-neutral-800 rounded-tl-none'
                          }`}
                      >
                        <p className="text-[14.2px] leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                        <div className={`text-[10px] mt-1 flex items-center justify-end ${msg.sender === 'agent' ? 'text-green-600' : 'text-neutral-400'}`}>
                          <span className="font-medium">{msg.timestamp}</span>
                          {msg.sender === 'agent' && (
                            <i className="fas fa-check-double ml-1 text-[8px]"></i>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
              )}
            </div>

            {/* Input Area */}
            <div className="p-4 bg-[#F0F2F5] flex items-end relative space-x-3">
              <button className="mb-2 w-10 h-10 rounded-full hover:bg-neutral-200 text-neutral-500 transition-colors flex items-center justify-center text-xl">
                <i className="far fa-smile"></i>
              </button>
              <button className="mb-2 w-10 h-10 rounded-full hover:bg-neutral-200 text-neutral-500 transition-colors flex items-center justify-center text-xl">
                <i className="fas fa-plus"></i>
              </button>
              <div className="flex-1 bg-white rounded-2xl px-4 py-3 shadow-sm">
                <textarea
                  placeholder="Type a message..."
                  className="w-full bg-transparent border-none focus:ring-0 outline-none resize-none max-h-32 text-sm text-neutral-700 custom-scrollbar"
                  rows={1}
                  value={sessionMessage}
                  onChange={(e) => {
                    setSessionMessage(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = e.target.scrollHeight + 'px';
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                />
              </div>
              <button
                onClick={handleSendMessage}
                disabled={sending || !sessionMessage.trim()}
                className={`mb-1 w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg transition-all active:scale-95 ${sending || !sessionMessage.trim() ? 'bg-neutral-300 scale-95' : 'bg-green-500 hover:bg-green-600 hover:-translate-y-0.5'
                  }`}
              >
                {sending ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <i className="fas fa-paper-plane text-lg translate-x-px"></i>
                )}
              </button>
            </div>
          </>
        )}
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #d1d5db;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #9ca3af;
        }
      `}</style>
    </div>
  );
}
