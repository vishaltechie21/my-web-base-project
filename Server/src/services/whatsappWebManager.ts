import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import type { Server as SocketIOServer } from 'socket.io';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WAMessage,
  type WASocket,
} from '@whiskeysockets/baileys';
import { supabase } from '../config/database.js';

export type WaConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'qr'
  | 'connected'
  | 'logged_out'
  | 'error';

export interface WaWebStatus {
  status: WaConnectionState;
  qr: string | null;
  phone: string | null;
  name: string | null;
  lastError: string | null;
}

export interface WaWebChat {
  jid: string;
  phone: string;
  name: string;
  lastMessage: string;
  lastTimestamp: number;
  unreadCount: number;
  source?: 'hospital' | 'crm' | 'other';
}

export interface WaWebMessage {
  id: string;
  jid: string;
  fromMe: boolean;
  text: string;
  timestamp: number;
  type: string;
}

interface StoredOrgData {
  chats: Record<string, WaWebChat>;
  messages: Record<string, WaWebMessage[]>;
}

interface OrgSession {
  orgId: string;
  safeId: string;
  dir: string;
  storePath: string;
  sock: WASocket | null;
  status: WaConnectionState;
  qr: string | null;
  phone: string | null;
  name: string | null;
  lastError: string | null;
  reconnectAttempts: number;
  manualStop: boolean;
  connecting: boolean;
  store: StoredOrgData;
  saveTimer: NodeJS.Timeout | null;
}

const SESSIONS_ROOT = path.resolve(process.cwd(), '.wa-sessions');
const MAX_MESSAGES_PER_CHAT = 300;
const MAX_RECONNECT_ATTEMPTS = 5;

function sanitizeOrgId(orgId: string): string {
  const cleaned = orgId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return cleaned || 'default';
}

function phoneFromJid(jid: string): string {
  return (jid.split('@')[0] ?? '').split(':')[0] ?? '';
}

function last10(phone: string | null | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function normalizeToJid(phoneOrJid: string): string | null {
  const raw = phoneOrJid.trim();
  if (!raw) return null;
  if (raw.includes('@s.whatsapp.net') || raw.includes('@g.us')) {
    return raw;
  }
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10) return `91${digits}@s.whatsapp.net`;
  if (digits.length > 10 && digits.length <= 15) return `${digits}@s.whatsapp.net`;
  return null;
}

function extractMessageText(msg: WAMessage): { text: string; type: string } {
  const m = msg.message;
  if (!m) return { text: '', type: 'unknown' };
  if (m.conversation) return { text: m.conversation, type: 'text' };
  if (m.extendedTextMessage?.text) return { text: m.extendedTextMessage.text, type: 'text' };
  if (m.imageMessage) return { text: m.imageMessage.caption || '[Image]', type: 'image' };
  if (m.videoMessage) return { text: m.videoMessage.caption || '[Video]', type: 'video' };
  if (m.documentMessage) return { text: m.documentMessage.fileName || '[Document]', type: 'document' };
  if (m.audioMessage) return { text: '[Audio message]', type: 'audio' };
  if (m.stickerMessage) return { text: '[Sticker]', type: 'sticker' };
  if (m.locationMessage) return { text: '[Location]', type: 'location' };
  if (m.contactMessage) return { text: `[Contact: ${m.contactMessage.displayName || 'vCard'}]`, type: 'contact' };
  return { text: '', type: 'other' };
}

function toMsTimestamp(value: unknown): number {
  if (typeof value === 'number') return value > 1e12 ? value : value * 1000;
  if (value && typeof value === 'object' && 'low' in value && typeof (value as { low: number }).low === 'number') {
    return (value as { low: number }).low * 1000;
  }
  return Date.now();
}

export class WhatsAppWebManager {
  private static io: SocketIOServer | null = null;
  private static sessions = new Map<string, OrgSession>();
  private static logger = pino({ level: 'silent' });

  static setSocketIO(io: SocketIOServer): void {
    this.io = io;
  }

  private static getOrCreateSession(orgId: string): OrgSession {
    const safeId = sanitizeOrgId(orgId);
    const existing = this.sessions.get(safeId);
    if (existing) return existing;

    const dir = path.join(SESSIONS_ROOT, safeId);
    const storePath = path.join(dir, 'store.json');
    fs.mkdirSync(dir, { recursive: true });

    let store: StoredOrgData = { chats: {}, messages: {} };
    try {
      if (fs.existsSync(storePath)) {
        const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8')) as Partial<StoredOrgData>;
        store = {
          chats: parsed.chats && typeof parsed.chats === 'object' ? parsed.chats : {},
          messages: parsed.messages && typeof parsed.messages === 'object' ? parsed.messages : {},
        };
      }
    } catch {
      store = { chats: {}, messages: {} };
    }

    const session: OrgSession = {
      orgId,
      safeId,
      dir,
      storePath,
      sock: null,
      status: 'disconnected',
      qr: null,
      phone: null,
      name: null,
      lastError: null,
      reconnectAttempts: 0,
      manualStop: false,
      connecting: false,
      store,
      saveTimer: null,
    };

    this.sessions.set(safeId, session);
    return session;
  }

  private static scheduleSave(session: OrgSession): void {
    if (session.saveTimer) return;
    session.saveTimer = setTimeout(() => {
      session.saveTimer = null;
      try {
        fs.mkdirSync(session.dir, { recursive: true });
        fs.writeFileSync(session.storePath, JSON.stringify(session.store), 'utf8');
      } catch (err) {
        console.warn('[WA-Web] Failed to persist store:', err instanceof Error ? err.message : err);
      }
    }, 500);
  }

  private static statusPayload(session: OrgSession): WaWebStatus {
    return {
      status: session.status,
      qr: session.qr,
      phone: session.phone,
      name: session.name,
      lastError: session.lastError,
    };
  }

  private static emitStatus(session: OrgSession): void {
    this.io?.emit('wa-web:status', this.statusPayload(session));
  }

  private static recordMessage(session: OrgSession, message: WaWebMessage, pushName?: string | null): WaWebChat {
    const existingList = session.store.messages[message.jid] ?? [];
    if (!existingList.some((m) => m.id === message.id)) {
      const updated = [...existingList, message].sort((a, b) => a.timestamp - b.timestamp);
      session.store.messages[message.jid] =
        updated.length > MAX_MESSAGES_PER_CHAT ? updated.slice(-MAX_MESSAGES_PER_CHAT) : updated;
    }

    const phone = phoneFromJid(message.jid);
    const existingChat = session.store.chats[message.jid];
    const resolvedName =
      existingChat?.name && existingChat.name !== `+${phone}` && existingChat.name !== phone
        ? existingChat.name
        : pushName?.trim() || existingChat?.name || `+${phone}`;

    const chat: WaWebChat = {
      jid: message.jid,
      phone,
      name: resolvedName,
      lastMessage: message.text,
      lastTimestamp: Math.max(existingChat?.lastTimestamp ?? 0, message.timestamp),
      unreadCount: existingChat?.unreadCount ?? 0,
      source: existingChat?.source ?? 'other',
    };
    session.store.chats[message.jid] = chat;
    this.scheduleSave(session);
    return chat;
  }

  static hasSavedCreds(orgId: string): boolean {
    const safeId = sanitizeOrgId(orgId);
    return fs.existsSync(path.join(SESSIONS_ROOT, safeId, 'creds.json'));
  }

  static getStatus(orgId: string): WaWebStatus {
    const session = this.getOrCreateSession(orgId);
    // Auto-resume existing saved session lazily when user opens /whatsapp
    if (
      session.status === 'disconnected' &&
      !session.manualStop &&
      !session.connecting &&
      this.hasSavedCreds(orgId)
    ) {
      void this.connect(orgId);
    }
    return this.statusPayload(session);
  }

  static async connect(orgId: string): Promise<WaWebStatus> {
    const session = this.getOrCreateSession(orgId);
    if (session.status === 'connected' && session.sock) {
      return this.statusPayload(session);
    }
    if (session.connecting) {
      return this.statusPayload(session);
    }

    session.manualStop = false;
    session.connecting = true;
    session.lastError = null;
    session.status = 'connecting';
    this.emitStatus(session);

    try {
      // Tear down any stale socket first
      if (session.sock) {
        try {
          session.sock.end(undefined);
        } catch {
          // ignore
        }
        session.sock = null;
      }

      fs.mkdirSync(session.dir, { recursive: true });
      const { state, saveCreds } = await useMultiFileAuthState(session.dir);

      let version: [number, number, number] | undefined;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        // Fallback to Baileys default bundled version if network check fails
      }

      const sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: state,
        logger: this.logger,
        printQRInTerminal: false,
        browser: ['Vishray App', 'Chrome', '1.0.0'],
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });

      session.sock = sock;

      sock.ev.on('creds.update', () => {
        void saveCreds();
      });

      sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          session.qr = qr;
          session.status = 'qr';
          session.connecting = false;
          session.lastError = null;
          this.emitStatus(session);
        }

        if (connection === 'open') {
          session.status = 'connected';
          session.qr = null;
          session.connecting = false;
          session.reconnectAttempts = 0;
          session.lastError = null;
          const me = sock.user;
          session.phone = me?.id ? phoneFromJid(me.id) : null;
          session.name = me?.name || me?.verifiedName || null;
          console.log(`✅ [WA-Web] Connected org=${session.safeId} phone=${session.phone ?? 'unknown'}`);
          this.emitStatus(session);
        }

        if (connection === 'close') {
          session.connecting = false;
          session.sock = null;
          const statusCode = (
            lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
          )?.output?.statusCode;
          const loggedOut = statusCode === DisconnectReason.loggedOut;

          if (session.manualStop) {
            session.status = 'disconnected';
            session.qr = null;
            this.emitStatus(session);
            return;
          }

          if (loggedOut) {
            console.log(`🚪 [WA-Web] Logged out org=${session.safeId}`);
            this.clearSessionFiles(session);
            session.status = 'logged_out';
            session.qr = null;
            session.phone = null;
            session.name = null;
            session.lastError = 'WhatsApp was unlinked from your phone. Scan the QR code again.';
            this.emitStatus(session);
            return;
          }

          if (session.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
            session.reconnectAttempts += 1;
            const delayMs = Math.min(8000, 1500 * session.reconnectAttempts);
            session.status = 'connecting';
            this.emitStatus(session);
            setTimeout(() => {
              if (!session.manualStop && session.status !== 'connected') {
                void this.connect(orgId);
              }
            }, delayMs);
          } else {
            session.status = 'error';
            session.qr = null;
            session.lastError = 'Connection dropped. Click "Link WhatsApp (Show QR)" to reconnect.';
            this.emitStatus(session);
          }
        }
      });

      sock.ev.on('contacts.upsert', (contacts) => {
        for (const c of contacts) {
          if (!c.id || c.id.endsWith('@g.us') || c.id === 'status@broadcast') continue;
          const phone = phoneFromJid(c.id);
          const name = c.notify || c.name || c.verifiedName;
          if (!name) continue;
          const prev = session.store.chats[c.id];
          if (prev) {
            prev.name = name;
          } else {
            session.store.chats[c.id] = {
              jid: c.id,
              phone,
              name,
              lastMessage: '',
              lastTimestamp: 0,
              unreadCount: 0,
              source: 'other',
            };
          }
        }
        this.scheduleSave(session);
      });

      sock.ev.on('messages.upsert', (upsert) => {
        for (const raw of upsert.messages ?? []) {
          const jid = raw.key?.remoteJid;
          if (!jid || jid === 'status@broadcast' || jid.endsWith('@newsletter')) continue;
          const { text, type } = extractMessageText(raw);
          if (!text) continue;

          const message: WaWebMessage = {
            id: raw.key?.id || `wa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            jid,
            fromMe: Boolean(raw.key?.fromMe),
            text,
            timestamp: toMsTimestamp(raw.messageTimestamp),
            type,
          };
          const chat = this.recordMessage(session, message, raw.key?.fromMe ? undefined : raw.pushName);
          this.io?.emit('wa-web:message', { message, chat });
        }
      });
    } catch (err) {
      session.connecting = false;
      session.status = 'error';
      session.qr = null;
      session.lastError = err instanceof Error ? err.message : 'Failed to start WhatsApp Web session';
      this.emitStatus(session);
    }

    return this.statusPayload(session);
  }

  private static clearSessionFiles(session: OrgSession): void {
    try {
      if (fs.existsSync(session.dir)) {
        for (const file of fs.readdirSync(session.dir)) {
          if (file === 'store.json') continue; // keep chat history unless full wipe
          fs.rmSync(path.join(session.dir, file), { recursive: true, force: true });
        }
      }
    } catch (err) {
      console.warn('[WA-Web] Could not clear creds:', err instanceof Error ? err.message : err);
    }
  }

  static async logout(orgId: string): Promise<WaWebStatus> {
    const session = this.getOrCreateSession(orgId);
    session.manualStop = true;
    session.connecting = false;

    if (session.sock) {
      try {
        await session.sock.logout();
      } catch {
        try {
          session.sock.end(undefined);
        } catch {
          // ignore
        }
      }
      session.sock = null;
    }

    this.clearSessionFiles(session);
    session.status = 'disconnected';
    session.qr = null;
    session.phone = null;
    session.name = null;
    session.lastError = null;
    session.reconnectAttempts = 0;
    this.emitStatus(session);
    return this.statusPayload(session);
  }

  static async getChats(orgId: string): Promise<WaWebChat[]> {
    const session = this.getOrCreateSession(orgId);
    const chats = Object.values(session.store.chats).filter(
      (c) => c.lastTimestamp > 0 || (session.store.messages[c.jid]?.length ?? 0) > 0,
    );

    if (chats.length > 0) {
      const keys = Array.from(new Set(chats.map((c) => last10(c.phone)).filter((k) => k.length === 10)));
      if (keys.length > 0) {
        const enriched = new Map<string, { name: string; source: 'hospital' | 'crm' }>();
        try {
          let pQuery = supabase
            .from('hms_patients')
            .select('full_name, mobile, whatsapp_number')
            .or(keys.slice(0, 50).map((d) => `mobile.ilike.%${d}%,whatsapp_number.ilike.%${d}%`).join(','));
          if (orgId && orgId !== 'default') {
            pQuery = pQuery.eq('organization_id', orgId);
          }
          const { data: patients } = await pQuery;
          for (const p of patients ?? []) {
            for (const raw of [p.whatsapp_number, p.mobile]) {
              const k = last10(raw);
              if (k.length === 10 && p.full_name) {
                enriched.set(k, { name: p.full_name, source: 'hospital' });
              }
            }
          }
        } catch {
          // optional enrichment
        }
        try {
          let lQuery = supabase
            .from('leads')
            .select('full_name, phone, mobile')
            .or(keys.slice(0, 50).map((d) => `phone.ilike.%${d}%,mobile.ilike.%${d}%`).join(','));
          if (orgId && orgId !== 'default') {
            lQuery = lQuery.eq('organization_id', orgId);
          }
          const { data: leads } = await lQuery;
          for (const l of leads ?? []) {
            for (const raw of [l.phone, l.mobile]) {
              const k = last10(raw);
              if (k.length === 10 && l.full_name && !enriched.has(k)) {
                enriched.set(k, { name: l.full_name, source: 'crm' });
              }
            }
          }
        } catch {
          // optional enrichment
        }

        for (const c of chats) {
          const hit = enriched.get(last10(c.phone));
          if (hit) {
            if (!c.name || c.name.startsWith('+') || c.name === c.phone) {
              c.name = hit.name;
            }
            c.source = hit.source;
          }
        }
      }
    }

    return chats.sort((a, b) => b.lastTimestamp - a.lastTimestamp);
  }

  static getMessages(orgId: string, chatIdOrPhone: string): WaWebMessage[] {
    const session = this.getOrCreateSession(orgId);
    if (session.store.messages[chatIdOrPhone]) {
      return session.store.messages[chatIdOrPhone];
    }
    const target = last10(chatIdOrPhone);
    if (target.length >= 10) {
      for (const [jid, list] of Object.entries(session.store.messages)) {
        if (last10(phoneFromJid(jid)) === target) {
          return list;
        }
      }
    }
    return [];
  }

  static async sendMessage(
    orgId: string,
    phoneOrJid: string,
    text: string,
    contactName?: string,
  ): Promise<{ jid: string; message: WaWebMessage; chat: WaWebChat }> {
    const session = this.getOrCreateSession(orgId);
    if (!session.sock || session.status !== 'connected') {
      throw new Error('WhatsApp Web is not connected. Scan the QR code first.');
    }

    let jid = normalizeToJid(phoneOrJid);
    if (!jid) {
      throw new Error('Please enter a valid 10-digit Indian or international mobile number.');
    }

    // Verify exact JID on WhatsApp when sending to a direct phone number
    if (!jid.endsWith('@g.us')) {
      try {
        const lookup = await session.sock.onWhatsApp(phoneFromJid(jid));
        const match = Array.isArray(lookup) ? lookup[0] : undefined;
        if (match && match.exists === false) {
          throw new Error(`+${phoneFromJid(jid)} is not registered on WhatsApp.`);
        }
        if (match?.jid) {
          jid = match.jid;
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('not registered on WhatsApp')) {
          throw err;
        }
        // Fallback to normalized JID if WhatsApp lookup temporarily fails
      }
    }

    const sent = await session.sock.sendMessage(jid, { text });
    const message: WaWebMessage = {
      id: sent?.key?.id || `local-${Date.now()}`,
      jid,
      fromMe: true,
      text,
      timestamp: Date.now(),
      type: 'text',
    };

    const chat = this.recordMessage(session, message, contactName);
    this.io?.emit('wa-web:message', { message, chat });
    return { jid, message, chat };
  }
}
