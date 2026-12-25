import { useCallback, useEffect, useState } from 'react'

/**
 * The event Chromium fires when the app meets the install criteria.
 *
 * Declared here because it is not in TypeScript's DOM library: it is a
 * Chromium extension to the standard, which is also why every branch below
 * has to cope with it never arriving.
 */
interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt: () => Promise<void>
}

export type InstallMethod =
  /** Chromium gave us a prompt we can fire on a click. */
  | 'prompt'
  /** iOS Safari: no API exists, the user has to use the Share menu. */
  | 'ios-manual'
  /** Already running as an installed app, or the browser cannot install. */
  | 'unavailable'

function isIos(): boolean {
  if (typeof navigator === 'undefined') return false
  // iPadOS 13+ reports itself as a Mac, so the touch-point check is what
  // actually distinguishes an iPad from a desktop Safari.
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  if (window.matchMedia('(display-mode: standalone)').matches) return true
  // Safari's own non-standard flag, the only signal iOS gives us.
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true
}

/**
 * Whether this app can be installed right now, and how.
 *
 * Chromium fires `beforeinstallprompt` only when the manifest, icons and
 * serving conditions are all satisfied, so the button this drives appears
 * exactly when installing would actually work, and never on a browser or a
 * session where it would fail. iOS has no equivalent API at all — Safari
 * installs only through its Share menu — so that case is reported separately
 * rather than pretended away with a button that cannot do anything.
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState<boolean>(isStandalone)

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      // Without this Chromium shows its own mini-infobar instead and the
      // event is consumed, leaving our button with nothing to fire.
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }

    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const method: InstallMethod = installed
    ? 'unavailable'
    : deferred
      ? 'prompt'
      : isIos()
        ? 'ios-manual'
        : 'unavailable'

  /**
   * Fires the browser's install dialog. Resolves to whether the user accepted.
   *
   * The deferred event is single-use: once prompted it cannot be fired again,
   * so it is cleared either way rather than left to fail silently on a second
   * click.
   */
  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (!deferred) return false
    try {
      await deferred.prompt()
      const { outcome } = await deferred.userChoice
      return outcome === 'accepted'
    } finally {
      setDeferred(null)
    }
  }, [deferred])

  return { method, installed, promptInstall }
}
