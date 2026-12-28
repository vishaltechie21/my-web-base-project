import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'

const PX_PER_MM = 96 / 25.4

const PAGE_CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: Arial, Helvetica, sans-serif; }
table { border-collapse: collapse; width: 100%; }
`

/**
 * Prints on paper that is not a normal page: a receipt roll or a sheet of
 * stickers. It uses a hidden page of its own, so the paper size and styles of
 * the screen do not get in the way.
 *
 * Leave `heightMm` out for a roll: the paper is cut to the length of the content.
 */
export async function printPages(content: ReactNode, size: { widthMm: number; heightMm?: number }): Promise<void> {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = `position:fixed;left:-10000px;top:0;border:0;width:${size.widthMm}mm;height:100px`
  document.body.append(frame)
  const page = frame.contentDocument
  const view = frame.contentWindow
  if (!page || !view) {
    frame.remove()
    throw new Error('This browser did not open the print page')
  }

  const style = page.createElement('style')
  style.textContent = PAGE_CSS
  page.head.append(style)
  const host = page.createElement('div')
  page.body.append(host)
  const root = createRoot(host)
  flushSync(() => root.render(content))

  await Promise.all(
    [...page.images].map((image) => (image.complete ? null : new Promise((done) => {
      image.onload = done
      image.onerror = done
    })))
  )
  const heightMm = size.heightMm ?? Math.ceil(host.getBoundingClientRect().height / PX_PER_MM) + 2
  style.textContent += `@page { size: ${size.widthMm}mm ${heightMm}mm; margin: 0; }`

  await new Promise<void>((done) => {
    view.addEventListener('afterprint', () => done(), { once: true })
    view.focus()
    view.print()
    // Some phones never say that printing ended.
    setTimeout(done, 60_000)
  })
  root.unmount()
  frame.remove()
}
