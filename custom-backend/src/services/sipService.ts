/**
 * SIP Service for CallerDesk Asterisk Integration
 *
 * Handles SIP registration, incoming INVITE auto-answer, and bidirectional
 * RTP audio streaming.  Uses raw UDP via Node.js `dgram` module -- no
 * external SIP library dependency -- to keep the footprint minimal and
 * avoid WebRTC-only libraries that don't work server-side.
 *
 * Protocol primer used here:
 *   SIP signaling  → UDP (port 5060 by default)
 *   RTP media       → UDP (dynamic port negotiated in SDP)
 *   Audio codec     → G.711 μ-law (PCMU), 8 kHz, 20 ms ptime → 160 samples/packet
 */

import dgram from 'dgram';
import crypto from 'crypto';
import os from 'os';
import { EventEmitter } from 'events';

// ---------------------------------------------------------------------------
// G.711 codec helpers (μ-law + A-law)
// ---------------------------------------------------------------------------

const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

const EXP_TABLE = [0, 132, 396, 924, 1980, 4092, 8316, 16764];

/** Encode a single 16-bit linear PCM sample → 8-bit μ-law byte */
function linearToMulaw(sample: number): number {
  const sign = (sample >> 8) & 0x80;
  const magnitude = sign !== 0 ? -sample : sample;
  const clipped = magnitude > MULAW_CLIP ? MULAW_CLIP : magnitude;
  const biased = clipped + MULAW_BIAS;

  let exponent = 7;
  for (let mask = 0x4000; (biased & mask) === 0 && exponent > 0; exponent--, mask >>= 1) {
    /* find segment */
  }
  const mantissa = (biased >> (exponent + 3)) & 0x0f;
  let mulawByte = ~(sign | (exponent << 4) | mantissa);
  mulawByte &= 0xff;
  return mulawByte;
}

/** Decode a single 8-bit μ-law byte → 16-bit linear PCM sample */
function mulawToLinear(mulawByte: number): number {
  mulawByte = ~mulawByte & 0xff;
  const sign = mulawByte & 0x80;
  const exponent = (mulawByte >> 4) & 0x07;
  const mantissa = mulawByte & 0x0f;
  let sample = (EXP_TABLE[exponent] ?? 0) + (mantissa << (exponent + 3));
  if (sign !== 0) sample = -sample;
  return sample;
}

// A-law constants (G.711 PCMA)
const ALAW_CLIP = 32635;

function linearToAlaw(sample: number): number {
  let pcm = sample;
  let mask = 0xd5;
  if (pcm >= 0) {
    mask = 0x55;
  } else {
    pcm = -pcm - 1;
  }

  if (pcm > ALAW_CLIP) pcm = ALAW_CLIP;

  let seg = 0;
  for (let v = pcm; v >= 256; v >>= 1) seg++;

  let aval: number;
  if (seg >= 8) {
    // Out of range -> maximum value
    aval = 0x7f;
  } else {
    aval = seg << 4;
    if (seg < 2) {
      aval |= (pcm >> 4) & 0x0f;
    } else {
      aval |= (pcm >> (seg + 3)) & 0x0f;
    }
  }
  return (aval ^ mask) & 0xff;
}

function alawToLinear(alawByte: number): number {
  const a = (alawByte ^ 0x55) & 0xff;
  let t = (a & 0x0f) << 4;
  const seg = (a & 0x70) >> 4;
  switch (seg) {
    case 0:
      t += 8;
      break;
    case 1:
      t += 0x108;
      break;
    default:
      t += 0x108;
      t <<= seg - 1;
      break;
  }
  return (a & 0x80) ? t : -t;
}

/** Decode entire μ-law buffer → PCM16 LE buffer */
export function mulawBufferToLinear(input: Buffer): Buffer {
  const output = Buffer.alloc(input.length * 2);
  for (let i = 0; i < input.length; i++) {
    output.writeInt16LE(mulawToLinear(input[i] ?? 0), i * 2);
  }
  return output;
}

/** Encode entire PCM16 LE buffer → μ-law buffer */
export function linearBufferToMulaw(input: Buffer): Buffer {
  const sampleCount = Math.floor(input.length / 2);
  const output = Buffer.alloc(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const val = linearToMulaw(input.readInt16LE(i * 2));
    output[i] = val;
  }
  return output;
}

/** Decode entire A-law buffer → PCM16 LE buffer */
function alawBufferToLinear(input: Buffer): Buffer {
  const output = Buffer.alloc(input.length * 2);
  for (let i = 0; i < input.length; i++) {
    output.writeInt16LE(alawToLinear(input[i] ?? 0), i * 2);
  }
  return output;
}

/** Encode entire PCM16 LE buffer → A-law buffer */
function linearBufferToAlaw(input: Buffer): Buffer {
  const sampleCount = Math.floor(input.length / 2);
  const output = Buffer.alloc(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const val = linearToAlaw(input.readInt16LE(i * 2));
    output[i] = val;
  }
  return output;
}

// ---------------------------------------------------------------------------
// Audio resampling helper (linear interpolation)
// ---------------------------------------------------------------------------

export function resamplePcm16(input: Buffer, fromRate: number, toRate: number): Buffer {
  if (fromRate === toRate) return input;
  const srcSamples = input.length / 2;
  const dstSamples = Math.round((srcSamples * toRate) / fromRate);
  const output = Buffer.alloc(dstSamples * 2);
  const ratio = (srcSamples - 1) / Math.max(dstSamples - 1, 1);
  for (let i = 0; i < dstSamples; i++) {
    const srcIdx = i * ratio;
    const lo = Math.floor(srcIdx);
    const hi = Math.min(lo + 1, srcSamples - 1);
    const frac = srcIdx - lo;
    const s0 = input.readInt16LE(lo * 2);
    const s1 = input.readInt16LE(hi * 2);
    const sample = Math.round(s0 + (s1 - s0) * frac);
    output.writeInt16LE(Math.max(-32768, Math.min(32767, sample)), i * 2);
  }
  return output;
}

// ---------------------------------------------------------------------------
// RTP helpers
// ---------------------------------------------------------------------------

const RTP_HEADER_SIZE = 12;
const PCMU_PAYLOAD_TYPE = 0; // G.711 μ-law (PCMU)
const PCMA_PAYLOAD_TYPE = 8; // G.711 A-law (PCMA)
const RTP_CLOCK_RATE = 8000;
const SAMPLES_PER_PACKET = 160; // 20 ms @ 8 kHz

function buildRtpPacket(
  sequenceNumber: number,
  timestamp: number,
  ssrc: number,
  payload: Buffer,
  payloadType: number
): Buffer {
  const header = Buffer.alloc(RTP_HEADER_SIZE);
  header.writeUInt8(0x80, 0); // V=2, P=0, X=0, CC=0
  header.writeUInt8(payloadType & 0x7f, 1);
  header.writeUInt16BE(sequenceNumber & 0xffff, 2);
  header.writeUInt32BE(timestamp >>> 0, 4);
  header.writeUInt32BE(ssrc >>> 0, 8);
  return Buffer.concat([header, payload]);
}

function parseRtpPacket(buf: Buffer): { payload: Buffer; pt: number; seq: number; ts: number; ssrc: number } | null {
  if (buf.length < RTP_HEADER_SIZE) return null;
  const byte0 = buf.readUInt8(0);
  const byte1 = buf.readUInt8(1);
  const version = (byte0 >> 6) & 0x03;
  if (version !== 2) return null;
  const cc = byte0 & 0x0f;
  const headerLen = RTP_HEADER_SIZE + cc * 4;
  if (buf.length < headerLen) return null;
  return {
    pt: byte1 & 0x7f,
    seq: buf.readUInt16BE(2),
    ts: buf.readUInt32BE(4),
    ssrc: buf.readUInt32BE(8),
    payload: buf.subarray(headerLen),
  };
}

// ---------------------------------------------------------------------------
// Minimal SIP message builder / parser
// ---------------------------------------------------------------------------

interface SipMessage {
  startLine: string;
  headers: Map<string, string>;
  body: string;
}

function parseSipMessage(raw: string): SipMessage {
  const parts = raw.split('\r\n\r\n');
  const headerSection = parts[0] ?? '';
  const body = parts.slice(1).join('\r\n\r\n');
  const lines = headerSection.split('\r\n');
  const startLine = lines[0] ?? '';
  const headers = new Map<string, string>();
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.substring(0, idx).trim().toLowerCase();
      const val = line.substring(idx + 1).trim();
      headers.set(key, val);
    }
  }
  return { startLine, headers, body };
}

function buildSipMessage(startLine: string, headers: [string, string][], body: string): string {
  let msg = startLine + '\r\n';
  for (const [k, v] of headers) {
    msg += `${k}: ${v}\r\n`;
  }
  msg += `Content-Length: ${Buffer.byteLength(body)}\r\n`;
  msg += '\r\n';
  msg += body;
  return msg;
}

function extractTag(headerVal: string): string {
  const m = headerVal.match(/;tag=([^\s;>]+)/);
  return m?.[1] ?? '';
}

function generateTag(): string {
  return crypto.randomBytes(8).toString('hex');
}

function generateBranch(): string {
  return 'z9hG4bK' + crypto.randomBytes(8).toString('hex');
}

function generateCallId(): string {
  return crypto.randomBytes(12).toString('hex');
}

// ---------------------------------------------------------------------------
// SDP helpers
// ---------------------------------------------------------------------------

interface SdpMediaInfo {
  ip: string;
  port: number;
  payloadType: number;
}

function parseSdpMedia(sdp: string): SdpMediaInfo | null {
  let ip = '';
  let port = 0;
  let payloadType = PCMU_PAYLOAD_TYPE;
  for (const line of sdp.split('\r\n')) {
    if (line.startsWith('c=IN IP4 ')) {
      ip = line.substring('c=IN IP4 '.length).trim();
    }
    if (line.startsWith('m=audio ')) {
      const parts = line.split(' ');
      port = parseInt(parts[1] ?? '0', 10);
      const pts = parts.slice(3).map(p => parseInt(p, 10)).filter(n => !Number.isNaN(n));
      if (pts.includes(PCMU_PAYLOAD_TYPE)) payloadType = PCMU_PAYLOAD_TYPE;
      else if (pts.includes(PCMA_PAYLOAD_TYPE)) payloadType = PCMA_PAYLOAD_TYPE;
      else if (pts.length > 0) payloadType = pts[0] ?? payloadType;
    }
  }
  if (ip && port) return { ip, port, payloadType };
  return null;
}

function buildSdp(localIp: string, localRtpPort: number): string {
  const sessionId = Date.now();
  return [
    'v=0',
    `o=- ${sessionId} ${sessionId} IN IP4 ${localIp}`,
    's=CallerDesk AI Bot',
    `c=IN IP4 ${localIp}`,
    't=0 0',
    // Offer both PCMU and PCMA; remote may choose either.
    `m=audio ${localRtpPort} RTP/AVP ${PCMU_PAYLOAD_TYPE} ${PCMA_PAYLOAD_TYPE}`,
    `a=rtpmap:${PCMU_PAYLOAD_TYPE} PCMU/${RTP_CLOCK_RATE}`,
    `a=rtpmap:${PCMA_PAYLOAD_TYPE} PCMA/${RTP_CLOCK_RATE}`,
    'a=ptime:20',
    'a=sendrecv',
    '',
  ].join('\r\n');
}

// ---------------------------------------------------------------------------
// Active call session
// ---------------------------------------------------------------------------

export interface SipCallSession {
  callId: string;
  remoteRtpIp: string;
  remoteRtpPort: number;
  localRtpPort: number;
  rtpPayloadType: number;
  rtpSocket: dgram.Socket;
  rtpSsrc: number;
  rtpSeq: number;
  rtpTimestamp: number;
  fromHeader: string;
  toHeader: string;
  viaHeader: string;
  contactHeader: string;
  cseq: number;
}

// ---------------------------------------------------------------------------
// SipService class
// ---------------------------------------------------------------------------

export type IncomingCallHandler = (session: SipCallSession) => void;
export type AudioDataHandler = (callId: string, pcmMulaw: Buffer) => void;
export type CallEndHandler = (callId: string) => void;

class SipService extends EventEmitter {
  private sipSocket: dgram.Socket | null = null;
  private localIp: string;
  private sipServerHost: string;
  private sipServerPort: number;
  private sipUsername: string;
  private sipPassword: string;
  private sipDomain: string;
  private registered = false;
  private registerInterval: ReturnType<typeof setInterval> | null = null;
  private registerFailCount = 0;

  private activeCalls = new Map<string, SipCallSession>();
  private sipListenPort: number;
  private rtpPortMin: number;
  private rtpPortMax: number;
  private rtpPortsInUse = new Set<number>();

  /** Per-call playout buffers that pace outgoing RTP at 20 ms intervals */
  private playoutBuffers = new Map<string, {
    chunks: Buffer[];
    totalBytes: number;
    timer: ReturnType<typeof setInterval>;
  }>();

  private onIncomingCallHandler: IncomingCallHandler | null = null;
  private onAudioDataHandler: AudioDataHandler | null = null;
  private onCallEndHandler: CallEndHandler | null = null;

  constructor() {
    super();
    this.localIp = process.env.SIP_LOCAL_IP || '0.0.0.0';
    this.sipServerHost = process.env.SIP_SERVER_HOST || '';
    this.sipServerPort = parseInt(process.env.SIP_SERVER_PORT || '5060', 10);
    this.sipListenPort = parseInt(process.env.SIP_LISTEN_PORT || '5062', 10);
    this.rtpPortMin = parseInt(process.env.SIP_RTP_PORT_MIN || '10000', 10);
    this.rtpPortMax = parseInt(process.env.SIP_RTP_PORT_MAX || '10100', 10);
    this.sipUsername = process.env.SIP_USERNAME || '';
    this.sipPassword = process.env.SIP_PASSWORD || '';
    this.sipDomain = process.env.SIP_DOMAIN || this.sipServerHost;
  }

  /** Get next free RTP port in configured range (so Docker can expose the range). */
  private getNextRtpPort(): number {
    for (let p = this.rtpPortMin; p <= this.rtpPortMax; p += 2) {
      if (!this.rtpPortsInUse.has(p)) {
        this.rtpPortsInUse.add(p);
        return p;
      }
    }
    return 0;
  }

  private releaseRtpPort(port: number): void {
    this.rtpPortsInUse.delete(port);
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  isConfigured(): boolean {
    return !!(this.sipServerHost && this.sipUsername && this.sipPassword);
  }

  onIncomingCall(handler: IncomingCallHandler): void {
    this.onIncomingCallHandler = handler;
  }

  onAudioData(handler: AudioDataHandler): void {
    this.onAudioDataHandler = handler;
  }

  onCallEnd(handler: CallEndHandler): void {
    this.onCallEndHandler = handler;
  }

  getSession(callId: string): SipCallSession | undefined {
    return this.activeCalls.get(callId);
  }

  /**
   * Queue linear PCM16 audio (8 kHz) for paced RTP output.
   * Accepts either μ-law or raw PCM16 LE — controlled by `isLinear`.
   * Internally the playout timer drains 160 samples every 20 ms so the
   * receiving phone gets a smooth, jitter-free stream.
   */
  sendAudio(callId: string, mulawPayload: Buffer): void {
    const session = this.activeCalls.get(callId);
    if (!session || mulawPayload.length === 0) return;

    let pb = this.playoutBuffers.get(callId);
    if (!pb) {
      pb = { chunks: [], totalBytes: 0, timer: setInterval(() => this.drainPlayoutBuffer(callId), 20) };
      this.playoutBuffers.set(callId, pb);
    }

    pb.chunks.push(mulawPayload);
    pb.totalBytes += mulawPayload.length;
  }

  /** Pull exactly 160 bytes of μ-law from the buffer and send one RTP packet */
  private drainPlayoutBuffer(callId: string): void {
    const session = this.activeCalls.get(callId);
    const pb = this.playoutBuffers.get(callId);
    if (!session || !pb) return;

    if (pb.totalBytes < SAMPLES_PER_PACKET) return;

    const chunk = Buffer.alloc(SAMPLES_PER_PACKET);
    let written = 0;

    while (written < SAMPLES_PER_PACKET && pb.chunks.length > 0) {
      const front = pb.chunks[0]!;
      const needed = SAMPLES_PER_PACKET - written;

      if (front.length <= needed) {
        front.copy(chunk, written);
        written += front.length;
        pb.totalBytes -= front.length;
        pb.chunks.shift();
      } else {
        front.copy(chunk, written, 0, needed);
        pb.chunks[0] = front.subarray(needed);
        pb.totalBytes -= needed;
        written = SAMPLES_PER_PACKET;
      }
    }

    const payload = session.rtpPayloadType === PCMA_PAYLOAD_TYPE
      ? linearBufferToAlaw(mulawBufferToLinear(chunk))
      : chunk;

    const packet = buildRtpPacket(session.rtpSeq, session.rtpTimestamp, session.rtpSsrc, payload, session.rtpPayloadType);
    session.rtpSeq = (session.rtpSeq + 1) & 0xffff;
    session.rtpTimestamp += SAMPLES_PER_PACKET;

    session.rtpSocket.send(packet, session.remoteRtpPort, session.remoteRtpIp, (err) => {
      if (err) console.error('[SIP] RTP send error:', err.message);
    });
  }

  /**
   * Queue linear PCM16 LE audio (8 kHz) — encodes to the negotiated codec
   * in one step, avoiding the lossy μ-law→linear→A-law double conversion.
   */
  sendLinearAudio(callId: string, pcm16: Buffer): void {
    const session = this.activeCalls.get(callId);
    if (!session || pcm16.length === 0) return;

    const encoded = session.rtpPayloadType === PCMA_PAYLOAD_TYPE
      ? linearBufferToAlaw(pcm16)
      : linearBufferToMulaw(pcm16);

    let pb = this.playoutBuffers.get(callId);
    if (!pb) {
      pb = { chunks: [], totalBytes: 0, timer: setInterval(() => this.drainPlayoutBuffer(callId), 20) };
      this.playoutBuffers.set(callId, pb);
    }
    pb.chunks.push(encoded);
    pb.totalBytes += encoded.length;
  }

  /** Stop and remove the playout buffer for a call */
  private stopPlayoutBuffer(callId: string): void {
    const pb = this.playoutBuffers.get(callId);
    if (pb) {
      clearInterval(pb.timer);
      this.playoutBuffers.delete(callId);
    }
  }

  /** Hang up an active call by sending SIP BYE */
  hangup(callId: string): void {
    const session = this.activeCalls.get(callId);
    if (!session || !this.sipSocket) return;

    const ourPort = this.sipSocket.address().port;
    const byeMsg = buildSipMessage(
      `BYE sip:${this.sipDomain} SIP/2.0`,
      [
        ['Via', `SIP/2.0/UDP ${this.localIp}:${ourPort};branch=${generateBranch()}`],
        ['From', session.toHeader + (session.toHeader.includes(';tag=') ? '' : `;tag=${generateTag()}`)],
        ['To', session.fromHeader],
        ['Call-ID', session.callId],
        ['CSeq', `${session.cseq + 1} BYE`],
        ['Max-Forwards', '70'],
      ],
      ''
    );

    this.sipSocket.send(Buffer.from(byeMsg), this.sipServerPort, this.sipServerHost);
    this.cleanupCall(callId);
  }

  /** Register with the SIP server */
  async register(): Promise<void> {
    if (!this.isConfigured()) {
      console.warn('[SIP] SIP credentials not configured. AI calling via SIP will not work.');
      return;
    }

    return new Promise<void>((resolve, reject) => {
      this.sipSocket = dgram.createSocket('udp4');

      this.sipSocket.on('error', (err) => {
        console.error('[SIP] Socket error:', err.message);
        reject(err);
      });

      this.sipSocket.on('message', (msg, rinfo) => {
        this.handleSipMessage(msg.toString(), rinfo);
      });

      this.sipSocket.bind(this.sipListenPort, () => {
        const addr = this.sipSocket!.address();
        if (this.localIp === '0.0.0.0') {
          this.localIp = this.getLocalIp();
        }
        console.log(`[SIP] SIP socket bound to ${addr.address}:${addr.port} (Asterisk must reach this for INVITE)`);

        this.sendRegister();

        this.registerInterval = setInterval(() => {
          if (this.sipSocket) this.sendRegister();
        }, 60_000);

        resolve();
      });
    });
  }

  /** Unregister and close sockets */
  unregister(): void {
    if (this.registerInterval) {
      clearInterval(this.registerInterval);
      this.registerInterval = null;
    }

    if (this.sipSocket && this.isConfigured()) {
      this.sendRegister(0);
    }

    for (const [callId] of this.activeCalls) {
      this.cleanupCall(callId);
    }

    if (this.sipSocket) {
      this.sipSocket.close();
      this.sipSocket = null;
    }

    this.registered = false;
    console.log('[SIP] Unregistered and sockets closed');
  }

  isRegistered(): boolean {
    return this.registered;
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  private getLocalIp(): string {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name] || []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
    return '127.0.0.1';
  }

  private sendRegister(expires = 3600): void {
    if (!this.sipSocket) return;

    const addr = this.sipSocket.address();
    const branch = generateBranch();
    const callId = generateCallId();
    const tag = generateTag();

    const msg = buildSipMessage(
      `REGISTER sip:${this.sipDomain} SIP/2.0`,
      [
        ['Via', `SIP/2.0/UDP ${this.localIp}:${addr.port};branch=${branch};rport`],
        ['From', `<sip:${this.sipUsername}@${this.sipDomain}>;tag=${tag}`],
        ['To', `<sip:${this.sipUsername}@${this.sipDomain}>`],
        ['Call-ID', callId],
        ['CSeq', '1 REGISTER'],
        ['Contact', `<sip:${this.sipUsername}@${this.localIp}:${addr.port}>`],
        ['Max-Forwards', '70'],
        ['Expires', String(expires)],
        ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
      ],
      ''
    );

    this.sipSocket.send(Buffer.from(msg), this.sipServerPort, this.sipServerHost, (err) => {
      if (err) {
        this.registerFailCount++;
        if (this.registerFailCount <= 3 || this.registerFailCount % 30 === 0) {
          console.error(`[SIP] Failed to send REGISTER (attempt ${this.registerFailCount}): ${err.message}`);
          if (this.registerFailCount === 3) {
            console.warn('[SIP] Suppressing further REGISTER errors. Will log every 30th attempt. Check tunnel/network.');
          }
        }
      } else {
        this.registerFailCount = 0;
        // console.log(`[SIP] REGISTER sent to ${this.sipServerHost}:${this.sipServerPort} (expires=${expires})`);
      }
    });
  }

  private sendRegisterWithAuth(
    realm: string,
    nonce: string,
    originalCallId: string,
    originalFrom: string,
    originalTo: string,
    originalTag: string,
    expires = 3600
  ): void {
    if (!this.sipSocket) return;
    const addr = this.sipSocket.address();
    const branch = generateBranch();

    const ha1 = crypto
      .createHash('md5')
      .update(`${this.sipUsername}:${realm}:${this.sipPassword}`)
      .digest('hex');
    const ha2 = crypto
      .createHash('md5')
      .update(`REGISTER:sip:${this.sipDomain}`)
      .digest('hex');
    const response = crypto
      .createHash('md5')
      .update(`${ha1}:${nonce}:${ha2}`)
      .digest('hex');

    const authHeader = `Digest username="${this.sipUsername}", realm="${realm}", nonce="${nonce}", uri="sip:${this.sipDomain}", response="${response}", algorithm=MD5`;

    const msg = buildSipMessage(
      `REGISTER sip:${this.sipDomain} SIP/2.0`,
      [
        ['Via', `SIP/2.0/UDP ${this.localIp}:${addr.port};branch=${branch};rport`],
        ['From', originalFrom.includes(';tag=') ? originalFrom : `${originalFrom};tag=${originalTag}`],
        ['To', originalTo],
        ['Call-ID', originalCallId],
        ['CSeq', '2 REGISTER'],
        ['Contact', `<sip:${this.sipUsername}@${this.localIp}:${addr.port}>`],
        ['Max-Forwards', '70'],
        ['Authorization', authHeader],
        ['Expires', String(expires)],
        ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
      ],
      ''
    );

    this.sipSocket.send(Buffer.from(msg), this.sipServerPort, this.sipServerHost, (err) => {
      if (err) {
        console.error('[SIP] Failed to send authenticated REGISTER:', err.message);
      } else {
        console.log('[SIP] Authenticated REGISTER sent');
      }
    });
  }

  private handleSipMessage(raw: string, rinfo: dgram.RemoteInfo): void {
    const msg = parseSipMessage(raw);
    const method = msg.startLine.split(' ')[0] ?? '';

    if (msg.startLine.startsWith('SIP/2.0')) {
      const statusCode = parseInt(msg.startLine.split(' ')[1] ?? '0', 10);
      this.handleSipResponse(statusCode, msg, rinfo);
    } else if (method === 'INVITE') {
      this.handleInvite(msg, rinfo);
    } else if (method === 'BYE') {
      this.handleBye(msg, rinfo);
    } else if (method === 'ACK') {
      // ACK received, nothing to do
    } else if (method === 'OPTIONS') {
      this.handleOptions(msg, rinfo);
    } else if (method === 'CANCEL') {
      this.handleCancel(msg, rinfo);
    }
  }

  private handleSipResponse(statusCode: number, msg: SipMessage, _rinfo: dgram.RemoteInfo): void {
    if (statusCode === 401 || statusCode === 407) {
      const authHeader = msg.headers.get('www-authenticate') || msg.headers.get('proxy-authenticate') || '';
      const realmMatch = authHeader.match(/realm="([^"]+)"/);
      const nonceMatch = authHeader.match(/nonce="([^"]+)"/);
      if (realmMatch && nonceMatch) {
        const fromHeader = msg.headers.get('from') || '';
        const toHeader = msg.headers.get('to') || '';
        const callIdHeader = msg.headers.get('call-id') || '';
        const tag = extractTag(fromHeader) || generateTag();
        this.sendRegisterWithAuth(
          realmMatch[1] ?? '',
          nonceMatch[1] ?? '',
          callIdHeader,
          fromHeader,
          toHeader,
          tag
        );
      }
    } else if (statusCode === 200) {
      const cseqHeader = msg.headers.get('cseq') || '';
      if (cseqHeader.includes('REGISTER')) {
        this.registered = true;
        console.log('[SIP] Successfully registered with', this.sipServerHost);
      }
    } else if (statusCode >= 400) {
      console.warn(`[SIP] Received ${statusCode} response: ${msg.startLine}`);
    }
  }

  private handleInvite(msg: SipMessage, rinfo: dgram.RemoteInfo): void {
    if (!this.sipSocket) return;

    const callId = msg.headers.get('call-id') || '';
    const fromHeader = msg.headers.get('from') || '';
    const toHeader = msg.headers.get('to') || '';
    const viaHeader = msg.headers.get('via') || '';
    const contactHeader = msg.headers.get('contact') || '';
    const cseqStr = msg.headers.get('cseq') || '1 INVITE';
    const cseq = parseInt(cseqStr.split(' ')[0] ?? '1', 10) || 1;

    console.log(`[SIP] Incoming INVITE: Call-ID=${callId.substring(0, 20)}... from ${rinfo.address}:${rinfo.port}`);

    const remoteMedia = parseSdpMedia(msg.body);
    if (!remoteMedia) {
      console.error('[SIP] No valid SDP media in INVITE');
      this.send100Trying(msg, rinfo);
      this.send4xx(msg, rinfo, 488, 'Not Acceptable Here');
      return;
    }

    // Send 100 Trying
    this.send100Trying(msg, rinfo);

    const localRtpPort = this.getNextRtpPort();
    if (!localRtpPort) {
      console.error('[SIP] No free RTP port in range. Rejecting INVITE.');
      this.send4xx(msg, rinfo, 503, 'Service Unavailable');
      return;
    }

    const rtpSocket = dgram.createSocket('udp4');
    rtpSocket.bind(localRtpPort, () => {
      const ssrc = crypto.randomBytes(4).readUInt32BE(0);

      const session: SipCallSession = {
        callId,
        remoteRtpIp: remoteMedia.ip,
        remoteRtpPort: remoteMedia.port,
        localRtpPort,
      rtpPayloadType: remoteMedia.payloadType,
        rtpSocket,
        rtpSsrc: ssrc,
        rtpSeq: 0,
        rtpTimestamp: 0,
        fromHeader,
        toHeader,
        viaHeader,
        contactHeader,
        cseq,
      };

      this.activeCalls.set(callId, session);

      // Listen for incoming RTP
      rtpSocket.on('message', (rtpBuf) => {
        const parsed = parseRtpPacket(rtpBuf);
        if (!parsed) return;
        let payloadMulaw: Buffer | null = null;
        if (parsed.pt === PCMU_PAYLOAD_TYPE) {
          payloadMulaw = parsed.payload;
        } else if (parsed.pt === PCMA_PAYLOAD_TYPE) {
          // Convert A-law -> linear -> μ-law for downstream pipeline
          const linear = alawBufferToLinear(parsed.payload);
          payloadMulaw = linearBufferToMulaw(linear);
        } else {
          return;
        }
        if (this.onAudioDataHandler) {
          this.onAudioDataHandler(callId, payloadMulaw);
        }
        this.emit('audio', callId, payloadMulaw);
      });

      // Send 200 OK with SDP
      const sdp = buildSdp(this.localIp, localRtpPort);
      const localTag = generateTag();
      const toWithTag = toHeader.includes(';tag=') ? toHeader : `${toHeader};tag=${localTag}`;

      const okMsg = buildSipMessage(
        'SIP/2.0 200 OK',
        [
          ['Via', viaHeader],
          ['From', fromHeader],
          ['To', toWithTag],
          ['Call-ID', callId],
          ['CSeq', cseqStr],
          ['Contact', `<sip:${this.sipUsername}@${this.localIp}:${this.sipSocket!.address().port}>`],
          ['Content-Type', 'application/sdp'],
          ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
        ],
        sdp
      );

      this.sipSocket!.send(Buffer.from(okMsg), rinfo.port, rinfo.address, (err) => {
        if (err) {
          console.error('[SIP] Failed to send 200 OK:', err.message);
          this.cleanupCall(callId);
          return;
        }
        console.log(`[SIP] 200 OK sent for Call-ID=${callId.substring(0, 20)}... RTP on port ${localRtpPort}`);

        if (this.onIncomingCallHandler) {
          this.onIncomingCallHandler(session);
        }
        this.emit('call', session);
      });
    });
  }

  private handleBye(msg: SipMessage, rinfo: dgram.RemoteInfo): void {
    const callId = msg.headers.get('call-id') || '';
    console.log(`[SIP] BYE received for Call-ID=${callId.substring(0, 20)}...`);

    // Send 200 OK for BYE
    if (this.sipSocket) {
      const viaHeader = msg.headers.get('via') || '';
      const fromHeader = msg.headers.get('from') || '';
      const toHeader = msg.headers.get('to') || '';
      const cseqHeader = msg.headers.get('cseq') || '1 BYE';

      const okMsg = buildSipMessage(
        'SIP/2.0 200 OK',
        [
          ['Via', viaHeader],
          ['From', fromHeader],
          ['To', toHeader],
          ['Call-ID', callId],
          ['CSeq', cseqHeader],
          ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
        ],
        ''
      );
      this.sipSocket.send(Buffer.from(okMsg), rinfo.port, rinfo.address);
    }

    if (this.onCallEndHandler) {
      this.onCallEndHandler(callId);
    }
    this.emit('callEnd', callId);
    this.cleanupCall(callId);
  }

  private handleOptions(msg: SipMessage, rinfo: dgram.RemoteInfo): void {
    if (!this.sipSocket) return;
    const viaHeader = msg.headers.get('via') || '';
    const fromHeader = msg.headers.get('from') || '';
    const toHeader = msg.headers.get('to') || '';
    const callId = msg.headers.get('call-id') || '';
    const cseqHeader = msg.headers.get('cseq') || '1 OPTIONS';

    const okMsg = buildSipMessage(
      'SIP/2.0 200 OK',
      [
        ['Via', viaHeader],
        ['From', fromHeader],
        ['To', toHeader.includes(';tag=') ? toHeader : `${toHeader};tag=${generateTag()}`],
        ['Call-ID', callId],
        ['CSeq', cseqHeader],
        ['Allow', 'INVITE, ACK, BYE, CANCEL, OPTIONS'],
        ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
      ],
      ''
    );
    this.sipSocket.send(Buffer.from(okMsg), rinfo.port, rinfo.address);
  }

  private handleCancel(msg: SipMessage, rinfo: dgram.RemoteInfo): void {
    const callId = msg.headers.get('call-id') || '';
    console.log(`[SIP] CANCEL received for Call-ID=${callId.substring(0, 20)}...`);

    if (this.sipSocket) {
      const viaHeader = msg.headers.get('via') || '';
      const fromHeader = msg.headers.get('from') || '';
      const toHeader = msg.headers.get('to') || '';
      const cseqHeader = msg.headers.get('cseq') || '1 CANCEL';

      const okMsg = buildSipMessage(
        'SIP/2.0 200 OK',
        [
          ['Via', viaHeader],
          ['From', fromHeader],
          ['To', toHeader],
          ['Call-ID', callId],
          ['CSeq', cseqHeader],
          ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
        ],
        ''
      );
      this.sipSocket.send(Buffer.from(okMsg), rinfo.port, rinfo.address);
    }

    if (this.onCallEndHandler) {
      this.onCallEndHandler(callId);
    }
    this.emit('callEnd', callId);
    this.cleanupCall(callId);
  }

  private send100Trying(msg: SipMessage, rinfo: dgram.RemoteInfo): void {
    if (!this.sipSocket) return;
    const tryingMsg = buildSipMessage(
      'SIP/2.0 100 Trying',
      [
        ['Via', msg.headers.get('via') || ''],
        ['From', msg.headers.get('from') || ''],
        ['To', msg.headers.get('to') || ''],
        ['Call-ID', msg.headers.get('call-id') || ''],
        ['CSeq', msg.headers.get('cseq') || ''],
        ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
      ],
      ''
    );
    this.sipSocket.send(Buffer.from(tryingMsg), rinfo.port, rinfo.address);
  }

  private send4xx(msg: SipMessage, rinfo: dgram.RemoteInfo, code: number, reason: string): void {
    if (!this.sipSocket) return;
    const errMsg = buildSipMessage(
      `SIP/2.0 ${code} ${reason}`,
      [
        ['Via', msg.headers.get('via') || ''],
        ['From', msg.headers.get('from') || ''],
        ['To', msg.headers.get('to') || ''],
        ['Call-ID', msg.headers.get('call-id') || ''],
        ['CSeq', msg.headers.get('cseq') || ''],
        ['User-Agent', 'MaxpineCRM-AIBot/1.0'],
      ],
      ''
    );
    this.sipSocket.send(Buffer.from(errMsg), rinfo.port, rinfo.address);
  }

  private cleanupCall(callId: string): void {
    this.stopPlayoutBuffer(callId);
    const session = this.activeCalls.get(callId);
    if (session) {
      this.releaseRtpPort(session.localRtpPort);
      try {
        session.rtpSocket.close();
      } catch {
        // socket already closed
      }
      this.activeCalls.delete(callId);
      console.log(`[SIP] Call cleaned up: ${callId.substring(0, 20)}...`);
    }
  }
}

export const sipService = new SipService();
