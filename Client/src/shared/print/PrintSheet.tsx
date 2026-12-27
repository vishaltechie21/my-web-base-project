import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@shared/utils/cn'
import { formatDateTime } from '@shared/utils/formatters'
import { contactLine, type PrintDocumentKey, type PrintFormat, type PrintSettings } from './printFormat'
import { usePrintFormat } from './usePrintFormat'

/** The text size the documents are drawn at; other sizes scale from it. */
const DRAWN_AT_PT = 9

const FONTS: Record<PrintSettings['font'], string> = {
  sans: 'inherit',
  serif: 'Georgia, "Times New Roman", serif',
}

/**
 * Print rules, identical for every document.
 *
 * Whatever is not the sheet, or around it, is removed from the page rather
 * than made invisible, so it leaves no blank pages behind. What is around it
 * stops scrolling and clipping, so long documents run on to further pages.
 */
function printCss(format: PrintSettings): string {
  return `
@media print {
  @page { size: ${format.paper} ${format.orientation}; margin: ${format.marginMm}mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body *:not(:has([data-print-sheet])):not([data-print-sheet]):not([data-print-sheet] *) { display: none !important; }
  body *:has([data-print-sheet]) {
    display: block !important; position: static !important; overflow: visible !important;
    width: auto !important; max-width: none !important; height: auto !important; max-height: none !important; min-height: 0 !important;
    margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; background: none !important;
    transform: none !important; animation: none !important; zoom: 1 !important;
  }
  [data-print-sheet] {
    display: block !important; width: 100% !important; max-width: none !important;
    margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important;
    background: #fff !important; print-color-adjust: exact; -webkit-print-color-adjust: exact;
  }
  [data-print-sheet] .print-hide { display: none !important; }
  [data-print-sheet] .print-show { display: block !important; }
  [data-print-sheet] * { box-shadow: none !important; animation: none !important; }
  [data-print-sheet] :is(.overflow-x-auto, .overflow-y-auto, .overflow-auto, .overflow-hidden) { overflow: visible !important; max-height: none !important; }
  [data-print-sheet] table { width: 100% !important; min-width: 0 !important; }
  [data-print-sheet] thead { display: table-header-group !important; position: static !important; }
  [data-print-sheet] :is(tr, .print-block) { break-inside: avoid; }
  [data-print-sheet="content"] { zoom: ${format.fontSizePt / DRAWN_AT_PT}; }
  [data-print-sheet="content"] :is(button:not(th button), input, select, textarea, nav, [role="tablist"], [role="search"], th i, :has(> input, > select)) { display: none !important; }
}
`
}

function Letterhead({ format, title, reference }: { format: PrintFormat; title: string; reference?: ReactNode }) {
  const contact = contactLine(format)
  const centered = format.headerStyle === 'centered'
  const blank = format.headerStyle === 'blank'
  const scale = format.fontSizePt / DRAWN_AT_PT

  const heading = (title || reference) && (
    <div className={cn('min-w-0', format.headerStyle === 'split' ? 'text-right' : 'flex w-full items-end justify-between gap-4')}>
      <p className="text-sm font-bold uppercase tracking-wide text-primary">{title}</p>
      {reference && <div className="text-[11px] leading-relaxed text-neutral-600">{reference}</div>}
    </div>
  )

  if (blank) {
    return (
      <header className="print-block border-b-2 border-primary pb-2">
        <div aria-hidden style={{ height: `${format.headerSpaceMm / scale}mm` }} />
        {heading}
      </header>
    )
  }

  return (
    <header className={cn('print-block flex gap-x-6 gap-y-2 border-b-2 border-primary pb-3', centered ? 'flex-col items-center' : 'flex-wrap items-start justify-between')}>
      <div className={cn('flex min-w-0 gap-3', centered ? 'flex-col items-center text-center' : 'max-w-[70%] items-start')}>
        {format.showLogo && format.logoUrl && (
          <img
            src={format.logoUrl}
            alt=""
            className="w-auto shrink-0 object-contain"
            style={{ height: `${format.logoHeightMm / scale}mm`, maxWidth: `${60 / scale}mm` }}
          />
        )}
        <div className="min-w-0">
          {format.showName && format.name && <p className="text-lg font-bold leading-tight text-neutral-900">{format.name}</p>}
          {format.tagline && <p className="text-xs font-semibold text-neutral-700">{format.tagline}</p>}
          {format.showAddress && format.address && (
            <p className="whitespace-pre-line text-[11px] leading-snug text-neutral-600">{format.address}</p>
          )}
          {format.showContact && contact && <p className="text-[11px] text-neutral-600">{contact}</p>}
          {format.showTaxId && format.taxId && <p className="text-[11px] font-medium text-neutral-700">{format.taxId}</p>}
        </div>
      </div>
      {heading}
    </header>
  )
}

function SheetFooter({ format, signedBy, signature }: Pick<PrintSheetProps, 'format' | 'signedBy' | 'signature'>) {
  if (!format.footerText && !format.showPrintedOn && !format.showSignature) return null
  return (
    <footer className="print-block mt-6 space-y-3">
      {format.showSignature && (
        <div className={cn('ml-auto w-48 text-right', !signature && 'pt-10')}>
          {signature && <img src={signature} alt="Signature" className="ml-auto h-12 max-w-full object-contain object-right" />}
          <div className="border-t border-neutral-400 pt-1">
            {signedBy && <p className="text-xs font-semibold text-neutral-900">{signedBy}</p>}
            <p className="text-[11px] text-neutral-500">{format.signatureLabel}</p>
          </div>
        </div>
      )}
      {(format.footerText || format.showPrintedOn) && (
        <div className="border-t border-neutral-200 pt-2 text-center text-[10px] text-neutral-500">
          {format.footerText && <p className="whitespace-pre-line">{format.footerText}</p>}
          {format.showPrintedOn && <p>Printed {formatDateTime(new Date().toISOString())}</p>}
        </div>
      )}
    </footer>
  )
}

export interface PrintSheetProps {
  format: PrintFormat
  /** Used when the format sets no title of its own. */
  title?: string
  /** Number, date and the like, beside the title. */
  reference?: ReactNode
  signedBy?: ReactNode
  /** Picture of the signature, above the name. Without it there is room to sign by hand. */
  signature?: string | null
  /**
   * What the screen shows. `sheet`: the page as printed. `content`: the
   * children alone, with the letterhead added on paper. `hidden`: nothing.
   */
  screen?: 'sheet' | 'content' | 'hidden'
  className?: string
  children: ReactNode
}

/**
 * The one printed page. Put a document inside it and call `window.print()`:
 * the letterhead, colour, paper, text size and footer come from the format.
 */
export function PrintSheet({
  format,
  title = '',
  reference,
  signedBy,
  signature,
  screen = 'sheet',
  className,
  children,
}: PrintSheetProps) {
  const paperOnly = screen === 'content' ? 'hidden print:block' : undefined
  const paper = {
    '--color-primary': format.accentColor,
    fontFamily: FONTS[format.font],
    // A list is scaled as a whole by the print rules above.
    ...(screen !== 'content' && { zoom: format.fontSizePt / DRAWN_AT_PT }),
  } as CSSProperties

  return (
    <div
      data-print-sheet={screen}
      className={cn(screen === 'hidden' && 'hidden', className)}
      // A list keeps its normal look on screen; only its letterhead is styled.
      style={screen === 'content' ? undefined : paper}
    >
      <style>{printCss(format)}</style>
      <div className={paperOnly} style={screen === 'content' ? paper : undefined}>
        <Letterhead format={format} title={format.title || title} reference={reference} />
      </div>
      {children}
      <div className={paperOnly} style={screen === 'content' ? paper : undefined}>
        <SheetFooter format={format} signedBy={signedBy} signature={signature} />
      </div>
    </div>
  )
}

/** Gives a list or report screen the organization's letterhead when printed. */
export function PrintableScreen({
  document,
  title,
  className,
  children,
}: {
  document: PrintDocumentKey
  title: string
  className?: string
  children: ReactNode
}) {
  return (
    <PrintSheet format={usePrintFormat(document)} title={title} screen="content" className={className}>
      {children}
    </PrintSheet>
  )
}
