import { useEffect, useRef } from 'react'

/**
 * `setInterval` for refreshing data, paused while the tab is hidden.
 *
 * Returning to the tab runs the callback at once if a refresh was missed. It
 * does not run on mount; load the first time separately.
 */
export function useVisibleInterval(callback: () => void, intervalMs: number, enabled = true): void {
  const latest = useRef(callback)
  useEffect(() => {
    latest.current = callback
  }, [callback])

  useEffect(() => {
    if (!enabled) return
    let lastRun = Date.now()

    const runIfVisible = () => {
      if (document.visibilityState !== 'visible') return
      lastRun = Date.now()
      latest.current()
    }
    const onVisibilityChange = () => {
      if (Date.now() - lastRun >= intervalMs) runIfVisible()
    }

    const timer = window.setInterval(runIfVisible, intervalMs)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [intervalMs, enabled])
}
