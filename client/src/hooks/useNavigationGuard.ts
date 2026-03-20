import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom'
import Swal, { type SweetAlertIcon } from 'sweetalert2'

type GuardCallback = (to: To | number, options?: NavigateOptions) => Promise<boolean | void> | boolean | void

export interface NavigationGuardDetail {
  disabled?: boolean
  message?: string
  confirmText?: string
  denyText?: string
  cancelText?: string
  icon?: SweetAlertIcon
  onConfirm?: GuardCallback | null
  onDeny?: GuardCallback | null
}

interface GuardState {
  disabled: boolean
  message: string
  confirmText?: string
  denyText?: string
  cancelText?: string
  icon: SweetAlertIcon
  onConfirm?: GuardCallback | null
  onDeny?: GuardCallback | null
}

const DEFAULT_MESSAGE = 'Please save or cancel your changes before navigating away.'
const ACTION_SETTLE_DELAY_MS = 75
export const UNSAVED_CHANGES_EVENT = 'lead-profile-edit-state-change' as const

const swalThemeCustomClass = {
  popup: 'swal2-popup-theme',
  title: 'swal2-title-theme',
  htmlContainer: 'swal2-html-theme',
  confirmButton: 'swal2-confirm-theme',
  denyButton: 'swal2-deny-theme',
  cancelButton: 'swal2-cancel-theme'
} as const

/**
 * Shared navigation guard hook. Listens to global `lead-profile-edit-state-change`
 * events so edit/create flows can register unsaved-change handlers.
 *
 * When a guard is active the returned `attemptNavigation` helper shows the
 * appropriate SweetAlert prompt (save / discard / cancel) before navigating.
 */
export function useNavigationGuard(defaultMessage: string = DEFAULT_MESSAGE) {
  const navigate = useNavigate()
  const [guardState, setGuardState] = useState<GuardState>({
    disabled: false,
    message: defaultMessage,
    icon: 'info'
  })
  const guardStateRef = useRef(guardState)

  useEffect(() => {
    guardStateRef.current = guardState
  }, [guardState])

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<NavigationGuardDetail>).detail ?? {}
      const disabled = Boolean(detail.disabled)

      setGuardState({
        disabled,
        message: detail.message?.trim() || defaultMessage,
        confirmText: detail.confirmText ?? undefined,
        denyText: detail.denyText ?? undefined,
        cancelText: detail.cancelText ?? undefined,
        icon: detail.icon ?? (disabled ? 'warning' : 'info'),
        onConfirm: detail.onConfirm ?? null,
        onDeny: detail.onDeny ?? null
      })
    }

    window.addEventListener(UNSAVED_CHANGES_EVENT, handler as EventListener)
    return () => {
      window.removeEventListener(UNSAVED_CHANGES_EVENT, handler as EventListener)
    }
  }, [defaultMessage])

  const waitForGuardToSettle = useCallback(
    () => new Promise<void>((resolve) => {
      setTimeout(() => resolve(), ACTION_SETTLE_DELAY_MS)
    }),
    []
  )

  const commitNavigation = useCallback(
    (destination: To | number, navigateOptions?: NavigateOptions) => {
      if (typeof destination === 'number') {
        navigate(destination)
        return
      }

      navigate(destination, navigateOptions)
    },
    [navigate]
  )

  const attemptNavigation = useCallback(
    async (to: To | number, options?: NavigateOptions): Promise<boolean> => {
      if (!guardStateRef.current.disabled) {
        commitNavigation(to, options)
        return true
      }

      const stateSnapshot = guardStateRef.current
      const hasDecisionActions = Boolean(stateSnapshot.onConfirm || stateSnapshot.onDeny)

      if (hasDecisionActions) {
        const result = await Swal.fire({
          title: 'Unsaved Changes',
          text: stateSnapshot.message,
          icon: stateSnapshot.icon,
          showCancelButton: true,
          showDenyButton: Boolean(stateSnapshot.onDeny),
          confirmButtonText: stateSnapshot.confirmText || 'Save Changes',
          denyButtonText: stateSnapshot.denyText || 'Discard Changes',
          cancelButtonText: stateSnapshot.cancelText || 'Cancel',
          buttonsStyling: false,
          customClass: swalThemeCustomClass,
          allowOutsideClick: false,
          allowEscapeKey: false,
          reverseButtons: true,
          focusCancel: true,
          didOpen: () => {
            const container = document.querySelector('.swal2-container') as HTMLElement | null
            if (container) {
              container.style.zIndex = '10000'
            }
          }
        })

        if (result.isConfirmed) {
          try {
            if (stateSnapshot.onConfirm) {
              const outcome = await stateSnapshot.onConfirm(to, options)
              await waitForGuardToSettle()
              if (outcome === false) {
                return false
              }
            }
          } catch (error) {
            console.error('Navigation guard confirm action failed:', error)
            return false
          }

          commitNavigation(to, options)
          return true
        }

        if (result.isDenied) {
          try {
            if (stateSnapshot.onDeny) {
              const outcome = await stateSnapshot.onDeny(to, options)
              await waitForGuardToSettle()
              if (outcome === false) {
                return false
              }
            }
          } catch (error) {
            console.error('Navigation guard discard action failed:', error)
            return false
          }

          commitNavigation(to, options)
          return true
        }

        return false
      }

      await Swal.fire({
        title: 'Finish Editing',
        text: stateSnapshot.message,
        icon: stateSnapshot.icon,
        confirmButtonText: 'OK',
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement | null
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return false
    },
    [commitNavigation, waitForGuardToSettle]
  )

  // Handle browser back/forward buttons
  useEffect(() => {
    if (!guardState.disabled) {
      return
    }

    // Push a state to intercept back button
    window.history.pushState({ guardActive: true }, '', window.location.href)

    const handlePopState = async (event: PopStateEvent) => {
      // Check if this is a guard-triggered popstate
      if (event.state?.guardActive) {
        // User is trying to go back - prevent it and show dialog
        window.history.pushState({ guardActive: true }, '', window.location.href)
        
        const stateSnapshot = guardStateRef.current
        const hasDecisionActions = Boolean(stateSnapshot.onConfirm || stateSnapshot.onDeny)

        if (hasDecisionActions) {
          const result = await Swal.fire({
            title: 'Unsaved Changes',
            text: stateSnapshot.message,
            icon: stateSnapshot.icon,
            showCancelButton: true,
            showDenyButton: Boolean(stateSnapshot.onDeny),
            confirmButtonText: stateSnapshot.confirmText || 'Save Changes',
            denyButtonText: stateSnapshot.denyText || 'Discard Changes',
            cancelButtonText: stateSnapshot.cancelText || 'Cancel',
            buttonsStyling: false,
            customClass: swalThemeCustomClass,
            allowOutsideClick: false,
            allowEscapeKey: false,
            reverseButtons: true,
            focusCancel: true,
            didOpen: () => {
              const container = document.querySelector('.swal2-container') as HTMLElement | null
              if (container) {
                container.style.zIndex = '10000'
              }
            }
          })

          if (result.isConfirmed) {
            try {
              if (stateSnapshot.onConfirm) {
                await stateSnapshot.onConfirm(-1)
                await waitForGuardToSettle()
              }
            } catch (error) {
              console.error('Navigation guard confirm action failed:', error)
              return
            }
            // Remove guard state and navigate back
            window.history.replaceState(null, '', window.location.href)
            window.history.back()
            return
          }

          if (result.isDenied) {
            try {
              if (stateSnapshot.onDeny) {
                const navigationHandled = await stateSnapshot.onDeny(-1)
                await waitForGuardToSettle()
                // If onDeny returned true, it means navigation was already handled
                // Don't call window.history.back() in that case
                if (navigationHandled === true) {
                  // Navigation was handled by onDeny, just clean up guard state
                  window.history.replaceState(null, '', window.location.href)
                  return
                }
              }
            } catch (error) {
              console.error('Navigation guard discard action failed:', error)
              return
            }
            // Remove guard state and navigate back (only if navigation wasn't handled by onDeny)
            window.history.replaceState(null, '', window.location.href)
            window.history.back()
            return
          }
          
          // User cancelled - restore guard state
          window.history.pushState({ guardActive: true }, '', window.location.href)
        }
      }
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
      // Clean up guard state when guard is disabled
      if (window.history.state?.guardActive) {
        window.history.replaceState(null, '', window.location.href)
      }
    }
  }, [guardState.disabled, waitForGuardToSettle])

  useEffect(() => {
    if (!guardState.disabled) {
      return
    }

    const handleDocumentClick = (event: MouseEvent) => {
      if (!guardStateRef.current.disabled) {
        return
      }

      const target = event.target as HTMLElement | null
      if (!target) {
        return
      }

      if (target.closest('.swal2-container')) {
        return
      }

      const anchor = target.closest('a[href]') as HTMLAnchorElement | null
      if (!anchor) {
        return
      }

      const href = anchor.getAttribute('href')
      if (!href) {
        return
      }

      if (anchor.target === '_blank' || anchor.hasAttribute('download')) {
        return
      }

      const isExternal = anchor.host && anchor.host !== window.location.host
      if (isExternal) {
        return
      }

      if (
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:')
      ) {
        return
      }

      if ((href.startsWith('http://') || href.startsWith('https://')) && isExternal) {
        return
      }

      const anchorPath = `${anchor.pathname}${anchor.search}`
      const currentPath = `${window.location.pathname}${window.location.search}`
      if (anchorPath === currentPath) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()

      void attemptNavigation(href)
    }

    document.addEventListener('click', handleDocumentClick, true)

    return () => {
      document.removeEventListener('click', handleDocumentClick, true)
    }
  }, [attemptNavigation, guardState.disabled])

  return {
    guardState: guardStateRef.current,
    attemptNavigation
  }
}

