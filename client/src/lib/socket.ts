import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL } from '../api';

function parseBoolEnv(value: string | undefined): boolean | undefined {
  if (value === undefined || value === '') return undefined;
  const v = value.trim().toLowerCase();
  if (v === '0' || v === 'false' || v === 'no') return false;
  if (v === '1' || v === 'true' || v === 'yes') return true;
  return undefined;
}

function isSocketClientEnabled(): boolean {
  const explicit = parseBoolEnv(import.meta.env.VITE_ENABLE_SOCKET as string | undefined);
  if (explicit === false) return false;
  return true;
}

function resolveSocketUrl(): string | null {
  const fromEnv = (import.meta.env.VITE_SOCKET_URL as string | undefined)?.trim();
  if (fromEnv !== undefined && fromEnv.length > 0) {
    return fromEnv;
  }
  const base = API_BASE_URL?.trim() ?? '';
  return base.length > 0 ? base : null;
}

class SocketService {
  private socket: Socket | null = null;

  /**
   * Returns the existing Socket.IO instance if present; otherwise creates one.
   * Callers must not rely on getting a new instance on each call — duplicates
   * caused hundreds of reconnect loops and console spam when profile re-rendered.
   */
  connect(): Socket | null {
    if (!isSocketClientEnabled()) {
      return null;
    }

    const url = resolveSocketUrl();
    if (!url) {
      return null;
    }

    if (this.socket) {
      return this.socket;
    }

    try {
      this.socket = io(url, {
        // Polling first avoids some environments where websocket fails before upgrade
        transports: ['polling', 'websocket'],
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 8,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 20000,
        timeout: 20000,
      });

      return this.socket;
    } catch {
      this.socket = null;
      return null;
    }
  }

  /**
   * Get socket instance
   */
  getSocket(): Socket | null {
    return this.socket;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  /**
   * Disconnect
   */
  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

// Export singleton instance
export const metaSocket = new SocketService();
export default metaSocket;
