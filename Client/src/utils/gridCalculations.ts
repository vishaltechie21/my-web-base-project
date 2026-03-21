/**
 * Calculate optimal grid dimensions for a given number of plots
 * Uses square root approximation for balanced rows/columns
 */
export const calculateGridDimensions = (numPlots: number): { rows: number; cols: number } => {
  if (numPlots <= 0) return { rows: 0, cols: 0 }
  const rows = Math.ceil(Math.sqrt(numPlots))
  const cols = Math.ceil(numPlots / rows)
  return { rows, cols }
}


