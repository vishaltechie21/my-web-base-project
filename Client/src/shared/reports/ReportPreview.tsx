import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { PrintSheet, type PrintFormat } from '@shared/print'
import { PAPER_MM } from '@shared/print/printFormat'
import { cn } from '@shared/utils/cn'
import { isNumeric, showValue, totalsOf } from './reportTables'
import type { ReportContent, ReportTable } from './reportTypes'

const PX_PER_MM = 96 / 25.4

function PreviewTable({ table }: { table: ReportTable }) {
  const totals = totalsOf(table)
  const cell = (column: ReportTable['columns'][number]) => cn('border border-neutral-300 px-1.5 py-1 align-top', isNumeric(column) ? 'whitespace-nowrap text-right tabular-nums' : 'text-left', column.type === 'date' && 'whitespace-nowrap')
  return (
    <section className="mt-3">
      {table.title && <h2 className="print-block mb-1 text-xs font-bold text-neutral-900">{table.title}</h2>}
      <table className="w-full border-collapse text-[11px] leading-snug text-neutral-800">
        <thead>
          <tr className="bg-neutral-100">
            {table.columns.map((column) => <th key={column.key} scope="col" className={cn(cell(column), 'whitespace-normal font-bold text-neutral-900')}>{column.header}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={index}>
              {table.columns.map((column) => <td key={column.key} className={cell(column)}>{showValue(row[column.key], column.type)}</td>)}
            </tr>
          ))}
          {table.rows.length === 0 && <tr><td colSpan={table.columns.length} className="border border-neutral-300 px-2 py-4 text-center text-neutral-500">Nothing to show</td></tr>}
          {/* A row and not a table foot, which a browser prints again on every page. */}
          {totals && (
            <tr className="bg-neutral-100 font-bold text-neutral-900">
              {table.columns.map((column, index) => (
                <td key={column.key} className={cell(column)}>
                  {totals[column.key] !== undefined ? showValue(totals[column.key], column.type) : index === 0 ? 'Total' : ''}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}

/** The page as it will be printed, with the letterhead of the organization. Every report uses this one. */
export default function ReportPreview({ title, reference, format, content, isFit }: {
  title: string
  /** The dates, beside the title. */
  reference: string
  format: PrintFormat
  content: ReportContent
  /** Makes the page small enough for the screen, instead of scrolling sideways. */
  isFit: boolean
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new ResizeObserver(() => setRoom(element.clientWidth))
    observer.observe(element)
    setRoom(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  const [short, long] = PAPER_MM[format.paper]
  const isSideways = format.orientation === 'landscape'
  const width = (isSideways ? long : short) * PX_PER_MM
  const height = (isSideways ? short : long) * PX_PER_MM
  const page: CSSProperties = {
    width,
    minHeight: height,
    padding: `${format.marginMm}mm`,
    zoom: isFit && room > 0 ? Math.min(1, room / width) : 1,
  }

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100 p-2 sm:p-4">
      <div ref={frame} data-print-preview className="overflow-x-auto">
        <div className="mx-auto box-border bg-white shadow-md" style={page}>
          <PrintSheet format={format} title={title} reference={reference}>
            {content.summary && content.summary.length > 0 && (
              <dl className="print-block mt-3 flex flex-wrap gap-2">
                {content.summary.map(({ label, value, type }) => (
                  <div key={label} className="min-w-28 flex-1 rounded border border-neutral-300 px-2 py-1.5">
                    <dt className="text-[10px] text-neutral-500">{label}</dt>
                    <dd className="text-sm font-bold tabular-nums text-neutral-900">{showValue(value, type)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {content.tables.map((table, index) => <PreviewTable key={table.title ?? index} table={table} />)}
            {content.note && <p className="print-block mt-3 text-[10px] text-neutral-500">{content.note}</p>}
          </PrintSheet>
        </div>
      </div>
    </div>
  )
}
