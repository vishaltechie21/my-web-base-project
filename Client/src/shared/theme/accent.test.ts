import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT,
  buildPalette,
  contrastRatio,
  ensureReadable,
  readStoredAccent,
  storeAccent,
} from './accent'

const CUSTOM_COLORS = ['#FFFF00', '#FFFFFF', '#00FF00']
const ALL_COLORS = [...ACCENT_PRESETS.map((preset) => preset.hex), ...CUSTOM_COLORS]

describe('contrastRatio', () => {
  it('follows the WCAG formula', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5)
  })
})

describe('buildPalette', () => {
  it.each(ALL_COLORS)('keeps text readable for %s', (hex) => {
    const palette = buildPalette(hex)
    const primary = palette['--color-primary']

    expect(contrastRatio('#FFFFFF', primary)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(primary, palette['--color-primary-50'])).toBeGreaterThanOrEqual(4.5)
    expect(palette['--color-primary-500']).toBe(primary)
  })

  // Screens put primary-700 text on tinted backgrounds, which are darker than primary-50.
  it.each(ALL_COLORS)('keeps primary-700 readable on every tint of %s', (hex) => {
    const palette = buildPalette(hex)

    for (const tint of ['100', '200', 'light']) {
      expect(contrastRatio(palette['--color-primary-700'], palette[`--color-primary-${tint}`])).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(ACCENT_PRESETS.map((preset) => preset.hex))('does not change the preset %s', (hex) => {
    expect(ensureReadable(hex)).toBe(hex)
  })
})

describe('stored accent', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stubStorage(saved: string | null) {
    vi.stubGlobal('localStorage', { getItem: () => saved, setItem: vi.fn() })
  }

  it('returns a saved color', () => {
    stubStorage('#2563EB')
    expect(readStoredAccent()).toBe('#2563EB')
  })

  it.each([null, '', 'aurora', '#12', 'url(evil)'])('falls back to teal for %s', (saved) => {
    stubStorage(saved)
    expect(readStoredAccent()).toBe(DEFAULT_ACCENT)
  })

  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(readStoredAccent()).toBe(DEFAULT_ACCENT)
    expect(() => storeAccent('#2563EB')).not.toThrow()
  })
})
