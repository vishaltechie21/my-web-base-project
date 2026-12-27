import { useEffect, useRef } from 'react'

/** A scanner types a key every few milliseconds; nobody types this fast by hand. */
const MAX_KEY_GAP_MS = 50
const MIN_LENGTH = 4

/** Puts back what the box held before the scanner typed into it. */
function restoreValue(target: EventTarget | null, value: string) {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return
  // React only notices a value set the way the browser sets it.
  const prototype = target instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(target, value)
  target.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * Listens for a USB or Bluetooth barcode scanner anywhere on the screen.
 *
 * Such a scanner is a keyboard: it types the code and presses Enter. It is told
 * apart from a person by speed, so it works wherever the cursor is, and what it
 * typed into that box is taken out again.
 */
export function useBarcodeScanner(onScan: (code: string) => void, enabled = true) {
  const handler = useRef(onScan)
  useEffect(() => {
    handler.current = onScan
  })

  useEffect(() => {
    if (!enabled) return
    let code = ''
    let lastKeyAt = 0
    let target: EventTarget | null = null
    let before = ''

    const onKeyDown = (event: KeyboardEvent) => {
      const isQuick = event.timeStamp - lastKeyAt <= MAX_KEY_GAP_MS
      lastKeyAt = event.timeStamp

      if (event.key === 'Enter' || event.key === 'Tab') {
        const scanned = isQuick && code.length >= MIN_LENGTH ? code : ''
        code = ''
        if (!scanned) return
        event.preventDefault()
        event.stopImmediatePropagation()
        restoreValue(target, before)
        handler.current(scanned)
        return
      }
      if (event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey) return
      if (!isQuick || !code) {
        code = ''
        target = event.target
        before = (target as HTMLInputElement | null)?.value ?? ''
      }
      code += event.key
    }

    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [enabled])
}
