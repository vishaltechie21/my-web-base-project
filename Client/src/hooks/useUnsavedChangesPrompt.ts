import { useEffect, useMemo, useRef } from 'react'
import type { SweetAlertIcon } from 'sweetalert2'
import type { NavigateOptions, To } from 'react-router-dom'
import { UNSAVED_CHANGES_EVENT, type NavigationGuardDetail } from './useNavigationGuard'

type GuardAction = (to: To | number, options?: NavigateOptions) => Promise<boolean | void> | boolean | void

export interface UseUnsavedChangesPromptOptions {
  active: boolean
  soft?: boolean
  message: string
  confirmText?: string
  denyText?: string
  cancelText?: string
  icon?: SweetAlertIcon
  onConfirm?: GuardAction | null
  onDeny?: GuardAction | null
  beforeUnload?: boolean
  source?: string
  timelineEventId?: string | null
}

export interface UseFilterClearGuardOptions {
  active: boolean
  onClear: () => void
  beforeUnload?: boolean
  message?: string
  confirmText?: string
  cancelText?: string
  icon?: SweetAlertIcon
}

const DEFAULT_ICON: SweetAlertIcon = 'warning'

/**
 * Broadcasts unsaved-change state to the global navigation guard and optionally
 * attaches a `beforeunload` listener. Consumers provide save/discard callbacks
 * which will be invoked when the guard confirmation dialog is accepted.
 */
export function useUnsavedChangesPrompt({
  active,
  soft,
  message,
  confirmText,
  denyText,
  cancelText,
  icon = DEFAULT_ICON,
  onConfirm = null,
  onDeny = null,
  beforeUnload = true,
  source = 'default-source',
  timelineEventId
}: UseUnsavedChangesPromptOptions): void {
  const confirmRef = useRef<GuardAction | null>(onConfirm)
  const denyRef = useRef<GuardAction | null>(onDeny)

  useEffect(() => {
    confirmRef.current = onConfirm
  }, [onConfirm])

  useEffect(() => {
    denyRef.current = onDeny
  }, [onDeny])

  const detail = useMemo<NavigationGuardDetail & {
    source?: string
    timelineEventId?: string | null
  }>(() => {
    if (!active) {
      return { disabled: false, soft, source }
    }

    const confirmCallback = confirmRef.current
      ? (to: To | number, options?: NavigateOptions) => confirmRef.current?.(to, options)
      : null
    const denyCallback = denyRef.current
      ? (to: To | number, options?: NavigateOptions) => denyRef.current?.(to, options)
      : null

    return {
      disabled: true,
      soft,
      message,
      confirmText,
      denyText,
      cancelText,
      icon,
      onConfirm: confirmCallback,
      onDeny: denyCallback,
      source,
      timelineEventId
    }
  }, [active, message, confirmText, denyText, cancelText, icon, source, timelineEventId, soft])

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(UNSAVED_CHANGES_EVENT, {
        detail
      })
    )

    return () => {
      window.dispatchEvent(
        new CustomEvent(UNSAVED_CHANGES_EVENT, {
          detail: { disabled: false, soft, source }
        })
      )
    }
  }, [detail, source, soft])

  useEffect(() => {
    if (!beforeUnload) {
      return
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!active) {
        return
      }
      event.preventDefault()
       
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [active, beforeUnload])
}

export function useFilterClearGuard({
  active,
  onClear,
  beforeUnload = false,
  message = 'Please clear the filters before leaving this tab.',
  confirmText = 'Clear Filters',
  cancelText = 'Stay',
  icon = DEFAULT_ICON,
  source = 'filter-guard'
}: UseFilterClearGuardOptions & { source?: string }): void {
  useUnsavedChangesPrompt({
    active,
    message,
    confirmText,
    cancelText,
    icon,
    onConfirm: () => {
      onClear()
    },
    beforeUnload,
    source,
    soft: true
  })
}
