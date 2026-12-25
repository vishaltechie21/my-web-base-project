const lastRunAt = new Map<string, number>()

/**
 * For housekeeping a page asks the server to do each time it opens. Skips the
 * call if it already succeeded within `ms`; a failed call may run again.
 */
export async function runAtMostEvery(
  ms: number,
  key: string,
  run: () => Promise<void>,
): Promise<void> {
  const last = lastRunAt.get(key)
  if (last !== undefined && Date.now() - last < ms) return
  lastRunAt.set(key, Date.now())
  try {
    await run()
  } catch (error) {
    lastRunAt.delete(key)
    throw error
  }
}

export const TEN_MINUTES_MS = 10 * 60_000
