import { useContext } from 'react'
import { SocketContext } from '../components/layout/SocketContextDef'

export function useSocketContext() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocketContext must be used within a SocketProvider');
  }
  return context;
}
