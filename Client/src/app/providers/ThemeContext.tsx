import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { ThemeContext, type Theme } from '@shared/hooks/theme-context'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem('crm-theme') as Theme | null
    return savedTheme || 'default'
  })

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme)
    localStorage.setItem('crm-theme', newTheme)
  }

  const toggleTheme = () => {
    const newTheme = theme === 'default' ? 'aurora' : 'default'
    setTheme(newTheme)
  }

  useEffect(() => {
    const root = window.document.documentElement
    root.classList.remove('theme-aurora')

    if (theme === 'aurora') {
      root.classList.add('theme-aurora')
    }
  }, [theme])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}