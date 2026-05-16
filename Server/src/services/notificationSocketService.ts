import { Server as SocketIOServer } from 'socket.io';

interface NotificationPayload {
  id?: string;
  title: string;
  body: string;
  type: string;
  [key: string]: unknown;
}

export class NotificationSocketService {
  private static io: SocketIOServer | null = null;

  static setSocketIO(io: SocketIOServer) {
    this.io = io;
  }

  static emitNotification(userId: string, notification: NotificationPayload) {
    if (this.io) {
      this.io.to(`user:${userId}`).emit('notification', notification);
    }
  }

  static emitSessionRevoked(userId: string, sessionId: string) {
    if (this.io) {
      console.log(`🔌 [Socket] Emitting session-revoked for user ${userId}, session ${sessionId}`);
      this.io.to(`user:${userId}`).emit('session-revoked', { sessionId });
    }
  }
}
