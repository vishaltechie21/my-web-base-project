import { Fragment, Suspense, useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Loader from '@shared/components/Loader'
import { Button } from '@shared/components/ui'
import { reopenScreen, SCREEN_DATA_CHANGED } from '@core/http/readCache'

/**
 * The current screen, redrawn when a background check finds newer data.
 *
 * It redraws by itself only while the user has not touched the screen. After
 * that it offers a button, and once they have typed it stays quiet, so a
 * filter, an open popup or a half-filled form is never lost.
 */
export default function ScreenOutlet() {
  const { pathname, search } = useLocation()
  const queryClient = useQueryClient()
  const screen = pathname + search
  const [version, setVersion] = useState(0)
  const [offerFor, setOfferFor] = useState<string | null>(null)

  const redraw = useCallback(() => {
    reopenScreen()
    setOfferFor(null)
    void queryClient.invalidateQueries()
    setVersion((current) => current + 1)
  }, [queryClient])

  useEffect(() => {
    let used = false
    let typed = false
    const onUse = () => {
      used = true
    }
    const onType = () => {
      typed = true
    }
    const onChanged = () => {
      if (typed) return
      if (used) setOfferFor(screen)
      else redraw()
    }

    const useEvents = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    for (const name of useEvents) {
      window.addEventListener(name, onUse, { capture: true, passive: true })
    }
    window.addEventListener('input', onType, { capture: true })
    window.addEventListener(SCREEN_DATA_CHANGED, onChanged)
    return () => {
      for (const name of useEvents) window.removeEventListener(name, onUse, { capture: true })
      window.removeEventListener('input', onType, { capture: true })
      window.removeEventListener(SCREEN_DATA_CHANGED, onChanged)
    }
  }, [screen, redraw])

  return (
    <>
      {offerFor === screen && (
        <div role="status" className="sticky top-1 z-30 flex h-0 justify-center overflow-visible">
          <Button size="sm" icon="fas fa-rotate" onClick={redraw} className="shadow-lg">
            New data, tap to refresh
          </Button>
        </div>
      )}
      <Suspense fallback={<Loader />}>
        <Fragment key={version}>
          <Outlet />
        </Fragment>
      </Suspense>
    </>
  )
}
