import { createContext } from 'react'

export interface ThemeContextType {
  accent: string
  setAccent: (hex: string) => void
}

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined)
