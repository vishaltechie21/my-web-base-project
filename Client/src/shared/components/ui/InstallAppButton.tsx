import { useState } from 'react'
import { toast } from 'react-toastify'
import { Button } from './Button'
import { Modal } from './Modal'
import { useInstallPrompt } from '@shared/hooks/useInstallPrompt'
import type { ButtonSize, ButtonVariant } from './Button'

export interface InstallAppButtonProps {
  size?: ButtonSize
  variant?: ButtonVariant
  /** Stretch to the container width, for a menu or a narrow panel. */
  fullWidth?: boolean
  /** Show only the icon, for a crowded toolbar. */
  iconOnly?: boolean
  className?: string
}

/**
 * Installs the app: a desktop Chrome/Edge app, or an iOS home-screen icon.
 *
 * Renders NOTHING when installing is not possible — already installed, or a
 * browser that cannot (Firefox desktop, for one). A button that explains why
 * it will not work is worse than no button, and this is usually tucked into a
 * header where a dead control is pure noise.
 */
export function InstallAppButton({
  size = 'sm',
  variant = 'soft',
  iconOnly = false,
  fullWidth = false,
  className,
}: InstallAppButtonProps) {
  const { method, promptInstall } = useInstallPrompt()
  const [showIosHelp, setShowIosHelp] = useState(false)

  if (method === 'unavailable') return null

  if (method === 'ios-manual') {
    return (
      <>
        <Button
          size={size}
          variant={variant}
          icon="fa-solid fa-mobile-screen"
          iconOnly={iconOnly}
          fullWidth={fullWidth}
          {...(className ? { className } : {})}
          onClick={() => setShowIosHelp(true)}
        >
          Add to Home Screen
        </Button>

        <Modal
          isOpen={showIosHelp}
          onClose={() => setShowIosHelp(false)}
          title="Add to Home Screen"
          icon="fa-solid fa-mobile-screen"
          size="sm"
        >
          {/*
            iOS has no install API — Safari only offers this through its own
            Share menu, so the best we can do is say where it is. Chrome and
            Firefox on iOS cannot install at all; they all run WebKit but only
            Safari exposes the option.
          */}
          <ol className="flex flex-col gap-3 text-sm text-neutral-700">
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-700">
                1
              </span>
              <span>
                Tap the <strong>Share</strong> button{' '}
                <i className="fa-solid fa-arrow-up-from-bracket text-primary" aria-hidden="true" />{' '}
                at the bottom of Safari.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-700">
                2
              </span>
              <span>
                Scroll down and choose <strong>Add to Home Screen</strong>.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-700">
                3
              </span>
              <span>
                Tap <strong>Add</strong>. The app opens full screen, without the
                browser bars.
              </span>
            </li>
          </ol>
          <p className="mt-4 rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
            This only works in Safari. Chrome and Firefox on iPhone cannot add
            apps to the Home Screen.
          </p>
        </Modal>
      </>
    )
  }

  return (
    <Button
      size={size}
      variant={variant}
      icon="fa-solid fa-download"
      iconOnly={iconOnly}
      fullWidth={fullWidth}
      {...(className ? { className } : {})}
      onClick={() => {
        void promptInstall().then((accepted) => {
          if (accepted) toast.success('Installing — look for Vishray in your apps')
        })
      }}
    >
      Install app
    </Button>
  )
}

export default InstallAppButton
