import type { ReactNode } from 'react'
import { printPages } from './printPages'

/** Stickers on a roll print one to a page. A sheet holds a grid of them. */
export interface LabelPaper {
  label: string
  width: number
  height: number
  columns: number
  rows: number
}

const A4 = { widthMm: 210, heightMm: 297 }

/** Prints stickers one after another. Each one is drawn as large as `paper` says. */
export function printLabels(stickers: ReactNode[], { width, height, columns, rows }: LabelPaper): Promise<void> {
  const perPage = columns * rows
  const pages = Array.from({ length: Math.ceil(stickers.length / perPage) }, (_, page) => stickers.slice(page * perPage, (page + 1) * perPage))
  return printPages(
    pages.map((page, index) => (
      <div
        key={index}
        style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, ${width}mm)`, alignContent: 'start', breakAfter: index < pages.length - 1 ? 'page' : undefined }}
      >
        {page.map((sticker, position) => <div key={position}>{sticker}</div>)}
      </div>
    )),
    perPage > 1 ? A4 : { widthMm: width, heightMm: height },
  )
}
