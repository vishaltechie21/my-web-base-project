/**
 * Reads a CSS custom property value from :root at runtime.
 * Used by Recharts components that need actual colour strings, not classes.
 */
export function getCssVar(varName: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim()
}

/** Chart palette — reads from the HRMS CSS custom properties */
export function getChartColors(): string[] {
  return [
    getCssVar('--color-chart-1'),
    getCssVar('--color-chart-2'),
    getCssVar('--color-chart-3'),
    getCssVar('--color-chart-4'),
    getCssVar('--color-chart-5'),
    getCssVar('--color-chart-6'),
    getCssVar('--color-chart-7'),
  ]
}

export function getLeaveChartColors(): Record<string, string> {
  return {
    casual:   getCssVar('--color-leave-casual'),
    sick:     getCssVar('--color-leave-sick'),
    earned:   getCssVar('--color-leave-earned'),
    maternity:getCssVar('--color-leave-maternity'),
    others:   getCssVar('--color-leave-others'),
  }
}

export function getAttendChartColors(): Record<string, string> {
  return {
    present: getCssVar('--color-attend-present'),
    absent:  getCssVar('--color-attend-absent'),
    onLeave: getCssVar('--color-attend-leave'),
    halfDay: getCssVar('--color-attend-half'),
  }
}
