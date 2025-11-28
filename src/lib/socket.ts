import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../api';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_BASE_URL;

class SocketService {
  private socket: Socket | null = null;

  connect(): Socket | null {
    if (this.socket?.connected) {
      return this.socket;
    }

    try {
      this.socket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        timeout: 20000,
      });

      this.socket.on('connect', () => {
        // connection established
      });

      this.socket.on('disconnect', () => {
        // socket disconnected
      });

      this.socket.on('connect_error', (error: Error) => {
        console.error('❌ Socket.IO connection error:', error);
      });

      return this.socket;
    } catch (error) {
      console.error('❌ Error creating Socket.IO connection:', error);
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
    return this.socket?.connected || false;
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