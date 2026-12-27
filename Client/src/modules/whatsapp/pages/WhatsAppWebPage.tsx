import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'react-toastify';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { metaSocket } from '@core/realtime/socket';
import {
  clearWhatsAppDraft,
  readWhatsAppDraft,
  whatsappNumber,
  type WhatsAppDraft,
} from '@shared/utils/whatsapp';

type WaConnectionState = 'disconnected' | 'connecting' | 'qr' | 'connected' | 'logged_out' | 'error';

interface WaWebStatus {
  status: WaConnectionState;
  qr: string | null;
  phone: string | null;
  name: string | null;
  lastError: string | null;
}

interface WaChat {
  jid: string;
  phone: string;
  name: string;
  lastMessage: string;
  lastTimestamp: number;
  unreadCount: number;
  source?: 'hospital' | 'crm' | 'other';
}

interface WaMessage {
  id: string;
  jid: string;
  fromMe: boolean;
  text: string;
  timestamp: number;
  type: string;
}

const SOURCE_LABELS: Record<string, string> = {
  hospital: 'Hospital',
  hrms: 'HRMS',
  crm: 'CRM',
  other: 'App',
};

const API = `${API_BASE_URL}/api/whatsapp-web`;

function last10(phone: string | null | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function formatTime(ts: number): string {
  if (!ts) return '';
  const date = new Date(ts > 1e12 ? ts : ts * 1000);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function WhatsAppWebPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [status, setStatus] = useState<WaWebStatus>({
    status: 'disconnected',
    qr: null,
    phone: null,
    name: null,
    lastError: null,
  });
  const [statusLoading, setStatusLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [chats, setChats] = useState<WaChat[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [selectedChat, setSelectedChat] = useState<WaChat | null>(null);
  const [messages, setMessages] = useState<WaMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);

  const [incomingDraft, setIncomingDraft] = useState<WhatsAppDraft | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState('');
  const [newChatName, setNewChatName] = useState('');

  const draftAppliedRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/status`, { headers: getAuthHeaders() });
      if (res.data?.success && res.data?.data) {
        setStatus(res.data.data as WaWebStatus);
      }
    } catch {
      // keep previous status during transient error
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const fetchChats = useCallback(async (silent = false) => {
    if (!silent) setChatsLoading(true);
    try {
      const res = await axios.get(`${API}/chats`, { headers: getAuthHeaders() });
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setChats((prev) => {
          const incoming = res.data.data as WaChat[];
          // Keep any unsent local draft chats visible in sidebar
          const existingKeys = new Set(incoming.map((c) => last10(c.phone) || c.jid));
          const localDrafts = prev.filter(
            (c) => c.jid.startsWith('draft:') && !existingKeys.has(last10(c.phone)),
          );
          return [...localDrafts, ...incoming];
        });
      }
    } catch {
      // ignore transient error
    } finally {
      if (!silent) setChatsLoading(false);
    }
  }, []);

  const fetchMessages = useCallback(async (chat: WaChat, silent = false) => {
    if (chat.jid.startsWith('draft:')) {
      setMessages([]);
      return;
    }
    if (!silent) setMessagesLoading(true);
    try {
      const res = await axios.get(`${API}/messages`, {
        params: { chatId: chat.jid, phone: chat.phone },
        headers: getAuthHeaders(),
      });
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setMessages(res.data.data as WaMessage[]);
      }
    } catch {
      if (!silent) setMessages([]);
    } finally {
      if (!silent) setMessagesLoading(false);
    }
  }, []);

  // Load status on mount
  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  // Capture any incoming draft immediately (from Hospital / HRMS / CRM buttons)
  useEffect(() => {
    if (draftAppliedRef.current) return;
    const storedDraft = readWhatsAppDraft();
    const queryPhone = searchParams.get('phone');
    const queryName = searchParams.get('name');
    const querySource = searchParams.get('source') as WhatsAppDraft['source'] | null;
    const queryText = searchParams.get('text');

    if (!storedDraft && !queryPhone && !queryText) return;

    draftAppliedRef.current = true;
    const draft: WhatsAppDraft = {
      phone: queryPhone ?? storedDraft?.phone ?? null,
      name: queryName ?? storedDraft?.name ?? null,
      message: queryText ?? storedDraft?.message ?? '',
      source: querySource ?? storedDraft?.source ?? 'other',
      label: storedDraft?.label,
      returnTo: storedDraft?.returnTo,
    };
    setIncomingDraft(draft);
    if (draft.message) setMessageText(draft.message);

    const normalized = whatsappNumber(draft.phone);
    if (normalized) {
      const draftChat: WaChat = {
        jid: `draft:${normalized}`,
        phone: normalized,
        name: draft.name?.trim() || `+${normalized}`,
        lastMessage: draft.message || 'New chat',
        lastTimestamp: Date.now(),
        unreadCount: 0,
        source: draft.source === 'hospital' || draft.source === 'crm' ? draft.source : 'other',
      };
      setChats((prev) => [draftChat, ...prev.filter((c) => last10(c.phone) !== last10(normalized))]);
      setSelectedChat(draftChat);
    } else if (draft.message) {
      setNewChatName(draft.name?.trim() || '');
      setNewChatPhone(draft.phone?.trim() || '');
      setNewChatOpen(true);
    }
    clearWhatsAppDraft();
  }, [searchParams]);

  // Poll status smoothly while linking / connecting
  useEffect(() => {
    const intervalMs =
      status.status === 'qr' || status.status === 'connecting' ? 2500 : 12000;
    const timer = window.setInterval(() => {
      void fetchStatus();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [status.status, fetchStatus]);

  // Load chats when connected
  useEffect(() => {
    if (status.status !== 'connected') return;
    void fetchChats();
    const timer = window.setInterval(() => {
      void fetchChats(true);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [status.status, fetchChats]);

  // Replace draft chat with real chat once server chats load
  useEffect(() => {
    if (!selectedChat || !selectedChat.jid.startsWith('draft:')) return;
    const match = chats.find(
      (c) => !c.jid.startsWith('draft:') && last10(c.phone) === last10(selectedChat.phone),
    );
    if (match) {
      setSelectedChat(match);
    }
  }, [chats, selectedChat]);

  // Load & poll active chat messages when connected
  useEffect(() => {
    if (status.status !== 'connected' || !selectedChat) return;
    void fetchMessages(selectedChat);
    const timer = window.setInterval(() => {
      void fetchMessages(selectedChat, true);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [status.status, selectedChat, fetchMessages]);

  // Real-time Socket.IO events from Baileys manager (instant updates!)
  useEffect(() => {
    const socket = metaSocket.getSocket();
    if (!socket) {
      metaSocket.connect();
      return;
    }

    const onStatus = (data: WaWebStatus) => {
      if (data && data.status) setStatus(data);
    };
    const onMessage = (data: { message?: WaMessage; chat?: WaChat }) => {
      if (data.chat) {
        setChats((prev) => [
          data.chat!,
          ...prev.filter(
            (c) => c.jid !== data.chat!.jid && last10(c.phone) !== last10(data.chat!.phone),
          ),
        ]);
      }
      if (
        data.message &&
        selectedChat &&
        (data.message.jid === selectedChat.jid ||
          last10(data.message.jid.split('@')[0]) === last10(selectedChat.phone))
      ) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!],
        );
      }
    };

    socket.on('wa-web:status', onStatus);
    socket.on('wa-web:message', onMessage);
    return () => {
      socket.off('wa-web:status', onStatus);
      socket.off('wa-web:message', onMessage);
    };
  }, [selectedChat]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await axios.post(`${API}/connect`, {}, { headers: getAuthHeaders() });
      if (res.data?.success && res.data?.data) {
        setStatus(res.data.data as WaWebStatus);
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Could not start WhatsApp Web session');
    } finally {
      setConnecting(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await axios.post(`${API}/logout`, {}, { headers: getAuthHeaders() });
      setStatus({ status: 'disconnected', qr: null, phone: null, name: null, lastError: null });
      setChats([]);
      setSelectedChat(null);
      setMessages([]);
      toast.success('WhatsApp Web unlinked');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Could not disconnect WhatsApp Web');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleStartNewChat = () => {
    const normalized = whatsappNumber(newChatPhone);
    if (!normalized) {
      toast.warning('Enter a valid 10-digit Indian or international mobile number');
      return;
    }
    const existing = chats.find((c) => last10(c.phone) === last10(normalized));
    if (existing) {
      setSelectedChat(existing);
    } else {
      const chat: WaChat = {
        jid: `draft:${normalized}`,
        phone: normalized,
        name: newChatName.trim() || `+${normalized}`,
        lastMessage: 'New chat',
        lastTimestamp: Date.now(),
        unreadCount: 0,
        source: 'other',
      };
      setChats((prev) => [chat, ...prev]);
      setSelectedChat(chat);
    }
    setNewChatPhone('');
    setNewChatName('');
    setNewChatOpen(false);
  };

  const handleCopy = async (text = messageText) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Message copied');
    } catch {
      toast.error('Could not copy message');
    }
  };

  const handleSend = async () => {
    if (!selectedChat || !messageText.trim() || sending) return;
    if (status.status !== 'connected') {
      toast.warning('Scan the QR code to link your WhatsApp first');
      return;
    }

    setSending(true);
    try {
      const res = await axios.post(
        `${API}/send`,
        {
          phone: selectedChat.phone || selectedChat.jid,
          message: messageText.trim(),
          contactName: selectedChat.name,
        },
        { headers: getAuthHeaders() },
      );

      if (res.data?.success) {
        const sent = res.data.data?.message as WaMessage | undefined;
        const jid = (res.data.data?.jid as string | undefined) || selectedChat.jid;
        const newMsg: WaMessage = sent ?? {
          id: `local-${Date.now()}`,
          jid,
          fromMe: true,
          text: messageText.trim(),
          timestamp: Date.now(),
          type: 'text',
        };

        setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
        const updatedChat: WaChat = {
          ...selectedChat,
          jid,
          lastMessage: newMsg.text,
          lastTimestamp: newMsg.timestamp,
        };
        setSelectedChat(updatedChat);
        setChats((prev) => [
          updatedChat,
          ...prev.filter(
            (c) => c.jid !== selectedChat.jid && last10(c.phone) !== last10(updatedChat.phone),
          ),
        ]);
        setMessageText('');
        toast.success('Message sent via WhatsApp');
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const filteredChats = useMemo(
    () =>
      chats.filter(
        (c) =>
          c.name.toLowerCase().includes(searchText.toLowerCase()) ||
          c.phone.includes(searchText),
      ),
    [chats, searchText],
  );

  // ── Shared Top Banner when opened from Hospital / HRMS / CRM ──
  const draftBanner = incomingDraft && (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
      <div className="flex items-center gap-2 min-w-0">
        <i className="fab fa-whatsapp text-sm text-emerald-600 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Opened from <strong>{SOURCE_LABELS[incomingDraft.source || 'other']}</strong>
          {incomingDraft.name ? ` · ${incomingDraft.name}` : ''}
          {incomingDraft.phone ? ` (${incomingDraft.phone})` : ''}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {incomingDraft.message && (
          <button
            type="button"
            onClick={() => void handleCopy(incomingDraft.message)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <i className="fa-regular fa-copy text-[10px]" aria-hidden="true" />
            Copy draft
          </button>
        )}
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
    </div>
  );

  // ── Not Connected / QR Link Screen ──
  if (status.status !== 'connected') {
    return (
      <div className="flex min-h-[calc(100vh-120px)] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
        {draftBanner}
        <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
          <div className="grid w-full max-w-3xl grid-cols-1 gap-8 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs md:grid-cols-2 md:p-8">
            <div className="flex flex-col justify-center space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                  <i className="fab fa-whatsapp text-2xl" aria-hidden="true" />
                </span>
                <div>
                  <h1 className="text-lg font-bold text-neutral-900">WhatsApp Web</h1>
                  <p className="text-xs text-neutral-500">No API key required · Direct Linked Device</p>
                </div>
              </div>

              <ol className="space-y-2.5 text-xs text-neutral-700 list-decimal pl-4">
                <li>Open <strong>WhatsApp</strong> on your phone.</li>
                <li>Tap <strong>Menu (⋮)</strong> or <strong>Settings</strong> → <strong>Linked Devices</strong>.</li>
                <li>Tap <strong>Link a Device</strong> and scan the QR code here.</li>
                <li>Once connected, send bills, prescriptions, appointments & chats right inside this app.</li>
              </ol>

              {status.lastError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {status.lastError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleConnect()}
                  disabled={connecting || status.status === 'connecting'}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {connecting || status.status === 'connecting' ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Generating QR...
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-qrcode" aria-hidden="true" />
                      {status.qr ? 'Refresh QR' : 'Link WhatsApp (Show QR)'}
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-6">
              {statusLoading ? (
                <div className="flex flex-col items-center gap-3 text-neutral-500">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                  <span className="text-xs">Checking WhatsApp session...</span>
                </div>
              ) : status.qr ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="rounded-2xl border border-neutral-200 bg-white p-3 shadow-xs">
                    <QRCodeSVG value={status.qr} size={210} includeMargin />
                  </div>
                  <p className="text-center text-[11px] font-medium text-neutral-600">
                    Scan with WhatsApp → <strong>Linked Devices</strong>
                  </p>
                </div>
              ) : status.status === 'connecting' ? (
                <div className="flex flex-col items-center gap-3 text-neutral-600">
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                  <p className="text-xs font-medium">Starting WhatsApp Web...</p>
                  <p className="text-[11px] text-neutral-400">QR code will appear in a few seconds</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-center text-neutral-400">
                  <i className="fa-solid fa-qrcode text-5xl text-neutral-300" aria-hidden="true" />
                  <p className="text-xs font-medium text-neutral-600">Click &ldquo;Link WhatsApp (Show QR)&rdquo;</p>
                  <p className="text-[11px]">Your phone session stays saved on this server.</p>
                </div>
              )}
            </div>
          </div>

          {incomingDraft?.message && (
            <div className="mt-5 w-full max-w-3xl rounded-xl border border-neutral-200 bg-neutral-50 p-4">
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Saved draft — ready to send after scanning
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopy(incomingDraft.message)}
                  className="cursor-pointer text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Copy
                </button>
              </div>
              <p className="whitespace-pre-wrap text-xs text-neutral-800">{incomingDraft.message}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Connected In-App WhatsApp Web UI ──
  return (
    <div className="flex h-[calc(100vh-110px)] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      {draftBanner}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <div
          className={`${
            selectedChat ? 'hidden md:flex' : 'flex'
          } w-full flex-col border-r border-neutral-200 bg-neutral-50/50 md:w-80 lg:w-96`}
        >
          <div className="border-b border-neutral-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="flex items-center text-sm font-bold text-neutral-900">
                  <i className="fab fa-whatsapp mr-2 text-lg text-emerald-500" aria-hidden="true" />
                  WhatsApp Web
                </h1>
                <p className="truncate font-mono text-[10px] text-emerald-700">
                  ● {status.phone ? `+${status.phone}` : 'Connected'}
                  {status.name ? ` · ${status.name}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setNewChatOpen((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100"
                  title="Start a chat with any number"
                >
                  <i className="fa-solid fa-plus text-[10px]" aria-hidden="true" />
                  New
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  title="Disconnect WhatsApp Web"
                >
                  <i className="fa-solid fa-right-from-bracket text-[10px]" aria-hidden="true" />
                </button>
              </div>
            </div>

            {newChatOpen && (
              <div className="mb-3 space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-2.5">
                <input
                  type="text"
                  placeholder="Name (optional)"
                  className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                  value={newChatName}
                  onChange={(e) => setNewChatName(e.target.value)}
                />
                <div className="flex gap-1.5">
                  <input
                    type="tel"
                    placeholder="10-digit mobile number"
                    className="flex-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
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
                placeholder="Search chats..."
                className="w-full rounded-xl border border-neutral-200 bg-neutral-100 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 focus:bg-white"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400" aria-hidden="true" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {chatsLoading ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-neutral-400">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                <span className="text-[11px]">Loading chats...</span>
              </div>
            ) : filteredChats.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-neutral-400">
                <i className="fas fa-comments mb-2 text-2xl text-neutral-300" aria-hidden="true" />
                <p className="text-xs font-medium text-neutral-600">No chats yet</p>
                <p className="mt-1 text-[11px]">Click <strong>New</strong> to message any number.</p>
              </div>
            ) : (
              filteredChats.map((chat) => (
                <button
                  type="button"
                  key={chat.jid}
                  onClick={() => setSelectedChat(chat)}
                  className={`flex w-full cursor-pointer items-center border-b border-neutral-100 px-4 py-3 text-left transition-colors hover:bg-white ${
                    selectedChat?.jid === chat.jid ? 'border-l-4 border-l-emerald-500 bg-white' : ''
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold uppercase text-white">
                    {(chat.name || chat.phone || '?')[0]}
                  </div>
                  <div className="ml-3 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-neutral-900">{chat.name}</p>
                      <span className="whitespace-nowrap text-[10px] text-neutral-400">
                        {formatTime(chat.lastTimestamp)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      {chat.source && chat.source !== 'other' && (
                        <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-neutral-600">
                          {SOURCE_LABELS[chat.source] || chat.source}
                        </span>
                      )}
                      <p className="truncate text-xs text-neutral-500">{chat.lastMessage || chat.phone}</p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Chat Pane */}
        <div className={`${selectedChat ? 'flex' : 'hidden md:flex'} flex-1 flex-col bg-[#F0F2F5]`}>
          {!selectedChat ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white text-emerald-500 shadow-sm">
                <i className="fab fa-whatsapp text-3xl" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold text-neutral-800">WhatsApp Web Connected</h2>
              <p className="mt-1 max-w-sm text-xs text-neutral-500">
                Select a chat on the left or click <strong>New</strong> to start messaging any patient,
                supplier, or contact directly.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 shadow-2xs">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedChat(null)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 md:hidden"
                    aria-label="Back to chats"
                  >
                    <i className="fa-solid fa-arrow-left text-xs" aria-hidden="true" />
                  </button>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold uppercase text-white">
                    {(selectedChat.name || selectedChat.phone || '?')[0]}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-neutral-900">{selectedChat.name}</h2>
                    <p className="font-mono text-[11px] text-neutral-500">+{selectedChat.phone.replace(/^\+/, '')}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  disabled={!messageText.trim()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <i className="fa-regular fa-copy text-[11px]" aria-hidden="true" />
                  <span className="hidden sm:inline">Copy</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                {messagesLoading ? (
                  <div className="flex h-full items-center justify-center">
                    <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs text-neutral-600 shadow-xs">
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                      Loading messages...
                    </div>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center">
                    <div className="rounded-xl border border-neutral-200 bg-white px-5 py-4 text-center text-xs text-neutral-500 shadow-xs">
                      No messages yet — type or review your message below and press <strong>Send</strong>.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {messages.map((msg) => (
                      <div key={msg.id} className={`flex ${msg.fromMe ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-xs sm:max-w-[70%] ${
                            msg.fromMe
                              ? 'rounded-tr-none bg-[#D9FDD3] text-neutral-800'
                              : 'rounded-tl-none bg-white text-neutral-800'
                          }`}
                        >
                          <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{msg.text}</p>
                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              msg.fromMe ? 'text-emerald-700' : 'text-neutral-400'
                            }`}
                          >
                            <span>{formatTime(msg.timestamp)}</span>
                            {msg.fromMe && <i className="fas fa-check text-[8px]" aria-hidden="true" />}
                          </div>
                        </div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>
                )}
              </div>

              <div className="flex items-end gap-2.5 border-t border-neutral-200 bg-[#F0F2F5] p-3">
                <div className="flex-1 rounded-2xl border border-neutral-200 bg-white px-3.5 py-2.5">
                  <textarea
                    placeholder="Type a message..."
                    rows={messageText.includes('\n') ? Math.min(4, messageText.split('\n').length) : 1}
                    value={messageText}
                    onChange={(e) => {
                      setMessageText(e.target.value);
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.min(144, e.target.scrollHeight)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    className="max-h-36 w-full resize-none border-none bg-transparent text-sm text-neutral-800 outline-none focus:ring-0"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={sending || !messageText.trim()}
                  className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl text-white shadow-sm transition-colors ${
                    sending || !messageText.trim()
                      ? 'cursor-not-allowed bg-neutral-300'
                      : 'bg-emerald-500 hover:bg-emerald-600'
                  }`}
                  aria-label="Send message"
                >
                  {sending ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <i className="fas fa-paper-plane text-sm" aria-hidden="true" />
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
