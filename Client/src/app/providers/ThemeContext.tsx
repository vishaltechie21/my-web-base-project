import type { ReactNode } from 'react'
import { useState } from 'react'
import { ThemeContext } from '@shared/hooks/theme-context'
import { applyAccent, readStoredAccent, storeAccent } from '@shared/theme/accent'

export function ThemeProvider({ children }: { children: ReactNode }) {
  // main.tsx has already applied this color before the first render.
  const [accent, setAccentState] = useState(readStoredAccent)

  const setAccent = (hex: string) => {
    setAccentState(hex)
    applyAccent(hex)
    storeAccent(hex)
  }

  return <ThemeContext.Provider value={{ accent, setAccent }}>{children}</ThemeContext.Provider>
}
