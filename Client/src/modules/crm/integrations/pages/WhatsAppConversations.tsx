import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import axios from 'axios';
import { supabase } from '@core/supabase/client';
import { useProfile } from '@shared/hooks/useProfile';
import { metaSocket } from '@core/realtime/socket';
import { timelineService } from '@shared/api/timelineService';
import { createWhatsAppTimelineEvent } from '@crm/activities/utils/timelineUtils';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { whatsappService, type WhatsAppTemplate } from '@crm/integrations/api/whatsappService';
import {
  clearWhatsAppDraft,
  readWhatsAppDraft,
  whatsappNumber,
  type WhatsAppDraft,
} from '@shared/utils/whatsapp';

interface Conversation {
  lead_id: string;
  name: string;
  phoneNumber: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  source?: 'crm' | 'hospital' | 'hrms' | 'other';
}

interface Message {
  id: string;
  sender: 'lead' | 'agent';
  message: string;
  timestamp: string;
  type: string;
}

interface SocketMessage {
  lead_id: string;
  full_name?: string;
  phone_number: string;
  message: string;
  [key: string]: unknown;
}

interface MessageMetadata {
  id: string;
  direction: string;
  message: string;
  timestamp: string;
  type: string;
}

const SOURCE_LABELS: Record<string, string> = {
  hospital: 'Hospital',
  hrms: 'HRMS',
  crm: 'CRM',
  other: 'App',
};

function last10(phone: string | null | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function isRealLeadId(id: string): boolean {
  return Boolean(id) && !id.startsWith('unlinked-') && !id.startsWith('contact-') && !id.startsWith('draft-');
}

export default function WhatsAppConversations() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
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
  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [incomingDraft, setIncomingDraft] = useState<WhatsAppDraft | null>(null);

  // New chat modal-less inline input
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState('');
  const [newChatName, setNewChatName] = useState('');

  // Optional template sender (needed for Meta API outside 24h window)
  const [templatePanelOpen, setTemplatePanelOpen] = useState(false);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [templateParamsText, setTemplateParamsText] = useState('');

  const draftAppliedRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Check WhatsApp Cloud API configuration status (non-blocking)
  useEffect(() => {
    let active = true;
    axios
      .get(`${API_BASE_URL}/api/whatsapp/status`, { headers: getAuthHeaders() })
      .then((res) => {
        if (!active) return;
        const data = res.data?.data ?? res.data;
        const configured =
          typeof data?.configured === 'boolean'
            ? data.configured
            : Boolean(res.data?.success && !data?.missing?.length);
        setApiConfigured(configured);
      })
      .catch(() => {
        if (active) setApiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // Socket connection and global message listener (preserved from existing integration)
  useEffect(() => {
    const socket = metaSocket.getSocket();
    if (!socket) {
      metaSocket.connect();
      return;
    }

    setSocketConnected(metaSocket.isConnected());

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    const onMessageReceived = (data: SocketMessage) => {
      setConversations((prev) => {
        const leadId = data.lead_id;
        const exists = prev.find((c) => c.lead_id === leadId);

        const newConv: Conversation = {
          lead_id: leadId,
          name: data.full_name || exists?.name || 'Known Lead',
          phoneNumber: data.phone_number,
          lastMessage: data.message,
          lastMessageTime: new Date().toISOString(),
          unreadCount: (exists?.unreadCount || 0) + (selectedLead?.lead_id === leadId ? 0 : 1),
          source: exists?.source || 'crm',
        };

        const filtered = prev.filter((c) => c.lead_id !== leadId);
        return [newConv, ...filtered];
      });

      if (selectedLead && (data.lead_id === selectedLead.lead_id || last10(data.phone_number) === last10(selectedLead.phoneNumber))) {
        setChatHistory((prev) => [
          ...prev,
          {
            id: Math.random().toString(36),
            sender: 'lead',
            message: data.message,
            timestamp: new Date().toLocaleString([], { hour: '2-digit', minute: '2-digit' }),
            type: 'text',
          },
        ]);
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
  }, [selectedLead]);

  // Initial load: try authenticated org-scoped endpoint, fallback to legacy Supabase query
  useEffect(() => {
    const fetchConversations = async () => {
      if (!profile) return;
      setLoading(true);
      try {
        try {
          const response = await axios.get(`${API_BASE_URL}/api/whatsapp/conversations`, {
            headers: getAuthHeaders(),
          });
          if (response.data?.success && Array.isArray(response.data.data)) {
            setConversations(response.data.data);
            return;
          }
        } catch {
          // Fall back to existing CRM Supabase lookup so legacy deployments never break
        }

        const { data: whatsappItems, error: waError } = await supabase
          .from('whatsapp_data')
          .select('phone_number, updated_at, last_message_sent_at')
          .order('updated_at', { ascending: false });

        if (waError) throw waError;

        if (!whatsappItems || whatsappItems.length === 0) {
          setConversations([]);
          return;
        }

        const phoneNumbers = whatsappItems.map((item) => item.phone_number);
        const { data: leads, error: leadError } = await supabase
          .from('leads')
          .select('id, full_name, phone, mobile')
          .or(phoneNumbers.map((p) => `phone.ilike.%${p}%,mobile.ilike.%${p}%`).join(','));

        if (leadError) throw leadError;

        const formatted: Conversation[] = whatsappItems.map((item) => {
          const lead = leads?.find(
            (l) => l.phone?.includes(item.phone_number) || l.mobile?.includes(item.phone_number),
          );
          return {
            lead_id: lead?.id || `unlinked-${item.phone_number}`,
            name: lead?.full_name || `Unknown (${item.phone_number})`,
            phoneNumber: item.phone_number,
            lastMessage: 'View chat history',
            lastMessageTime: item.updated_at || item.last_message_sent_at || new Date().toISOString(),
            unreadCount: 0,
            source: lead ? 'crm' : 'other',
          };
        });

        setConversations(formatted);
      } catch (err) {
        console.error('Error fetching conversations:', err);
      } finally {
        setLoading(false);
      }
    };

    void fetchConversations();
  }, [profile]);

  // Apply incoming draft (from Hospital / HRMS / CRM WhatsAppButton or URL params) once conversations load
  useEffect(() => {
    if (loading || draftAppliedRef.current) return;

    const storedDraft = readWhatsAppDraft();
    const queryPhone = searchParams.get('phone');
    const queryName = searchParams.get('name');
    const querySource = searchParams.get('source') as WhatsAppDraft['source'] | null;
    const queryText = searchParams.get('text');

    if (!storedDraft && !queryPhone && !queryText) return;

    const mergedDraft: WhatsAppDraft = {
      phone: queryPhone ?? storedDraft?.phone ?? null,
      name: queryName ?? storedDraft?.name ?? null,
      message: queryText ?? storedDraft?.message ?? '',
      source: querySource ?? storedDraft?.source ?? 'other',
      label: storedDraft?.label,
      returnTo: storedDraft?.returnTo,
    };

    draftAppliedRef.current = true;
    setIncomingDraft(mergedDraft);
    if (mergedDraft.message) {
      setSessionMessage(mergedDraft.message);
    }

    const normalized = whatsappNumber(mergedDraft.phone);
    if (normalized) {
      const targetLast10 = last10(normalized);
      const existing = conversations.find((c) => last10(c.phoneNumber) === targetLast10);
      if (existing) {
        setSelectedLead(existing);
      } else {
        const draftConv: Conversation = {
          lead_id: `draft-${normalized}`,
          name: mergedDraft.name?.trim() || `+${normalized}`,
          phoneNumber: `+${normalized}`,
          lastMessage: mergedDraft.message || 'New message',
          lastMessageTime: new Date().toISOString(),
          unreadCount: 0,
          source: mergedDraft.source,
        };
        setConversations((prev) => [draftConv, ...prev]);
        setSelectedLead(draftConv);
      }
    } else if (mergedDraft.message) {
      // Short or missing phone number (e.g., test record "12345"): prompt user to enter a valid number
      setNewChatName(mergedDraft.name?.trim() || '');
      setNewChatPhone(mergedDraft.phone?.trim() || '');
      setNewChatOpen(true);
    }

    clearWhatsAppDraft();
  }, [loading, conversations, searchParams]);

  // Fetch history when selecting a conversation
  useEffect(() => {
    const fetchHistory = async () => {
      if (!selectedLead) return;
      setFetchingHistory(true);
      try {
        let messages: MessageMetadata[] = [];
        let usedMetadata = false;

        // 1. Try authenticated org-scoped endpoint
        try {
          const response = await axios.get(`${API_BASE_URL}/api/whatsapp/messages`, {
            params: { phone: selectedLead.phoneNumber },
            headers: getAuthHeaders(),
          });
          if (response.data?.success && Array.isArray(response.data.data)) {
            messages = response.data.data;
            usedMetadata = true;
          }
        } catch {
          // Fallback to legacy direct Supabase query below
        }

        // 2. Fallback: existing direct supabase metadata lookup
        if (!usedMetadata) {
          try {
            const { data, error } = await supabase
              .from('whatsapp_data')
              .select('metadata')
              .eq('phone_number', selectedLead.phoneNumber)
              .maybeSingle();

            if (!error && data?.metadata) {
              const metadata = data.metadata as unknown as { messages?: MessageMetadata[] };
              if (metadata?.messages && Array.isArray(metadata.messages)) {
                messages = metadata.messages;
                usedMetadata = true;
              }
            }
          } catch {
            // ignore
          }
        }

        if (usedMetadata) {
          const history: Message[] = messages.map((m: MessageMetadata) => ({
            id: m.id,
            sender: m.direction === 'incoming' ? 'lead' : 'agent',
            message: m.message || '',
            timestamp: new Date(m.timestamp || Date.now()).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
            type: m.type || 'text',
          }));
          setChatHistory(history);
        } else if (isRealLeadId(selectedLead.lead_id)) {
          // 3. Fallback to CRM timeline events for real leads
          const events = await timelineService.getLeadTimelineEvents(selectedLead.lead_id);
          const history: Message[] = events
            .filter((e) => {
              const meta = e.metadata as { platform?: string; message_content?: string };
              return meta?.platform === 'whatsapp' || e.title?.toLowerCase().includes('whatsapp');
            })
            .map((e) => ({
              id: e.id,
              sender: (e.event_subtype === 'email_received' || e.event_subtype === 'whatsapp_received' || e.title?.toLowerCase().includes('received') ? 'lead' : 'agent') as 'lead' | 'agent',
              message: ((e.metadata as { message_content?: string })?.message_content) || e.description || '',
              timestamp: new Date(e.event_date || Date.now()).toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              }),
              type: 'text',
            }));
          setChatHistory(history);
        } else {
          setChatHistory([]);
        }

        setConversations((prev) =>
          prev.map((c) => (c.lead_id === selectedLead.lead_id ? { ...c, unreadCount: 0 } : c)),
        );
      } catch (err) {
        console.error('Error fetching history:', err);
      } finally {
        setFetchingHistory(false);
      }
    };
    void fetchHistory();
  }, [selectedLead]);

  const loadTemplates = useCallback(async () => {
    if (templates.length > 0) return;
    setTemplatesLoading(true);
    try {
      const res = await whatsappService.getTemplates();
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
      setTemplates(list);
    } catch {
      toast.error('Could not load WhatsApp templates. Check API configuration.');
    } finally {
      setTemplatesLoading(false);
    }
  }, [templates.length]);

  const handleToggleTemplates = () => {
    const next = !templatePanelOpen;
    setTemplatePanelOpen(next);
    if (next) void loadTemplates();
  };

  const handleStartNewChat = () => {
    const normalized = whatsappNumber(newChatPhone);
    if (!normalized) {
      toast.warning('Enter a valid 10-digit or international mobile number');
      return;
    }
    const existing = conversations.find((c) => last10(c.phoneNumber) === last10(normalized));
    if (existing) {
      setSelectedLead(existing);
    } else {
      const conv: Conversation = {
        lead_id: `draft-${normalized}`,
        name: newChatName.trim() || `+${normalized}`,
        phoneNumber: `+${normalized}`,
        lastMessage: 'New conversation',
        lastMessageTime: new Date().toISOString(),
        unreadCount: 0,
        source: 'other',
      };
      setConversations((prev) => [conv, ...prev]);
      setSelectedLead(conv);
    }
    setNewChatPhone('');
    setNewChatName('');
    setNewChatOpen(false);
  };

  const handleCopyMessage = async () => {
    if (!sessionMessage.trim()) return;
    try {
      await navigator.clipboard.writeText(sessionMessage);
      toast.success('Message copied to clipboard');
    } catch {
      toast.error('Could not copy message');
    }
  };

  const handleSendMessage = async () => {
    if (!sessionMessage.trim() || !selectedLead || sending) return;

    setSending(true);
    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/whatsapp/send`,
        {
          phoneNumber: selectedLead.phoneNumber,
          message: sessionMessage,
          contactName: selectedLead.name,
        },
        { headers: getAuthHeaders() },
      );

      if (response.data.success) {
        const sentText = sessionMessage;
        setChatHistory((prev) => [
          ...prev,
          {
            id: response.data?.data?.messageId || Math.random().toString(36),
            sender: 'agent',
            message: sentText,
            timestamp: new Date().toLocaleString([], { hour: '2-digit', minute: '2-digit' }),
            type: 'text',
          },
        ]);

        // Preserve CRM timeline logging for real CRM leads
        if (isRealLeadId(selectedLead.lead_id)) {
          try {
            await createWhatsAppTimelineEvent(
              selectedLead.lead_id,
              selectedLead.phoneNumber,
              'message_sent',
              sentText,
            );
          } catch {
            // Non-fatal
          }
        }

        setSessionMessage('');
        toast.success('WhatsApp message sent');

        setConversations((prev) => {
          const updated: Conversation = {
            ...selectedLead,
            lastMessage: sentText,
            lastMessageTime: new Date().toISOString(),
          };
          return [updated, ...prev.filter((c) => c.lead_id !== selectedLead.lead_id)];
        });
      }
    } catch (error: unknown) {
      const apiErr = (error as { response?: { data?: { error?: string; errorCode?: string } } })?.response?.data;
      if (apiErr?.errorCode === 'NOT_CONFIGURED') {
        setApiConfigured(false);
        toast.error('WhatsApp API is not configured on the server yet.');
      } else {
        toast.error(apiErr?.error || 'Failed to send WhatsApp message');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSendTemplate = async () => {
    if (!selectedTemplate || !selectedLead || sending) return;
    setSending(true);
    try {
      const params = templateParamsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const response = await axios.post(
        `${API_BASE_URL}/api/whatsapp/send-template`,
        {
          phoneNumber: selectedLead.phoneNumber,
          templateName: selectedTemplate,
          templateParams: params,
          contactName: selectedLead.name,
        },
        { headers: getAuthHeaders() },
      );

      if (response.data.success) {
        const text = `Template: ${selectedTemplate}`;
        setChatHistory((prev) => [
          ...prev,
          {
            id: response.data?.data?.messageId || Math.random().toString(36),
            sender: 'agent',
            message: text,
            timestamp: new Date().toLocaleString([], { hour: '2-digit', minute: '2-digit' }),
            type: 'template',
          },
        ]);
        setTemplatePanelOpen(false);
        setTemplateParamsText('');
        toast.success('Template message sent');
      }
    } catch (error: unknown) {
      const apiErr = (error as { response?: { data?: { error?: string; errorCode?: string } } })?.response?.data;
      if (apiErr?.errorCode === 'NOT_CONFIGURED') setApiConfigured(false);
      toast.error(apiErr?.error || 'Failed to send template');
    } finally {
      setSending(false);
    }
  };

  const filteredConversations = conversations.filter(
    (c) =>
      c.name.toLowerCase().includes(searchText.toLowerCase()) ||
      c.phoneNumber.includes(searchText),
  );

  return (
    <div className="flex h-[calc(100vh-110px)] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      {apiConfigured === false && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-triangle-exclamation text-amber-600" aria-hidden="true" />
            <span>
              <strong>WhatsApp Business API is not configured yet.</strong> Set{' '}
              <code className="rounded bg-amber-100 px-1 font-mono text-[11px]">WHATSAPP_ACCESS_TOKEN</code>{' '}
              and{' '}
              <code className="rounded bg-amber-100 px-1 font-mono text-[11px]">WHATSAPP_PHONE_NUMBER_ID</code>{' '}
              on the server to deliver messages directly from here.
            </span>
          </div>
          {sessionMessage.trim() && (
            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              <i className="fa-regular fa-copy text-[10px]" aria-hidden="true" />
              Copy draft
            </button>
          )}
        </div>
      )}

      {incomingDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <i className="fab fa-whatsapp text-sm text-emerald-600" aria-hidden="true" />
            <span>
              Opened from <strong>{SOURCE_LABELS[incomingDraft.source || 'other']}</strong>
              {incomingDraft.name ? ` · ${incomingDraft.name}` : ''}
              {incomingDraft.phone ? ` (${incomingDraft.phone})` : ''} — review the pre-filled message and click Send.
            </span>
          </div>
          {incomingDraft.returnTo && (
            <button
              type="button"
              onClick={() => navigate(incomingDraft.returnTo!)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <i className="fa-solid fa-arrow-left text-[10px]" aria-hidden="true" />
              Back to {SOURCE_LABELS[incomingDraft.source || 'other']}
            </button>
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar conversations list */}
        <div
          className={`${
            selectedLead ? 'hidden md:flex' : 'flex'
          } w-full flex-col border-r border-neutral-200 bg-neutral-50/50 md:w-80 lg:w-96`}
        >
          <div className="border-b border-neutral-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h1 className="flex items-center text-base font-bold text-neutral-900">
                <i className="fab fa-whatsapp mr-2 text-xl text-emerald-500" aria-hidden="true" />
                WhatsApp View
              </h1>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewChatOpen((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100"
                  title="Start a chat with any phone number"
                >
                  <i className="fa-solid fa-plus text-[10px]" aria-hidden="true" />
                  New
                </button>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                    socketConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {socketConnected ? '• LIVE' : '• OFFLINE'}
                </span>
              </div>
            </div>

            {newChatOpen && (
              <div className="mb-3 space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-2.5">
                <input
                  type="text"
                  placeholder="Contact name (optional)"
                  className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                  value={newChatName}
                  onChange={(e) => setNewChatName(e.target.value)}
                />
                <div className="flex gap-1.5">
                  <input
                    type="tel"
                    placeholder="Mobile number (e.g. 9876543210)"
                    className="flex-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                    value={newChatPhone}
                    onChange={(e) => setNewChatPhone(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleStartNewChat();
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleStartNewChat}
                    className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Open
                  </button>
                </div>
              </div>
            )}

            <div className="relative">
              <input
                type="text"
                placeholder="Search name or phone..."
                className="w-full rounded-xl border border-neutral-200 bg-neutral-100 py-2 pl-9 pr-3 text-xs outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400" aria-hidden="true" />
            </div>
          </div>

          <div className="custom-scrollbar flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex h-full flex-col items-center justify-center space-y-3 text-neutral-400">
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span className="text-[11px] font-medium uppercase tracking-widest">Loading Chats</span>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-neutral-400">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100">
                  <i className="fas fa-comments text-xl" aria-hidden="true" />
                </div>
                <p className="text-xs font-medium text-neutral-600">No conversations yet</p>
                <p className="mt-1 text-[11px]">Click <strong>New</strong> above or use WhatsApp from any module.</p>
              </div>
            ) : (
              filteredConversations.map((conv) => (
                <div
                  key={conv.lead_id}
                  onClick={() => setSelectedLead(conv)}
                  className={`flex cursor-pointer items-center border-b border-neutral-100 px-4 py-3 transition-all hover:bg-white ${
                    selectedLead?.lead_id === conv.lead_id
                      ? 'border-l-4 border-l-emerald-500 bg-white shadow-2xs'
                      : ''
                  }`}
                >
                  <div className="relative shrink-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-sm font-bold uppercase text-white shadow-xs">
                      {(conv.name || '?')[0]}
                    </div>
                    {conv.unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-[9px] font-bold text-white">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>

                  <div className="ml-3 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-sm font-semibold text-neutral-900">{conv.name}</h3>
                      <span className="whitespace-nowrap text-[10px] font-medium text-neutral-400">
                        {new Date(conv.lastMessageTime).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      {conv.source && conv.source !== 'other' && (
                        <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.2 text-[9px] font-semibold uppercase text-neutral-600">
                          {SOURCE_LABELS[conv.source] || conv.source}
                        </span>
                      )}
                      <p className="truncate text-xs text-neutral-500">{conv.lastMessage}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat area */}
        <div className={`${selectedLead ? 'flex' : 'hidden md:flex'} relative flex-1 flex-col bg-[#F0F2F5]`}>
          {!selectedLead ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
              <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-white text-emerald-500 shadow-md">
                <i className="fab fa-whatsapp text-4xl" aria-hidden="true" />
              </div>
              <h2 className="mb-1.5 text-xl font-bold text-neutral-800">In-App WhatsApp View</h2>
              <p className="max-w-sm text-xs text-neutral-500">
                Select a conversation on the left, click <strong>New</strong>, or open WhatsApp from
                any Hospital, HRMS, or CRM screen to compose and send here.
              </p>
            </div>
          ) : (
            <>
              <div className="z-10 flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 shadow-2xs">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedLead(null)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100 md:hidden"
                    aria-label="Back to conversations"
                  >
                    <i className="fa-solid fa-arrow-left text-xs" aria-hidden="true" />
                  </button>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold uppercase text-white">
                    {(selectedLead.name || '?')[0]}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-neutral-900">{selectedLead.name}</h2>
                    <p className="flex items-center font-mono text-[11px] font-medium text-neutral-500">
                      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {selectedLead.phoneNumber}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleTemplates}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      templatePanelOpen
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    <i className="fa-solid fa-file-lines text-[11px]" aria-hidden="true" />
                    <span className="hidden sm:inline">Templates</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage()}
                    disabled={!sessionMessage.trim()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                    title="Copy draft text"
                  >
                    <i className="fa-regular fa-copy text-[11px]" aria-hidden="true" />
                    <span className="hidden sm:inline">Copy</span>
                  </button>
                </div>
              </div>

              {templatePanelOpen && (
                <div className="border-b border-neutral-200 bg-white px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[200px] flex-1">
                      <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                        Approved template (for initiating chats outside 24h window)
                      </label>
                      <select
                        value={selectedTemplate}
                        onChange={(e) => setSelectedTemplate(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                      >
                        <option value="">{templatesLoading ? 'Loading templates...' : 'Select a template'}</option>
                        {templates.map((t) => (
                          <option key={t.id || t.name} value={t.name}>
                            {t.name} ({t.status || 'APPROVED'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-[180px] flex-1">
                      <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                        Variables (comma-separated)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Rahul, INV-102, 500"
                        value={templateParamsText}
                        onChange={(e) => setTemplateParamsText(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!selectedTemplate || sending}
                      onClick={() => void handleSendTemplate()}
                      className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Send Template
                    </button>
                  </div>
                </div>
              )}

              <div className="custom-scrollbar flex-1 overflow-y-auto p-4 sm:p-6">
                {fetchingHistory ? (
                  <div className="flex h-full items-center justify-center">
                    <div className="flex items-center space-x-2.5 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-neutral-600 shadow-xs">
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      <span>Loading history...</span>
                    </div>
                  </div>
                ) : chatHistory.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-neutral-400">
                    <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-5 text-center shadow-xs">
                      <p className="text-sm font-semibold text-neutral-700">No messages yet</p>
                      <p className="mt-1 text-xs text-neutral-400">
                        Review the message below and press <strong>Send</strong> (or pick a template).
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {chatHistory.map((msg, i) => (
                      <div
                        key={msg.id || i}
                        className={`flex ${msg.sender === 'agent' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 shadow-xs sm:max-w-[70%] ${
                            msg.sender === 'agent'
                              ? 'rounded-tr-none bg-[#D9FDD3] text-neutral-800'
                              : 'rounded-tl-none bg-white text-neutral-800'
                          }`}
                        >
                          <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{msg.message}</p>
                          <div
                            className={`mt-1 flex items-center justify-end text-[10px] ${
                              msg.sender === 'agent' ? 'text-emerald-700' : 'text-neutral-400'
                            }`}
                          >
                            <span className="font-medium">{msg.timestamp}</span>
                            {msg.sender === 'agent' && (
                              <i className="fas fa-check-double ml-1 text-[8px]" aria-hidden="true" />
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>
                )}
              </div>

              <div className="flex items-end gap-2.5 border-t border-neutral-200 bg-[#F0F2F5] p-3">
                <div className="flex-1 rounded-2xl border border-neutral-200 bg-white px-3.5 py-2.5 shadow-2xs">
                  <textarea
                    placeholder="Type a message..."
                    className="custom-scrollbar max-h-36 w-full resize-none border-none bg-transparent text-sm text-neutral-800 outline-none focus:ring-0"
                    rows={sessionMessage.includes('\n') ? Math.min(4, sessionMessage.split('\n').length) : 1}
                    value={sessionMessage}
                    onChange={(e) => {
                      setSessionMessage(e.target.value);
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.min(144, e.target.scrollHeight)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage();
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSendMessage()}
                  disabled={sending || !sessionMessage.trim()}
                  className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl text-white shadow-sm transition-all active:scale-95 ${
                    sending || !sessionMessage.trim()
                      ? 'cursor-not-allowed bg-neutral-300'
                      : 'bg-emerald-500 hover:bg-emerald-600'
                  }`}
                  aria-label="Send WhatsApp message"
                >
                  {sending ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <i className="fas fa-paper-plane text-sm" aria-hidden="true" />
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #9ca3af; }
      `}</style>
    </div>
  );
}
