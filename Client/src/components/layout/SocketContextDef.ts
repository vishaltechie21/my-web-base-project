import { createContext } from 'react'

export interface SocketContextType {
  isConnected: boolean;
  socket: any;
}

export const SocketContext = createContext<SocketContextType | undefined>(undefined)
