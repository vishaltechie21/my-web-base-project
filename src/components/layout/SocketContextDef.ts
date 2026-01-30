import { createContext } from 'react'

export interface SocketContextType {
  isConnected: boolean
}

export const SocketContext = createContext<SocketContextType | undefined>(undefined)
