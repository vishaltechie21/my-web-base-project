import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { metaSocket } from '../../lib/socket';

interface SocketContextType {
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

interface SocketProviderProps {
  children: ReactNode;
}

export function SocketProvider({ children }: SocketProviderProps) {
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    console.log('🚀 SocketProvider: Initializing Socket.IO connection...');

    // Connect to Socket.IO
    const socketInstance = metaSocket.connect();

    if (socketInstance) {
      // Listen for connection events
      socketInstance.on('connect', () => {
        console.log('✅ Socket.IO connected');
        setIsConnected(true);
      });

      socketInstance.on('disconnect', () => {
        console.log('❌ Socket.IO disconnected');
        setIsConnected(false);
      });

      socketInstance.on('connect_error', (error: Error) => {
        console.error('❌ Socket.IO connection error:', error);
        setIsConnected(false);
      });
    }

    // Cleanup on unmount
    return () => {
      console.log('🔌 SocketProvider: Cleaning up...');
      if (socketInstance) {
        socketInstance.off('connect');
        socketInstance.off('disconnect');
        socketInstance.off('connect_error');
      }
    };
  }, []);

  const value: SocketContextType = {
    isConnected,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocketContext() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocketContext must be used within a SocketProvider');
  }
  return context;
}

export default SocketProvider;

