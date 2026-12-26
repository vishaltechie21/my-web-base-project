export const ACCENT_STORAGE_KEY = 'crm-accent'

export const DEFAULT_ACCENT = '#0F766E'

export const ACCENT_PRESETS = [
  { id: 'teal', label: 'Teal', hex: DEFAULT_ACCENT },
  { id: 'blue', label: 'Blue', hex: '#2563EB' },
  { id: 'indigo', label: 'Indigo', hex: '#4F46E5' },
  { id: 'violet', label: 'Violet', hex: '#7C3AED' },
  { id: 'rose', label: 'Rose', hex: '#BE123C' },
  { id: 'orange', label: 'Orange', hex: '#C2410C' },
  { id: 'slate', label: 'Slate', hex: '#475569' },
] as const

const WHITE = '#FFFFFF'
const BLACK = '#000000'
const MIN_CONTRAST = 4.5
const DARKEN_STEP = 0.03
const TINT_50 = 0.94

/** How far each shade is mixed away from the readable accent. */
const LIGHT_SHADES = { '50': TINT_50, '100': 0.86, '200': 0.72, '300': 0.52, '400': 0.28 }
const DARK_SHADES = { '600': 0.12, '700': 0.25, '800': 0.4, '900': 0.55 }

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}

function toRgb(hex: string): number[] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
}

/** Mixes `amount` (0 to 1) of `target` into `hex`. */
function mix(hex: string, target: string, amount: number): string {
  const to = toRgb(target)
  const channels = toRgb(hex).map((from, index) => Math.round(from + (to[index] - from) * amount))
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

/** WCAG 2.1 relative luminance. */
function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(hexA: string, hexB: string): number {
  const [lighter, darker] = [luminance(hexA), luminance(hexB)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

function isReadable(hex: string): boolean {
  return (
    contrastRatio(hex, WHITE) >= MIN_CONTRAST &&
    contrastRatio(hex, mix(hex, WHITE, TINT_50)) >= MIN_CONTRAST
  )
}

/** Darkens a color until white text on it, and it on its own light tint, can be read. */
export function ensureReadable(hex: string): string {
  let color = hex.toUpperCase()
  while (!isReadable(color)) {
    color = mix(color, BLACK, DARKEN_STEP)
  }
  return color
}

export function buildPalette(hex: string): Record<string, string> {
  const base = ensureReadable(hex)
  const palette: Record<string, string> = {
    '--color-primary': base,
    '--color-primary-500': base,
    '--color-primary-dark': mix(base, BLACK, 0.18),
    '--color-primary-light': mix(base, WHITE, LIGHT_SHADES['100']),
  }

  for (const [shade, amount] of Object.entries(LIGHT_SHADES)) {
    palette[`--color-primary-${shade}`] = mix(base, WHITE, amount)
  }
  for (const [shade, amount] of Object.entries(DARK_SHADES)) {
    palette[`--color-primary-${shade}`] = mix(base, BLACK, amount)
  }
  return palette
}

export function applyAccent(hex: string): void {
  for (const [name, value] of Object.entries(buildPalette(hex))) {
    document.documentElement.style.setProperty(name, value)
  }
}

/** Storage can be blocked (private mode, embedded views), so both calls are guarded. */
export function readStoredAccent(): string {
  try {
    const saved = localStorage.getItem(ACCENT_STORAGE_KEY)
    return isHexColor(saved) ? saved : DEFAULT_ACCENT
  } catch {
    return DEFAULT_ACCENT
  }
}

export function storeAccent(hex: string): void {
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, hex)
  } catch {
    // The color still applies for this visit; it is just not remembered.
  }
}
