import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../api';

// Socket.IO connection configuration - uses the same base URL as the API
// This ensures socket works in both local and production environments
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_BASE_URL;

/**
 * Simple Socket.IO connection service
 * Only handles connection, no extra features
 */
class SocketService {
  private socket: Socket | null = null;

  /**
   * Connect to Socket.IO server
   */
  connect(): Socket | null {
    if (this.socket?.connected) {
      return this.socket;
    }

    console.log('🔌 Connecting to Socket.IO server...');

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
        console.log('✅ Socket.IO connected:', this.socket?.id);
      });

      this.socket.on('disconnect', (reason: string) => {
        console.log('❌ Socket.IO disconnected:', reason);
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

