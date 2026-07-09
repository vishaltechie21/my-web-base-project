/**
 * theme.ts
 * Centralized design token reference for the Vishray CRM.
 * All values reference CSS custom properties defined in index.css.
 * Import `theme` wherever you need a color in JS (inline styles, chart configs).
 * For Tailwind class names, use the corresponding utility class (e.g. `text-primary`).
 */

export const theme = {
  colors: {
    // ── Primary (Teal) ──────────────────────────────────────────────
    primary: 'var(--color-primary)',
    primaryDark: 'var(--color-primary-dark)',
    primaryLight: 'var(--color-primary-light)',
    primary50: 'var(--color-primary-50)',
    primary100: 'var(--color-primary-100)',
    primary200: 'var(--color-primary-200)',
    primary300: 'var(--color-primary-300)',
    primary400: 'var(--color-primary-400)',
    primary500: 'var(--color-primary-500)',
    primary600: 'var(--color-primary-600)',
    primary700: 'var(--color-primary-700)',
    primary800: 'var(--color-primary-800)',
    primary900: 'var(--color-primary-900)',

    // ── Semantic ─────────────────────────────────────────────────────
    success: 'var(--color-success)',
    successLight: 'var(--color-success-light)',
    successDark: 'var(--color-success-dark)',

    warning: 'var(--color-warning)',
    warningLight: 'var(--color-warning-light)',
    warningDark: 'var(--color-warning-dark)',

    error: 'var(--color-error)',
    errorLight: 'var(--color-error-light)',
    errorDark: 'var(--color-error-dark)',

    info: 'var(--color-info)',
    infoLight: 'var(--color-info-light)',
    infoDark: 'var(--color-info-dark)',

    // ── Neutral / Gray ───────────────────────────────────────────────
    gray50: 'var(--color-gray-50)',
    gray100: 'var(--color-gray-100)',
    gray200: 'var(--color-gray-200)',
    gray300: 'var(--color-gray-300)',
    gray400: 'var(--color-gray-400)',
    gray500: 'var(--color-gray-500)',
    gray600: 'var(--color-gray-600)',
    gray700: 'var(--color-gray-700)',
    gray800: 'var(--color-gray-800)',
    gray900: 'var(--color-gray-900)',

    // ── Text / Surface ───────────────────────────────────────────────
    textPrimary: 'var(--color-text-primary)',
    textSecondary: 'var(--color-text-secondary)',
    background: 'var(--color-background)',
    backgroundSecondary: 'var(--color-background-secondary)',

    // ── Chart / Visualisation ────────────────────────────────────────
    chart1: 'var(--color-chart-1)',
    chart2: 'var(--color-chart-2)',
    chart3: 'var(--color-chart-3)',
    chart4: 'var(--color-chart-4)',
    chart5: 'var(--color-chart-5)',
    chart6: 'var(--color-chart-6)',
    chart7: 'var(--color-chart-7)',
    chartPurple: 'var(--color-chart-purple)',

    // ── HRMS Attendance ──────────────────────────────────────────────
    attendPresent: 'var(--color-attend-present)',
    attendAbsent: 'var(--color-attend-absent)',
    attendLeave: 'var(--color-attend-leave)',
    attendHalf: 'var(--color-attend-half)',

    // ── HRMS Leave types ─────────────────────────────────────────────
    leaveCasual: 'var(--color-leave-casual)',
    leaveSick: 'var(--color-leave-sick)',
    leaveEarned: 'var(--color-leave-earned)',
    leaveMaternity: 'var(--color-leave-maternity)',
    leaveOthers: 'var(--color-leave-others)',
  },

  /** Semantic variant → CSS-var color map (mirrors StatCard `variant` prop). */
  variant: {
    primary: {
      color: 'var(--color-primary)',
      bg: 'var(--color-primary-50)',
      border: 'var(--color-primary-200)',
    },
    success: {
      color: 'var(--color-success)',
      bg: 'var(--color-success-light)',
      border: 'var(--color-success)',
    },
    warning: {
      color: 'var(--color-warning)',
      bg: 'var(--color-warning-light)',
      border: 'var(--color-warning)',
    },
    error: {
      color: 'var(--color-error)',
      bg: 'var(--color-error-light)',
      border: 'var(--color-error)',
    },
    info: {
      color: 'var(--color-info)',
      bg: 'var(--color-info-light)',
      border: 'var(--color-info)',
    },
  },

  /** Common border-radius tokens (mirror index.css) */
  radius: {
    sm: '0.5rem',
    md: '0.75rem',
    lg: '1rem',
    xl: '1.25rem',
    full: '9999px',
  },

  /** Shadow tokens */
  shadow: {
    sm: '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
    md: '0 4px 12px rgba(0,0,0,0.08)',
    lg: '0 8px 30px rgba(0,0,0,0.1)',
  },
} as const

export type ThemeVariant = keyof typeof theme.variant
export type ThemeColor = keyof typeof theme.colors
