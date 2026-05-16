import { createContext } from 'react'
import { Socket } from 'socket.io-client'

export interface SocketContextType {
  isConnected: boolean;
  socket: Socket | null;
}

export const SocketContext = createContext<SocketContextType | undefined>(undefined)
