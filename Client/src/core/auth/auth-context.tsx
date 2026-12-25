import { createContext, useContext } from 'react'

export type AuthContextValue = {
  session: { 
    user: { 
      id: string; 
      email: string; 
      user_metadata: { name: string; role: string };
      sessionId?: string | null;
    } 
  } | null
  user: { 
    id: string; 
    email: string; 
    user_metadata: { name: string; role: string };
    sessionId?: string | null;
  } | null
  loading: boolean
  isAuthenticated: boolean
  currentRole: string | null
  signInWithPassword: (params: {
    email: string
    password: string
    rememberMe: boolean
    isolateTab?: boolean
  }) => Promise<{ error?: string; role?: string }>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
