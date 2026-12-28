import JsBarcode from 'jsbarcode'

export interface ParsedBarcode {
  code: string
  /** From the 2D codes on newer medicine packs, which also carry batch and expiry. */
  batch?: string
  /** `yyyy-MM-dd` */
  expiry?: string
}

const GROUP_SEPARATOR = '\u001d'
/** GS1 fields of a set length: product, production date, best before, expiry. */
const FIXED_FIELDS: Record<string, number> = { '01': 14, '11': 6, '13': 6, '15': 6, '17': 6 }

function gs1Date(yymmdd: string): string | undefined {
  const year = 2000 + Number(yymmdd.slice(0, 2))
  const month = Number(yymmdd.slice(2, 4))
  const day = Number(yymmdd.slice(4, 6))
  if (!(month >= 1 && month <= 12)) return undefined
  // Day 00 means the end of the month.
  const date = new Date(Date.UTC(year, day ? month - 1 : month, day))
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 10)
}

/** Reads what a scanner sent: a plain barcode, or a GS1 code with batch and expiry inside. */
export function parseBarcode(raw: string): ParsedBarcode {
  const code = raw.trim().replace(/^\](d2|C1|Q3|e0)/, '')
  const bare = code.startsWith('(01)') ? code.replace(/\((\d{2,3})\)/g, `${GROUP_SEPARATOR}$1`).slice(1) : code
  if (!/^01\d{14}./.test(bare)) return { code }

  const parsed: ParsedBarcode = { code: bare.slice(2, 16) }
  let rest = bare.slice(16)
  while (rest) {
    if (rest.startsWith(GROUP_SEPARATOR)) {
      rest = rest.slice(1)
      continue
    }
    const field = rest.slice(0, 2)
    const fixed = FIXED_FIELDS[field]
    const end = fixed ? 2 + fixed : (rest.indexOf(GROUP_SEPARATOR) + 1 || rest.length + 1) - 1
    const value = rest.slice(2, end)
    if (field === '17') parsed.expiry = gs1Date(value)
    if (field === '10') parsed.batch = value
    rest = rest.slice(end)
  }
  return parsed
}

/** The same product is printed as 12, 13 or 14 digits, padded with zeros. */
export function comparableBarcode(code: string): string {
  const trimmed = code.trim()
  return /^\d+$/.test(trimmed) ? trimmed.replace(/^0+(?=\d)/, '') : trimmed.toUpperCase()
}

/** The bars of a Code 128 barcode as an SVG path, one unit wide per bar. */
export function barcodePath(code: string): { path: string; width: number } {
  const drawing: { encodings?: Array<{ data: string }> } = {}
  JsBarcode(drawing, code, { format: 'CODE128' })
  const bits = (drawing.encodings ?? []).map((part) => part.data).join('')
  const path = [...bits].map((bit, x) => (bit === '1' ? `M${x} 0h1v1h-1z` : '')).join('')
  return { path, width: bits.length }
}
