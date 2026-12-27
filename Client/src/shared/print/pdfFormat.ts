/** Helpers for documents drawn with jsPDF, which cannot use `PrintSheet`. */

import type jsPDF from 'jspdf'
import { contactLine, type PrintFormat } from './printFormat'

export type Rgb = [number, number, number]

export function hexToRgb(hex: string): Rgb {
  const value = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0x0d9488
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export interface PdfImage {
  data: string
  /** Width divided by height, so a wide logo is not squeezed into a square. */
  ratio: number
}

/** Loads a logo as PNG data. Null when it cannot be read: the PDF goes on without it. */
export async function loadPdfImage(url: string): Promise<PdfImage | null> {
  if (!url) return null
  try {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    // Large enough to print sharply, small enough to keep the file light.
    const scale = Math.min(1, 600 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
    return { data: canvas.toDataURL('image/png'), ratio: canvas.width / canvas.height }
  } catch {
    return null
  }
}

/** The largest box of the image's own shape that fits. */
export function fitPdfImage(image: PdfImage, maxWidth: number, maxHeight: number): [number, number] {
  const width = Math.min(maxWidth, maxHeight * image.ratio)
  return [width, width / image.ratio]
}

/**
 * Draws the organization's letterhead at the top of the page.
 * @returns how far down the page it reached, in millimetres.
 */
export async function drawPdfLetterhead(doc: jsPDF, format: PrintFormat, margin: number): Promise<number> {
  if (format.headerStyle === 'blank') return margin + format.headerSpaceMm

  const width = doc.internal.pageSize.getWidth()
  const centered = format.headerStyle === 'centered'
  const logo = format.showLogo ? await loadPdfImage(format.logoUrl) : null
  let top = margin
  let left = margin
  let logoBottom = margin

  if (logo) {
    const [logoWidth, logoHeight] = fitPdfImage(logo, 60, format.logoHeightMm)
    doc.addImage(logo.data, 'PNG', centered ? (width - logoWidth) / 2 : margin, margin, logoWidth, logoHeight)
    logoBottom = margin + logoHeight
    if (centered) top = logoBottom + 2
    else left += logoWidth + 4
  }

  const maxWidth = width - margin - left
  const lines: Array<{ text: string; size: number; bold?: boolean }> = [
    { text: format.showName ? format.name : '', size: 14, bold: true },
    { text: format.tagline, size: 9, bold: true },
    { text: format.showAddress ? format.address : '', size: 8.5 },
    { text: format.showContact ? contactLine(format) : '', size: 8.5 },
    { text: format.showTaxId ? format.taxId : '', size: 8.5 },
  ]
  let y = top
  for (const line of lines) {
    if (!line.text) continue
    doc.setFontSize(line.size)
    doc.setFont('helvetica', line.bold ? 'bold' : 'normal')
    if (line.bold) doc.setTextColor(17, 24, 39)
    else doc.setTextColor(100, 116, 139)
    const wrapped = doc.splitTextToSize(line.text, maxWidth) as string[]
    const step = line.size * 0.42
    for (const part of wrapped) {
      y += step
      doc.text(part, centered ? width / 2 : left, y, { align: centered ? 'center' : 'left' })
    }
    y += 0.6
  }

  const bottom = Math.max(y, logoBottom) + 2
  doc.setDrawColor(...hexToRgb(format.accentColor))
  doc.setLineWidth(0.5)
  doc.line(margin, bottom, width - margin, bottom)
  return bottom
}
