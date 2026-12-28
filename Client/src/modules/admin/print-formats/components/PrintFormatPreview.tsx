import { useLayoutEffect, useRef, useState } from 'react'
import { PrintSheet, Receipt } from '@shared/print'
import type { PrintDocument, PrintFormat } from '@shared/print/printFormat'
import { SAMPLE_RECEIPT } from './sampleReceipt'

const PAPER_MM: Partial<Record<PrintFormat['paper'], [number, number]>> = {
  A4: [210, 297],
  A5: [148, 210],
  Letter: [216, 279],
  Legal: [216, 356],
}
const PX_PER_MM = 96 / 25.4
const SAMPLE_ROWS = [1, 2, 3, 4]

/** A sample page in the chosen format, shrunk to fit. Printing it prints a test page. */
export default function PrintFormatPreview({
  document,
  format,
}: {
  document: PrintDocument
  format: PrintFormat
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [frameWidth, setFrameWidth] = useState(600)

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry.contentRect.width))
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  if (document.isRoll) {
    return (
      <div ref={frameRef} className="flex justify-center overflow-x-auto rounded-xl bg-neutral-200/70 p-3">
        <div className="shadow-md">
          <Receipt format={format} data={SAMPLE_RECEIPT} />
        </div>
      </div>
    )
  }

  const [short, long] = PAPER_MM[format.paper] ?? [210, 297]
  const [width, height] = format.orientation === 'portrait' ? [short, long] : [long, short]

  return (
    <div ref={frameRef} className="overflow-hidden rounded-xl bg-neutral-200/70 p-3">
      <div
        className="mx-auto bg-white shadow-md"
        style={{
          width: `${width}mm`,
          minHeight: `${height}mm`,
          padding: `${format.marginMm}mm`,
          zoom: Math.min(1, frameWidth / (width * PX_PER_MM)),
        }}
      >
        <PrintSheet
          format={format}
          title={document.label}
          reference={
            <>
              <p className="font-mono">SAMPLE-0001</p>
              <p>Dated 01 Jan 2026</p>
            </>
          }
          signedBy={document.key === 'hospital_prescription' ? 'Dr. Sample Name' : undefined}
        >
          <table className="mt-4 w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-primary text-primary">
                {document.sampleColumns.map((column, index) => (
                  <th key={index} className="py-1.5 pr-2 font-bold">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SAMPLE_ROWS.map((row) => (
                <tr key={row} className="border-b border-neutral-200">
                  {document.sampleColumns.map((_, index) => (
                    <td key={index} className="py-1.5 pr-2 text-neutral-700">
                      {index === 0 ? `Sample line ${row}` : 'Sample'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {document.sections
            .filter((section) => !format.hiddenSections.includes(section.id))
            .map((section) => (
              <section key={section.id} className="mt-3 border-t border-neutral-200 pt-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">{section.label}</p>
                <p className="text-xs text-neutral-700">Sample text</p>
              </section>
            ))}
        </PrintSheet>
      </div>
    </div>
  )
}
