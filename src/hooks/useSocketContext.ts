import { useContext } from 'react'
import { SocketContext } from '../components/layout/SocketProvider'

export function useSocketContext() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocketContext must be used within a SocketProvider');
  }
  return context;
}
