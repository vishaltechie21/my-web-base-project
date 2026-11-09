import { useContext } from 'react'
import { SocketContext } from '@core/realtime/SocketContextDef'

export function useSocketContext() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocketContext must be used within a SocketProvider');
  }
  return context;
}
