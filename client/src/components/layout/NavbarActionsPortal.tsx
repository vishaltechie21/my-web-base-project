import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const NAVBAR_ACTIONS_TARGET_ID = 'app-navbar-actions'

export default function NavbarActionsPortal({
  children,
  className = ''
}: {
  children: ReactNode
  className?: string
}) {
  const [target, setTarget] = useState<HTMLElement | null>(null)

  useEffect(() => {
    setTarget(document.getElementById(NAVBAR_ACTIONS_TARGET_ID))
  }, [])

  if (!target) {
    return null
  }

  return createPortal(
    <div
      className={`flex w-full min-w-0 max-w-full flex-wrap items-center justify-end gap-2 sm:gap-3 ${className}`}
    >
      {children}
    </div>,
    target
  )
}