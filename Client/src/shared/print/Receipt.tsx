import type { CSSProperties } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { contactLine, rollWidthMm, upiLink, type PrintFormat } from './printFormat'

export interface ReceiptData {
  /** Label and value rows under the shop's name: bill number, date, customer. */
  details: Array<[string, string]>
  lines: Array<{ name: string; note?: string; amount: string }>
  totals: Array<{ label: string; value: string; strong?: boolean }>
  /** Shows a UPI code for this much, when the format has a UPI ID. */
  payable?: number
  billNo: string
}

const row: CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: '2mm' }
const rule: CSSProperties = { borderTop: '1px dashed #000', margin: '1.5mm 0' }

/** One receipt for a thermal roll. Black only, and no wider than the paper. */
export function Receipt({ format, data }: { format: PrintFormat; data: ReceiptData }) {
  const contact = contactLine(format)
  const shows = (section: string) => !format.hiddenSections.includes(section)
  return (
    <div
      style={{
        width: `${rollWidthMm(format)}mm`,
        padding: `2mm ${format.marginMm}mm`,
        fontSize: `${format.fontSizePt}pt`,
        lineHeight: 1.3,
        color: '#000',
        background: '#fff',
        overflowWrap: 'anywhere',
      }}
    >
      <div style={{ textAlign: 'center' }}>
        {format.showLogo && format.logoUrl && (
          <img
            src={format.logoUrl}
            alt=""
            style={{ height: `${format.logoHeightMm}mm`, maxWidth: '100%', objectFit: 'contain', margin: '0 auto', display: 'block' }}
          />
        )}
        {format.showName && format.name && <div style={{ fontSize: '1.3em', fontWeight: 700 }}>{format.name}</div>}
        {format.tagline && <div>{format.tagline}</div>}
        {format.showAddress && format.address && <div style={{ whiteSpace: 'pre-line' }}>{format.address}</div>}
        {format.showContact && contact && <div>{contact}</div>}
        {format.showTaxId && format.taxId && <div>{format.taxId}</div>}
        {format.title && <div style={{ fontWeight: 700, marginTop: '1mm' }}>{format.title}</div>}
      </div>
      <div style={rule} />
      {data.details.map(([label, value]) => (
        <div key={label} style={row}>
          <span>{label}</span>
          <span style={{ textAlign: 'right' }}>{value}</span>
        </div>
      ))}
      <div style={rule} />
      {data.lines.map((line, index) => (
        <div key={index} style={{ ...row, marginBottom: '1mm' }}>
          <span>
            {line.name}
            {line.note && <span style={{ display: 'block', fontSize: '0.88em' }}>{line.note}</span>}
          </span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{line.amount}</span>
        </div>
      ))}
      <div style={rule} />
      {data.totals.map(({ label, value, strong }) => (
        <div key={label} style={{ ...row, ...(strong && { fontWeight: 700, fontSize: '1.2em' }) }}>
          <span>{label}</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</span>
        </div>
      ))}
      {shows('upi') && format.upiId && !!data.payable && (
        <div style={{ textAlign: 'center', marginTop: '2mm' }}>
          <QRCodeSVG value={upiLink(format.upiId, format.name, data.payable, data.billNo)} size={110} style={{ display: 'inline-block' }} />
          <div>Scan to pay by UPI</div>
        </div>
      )}
      {(format.footerText || format.showPrintedOn) && <div style={rule} />}
      <div style={{ textAlign: 'center' }}>
        {format.footerText && <div style={{ whiteSpace: 'pre-line' }}>{format.footerText}</div>}
        {format.showPrintedOn && <div>Printed {new Date().toLocaleString('en-IN')}</div>}
      </div>
    </div>
  )
}
