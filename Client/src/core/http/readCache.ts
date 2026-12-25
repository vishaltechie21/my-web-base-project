/**
 * Remembers what a screen has already loaded, so going back to it is instant.
 *
 * - Opening a screen again shows the answers it got last time, with no request
 *   while they are under `FRESH_MS` old. Older answers are still shown at once
 *   and checked in the background; the screen is told only if they changed.
 * - Any save forgets everything, so your own change is never hidden.
 * - Only the reads a screen makes while opening use this. Once the user clicks
 *   or types, reads go to the server, so Refresh buttons and polling still work.
 *
 * Kept in memory only, and dropped when the session changes.
 */

const FRESH_MS = 30_000
const KEEP_MS = 30 * 60_000
/** How long after arriving a screen's requests still count as "opening". */
const OPENING_MS = 5_000
const MAX_ENTRIES = 300
const MAX_BODY_CHARS = 2_000_000

/** Sent when a background check finds newer data than the screen is showing. */
export const SCREEN_DATA_CHANGED = 'screenDataChanged'

/** Answers that must always come from the server. */
const NEVER_CACHED = /\/api\/(auth|public-config)\b|health|oauth|auth-url|\/status(\?|$)|download|export/i

/** Writes the app makes by itself, which change nothing a screen shows. */
const BACKGROUND_WRITES =
  /\/api\/auth\/|check-all-expiry|mark-overdue|activity|keep-alive|fcm|device-token|push-token|\/health/i

/** Someone else's change arrived over the socket, or the session changed. */
const FORGET_EVENTS = [
  'sessionUpdated',
  'hrmsOrgChanged',
  'inventoryUpdated',
  'callCompleted',
  'callStatusUpdate',
  'quotationExpired',
  'newNotification',
] as const

interface Entry {
  body: string
  status: number
  statusText: string
  headers: [string, string][]
  savedAt: number
}

const entries = new Map<string, Entry>()
let generation = 0
let openedAt = 0
let opening = false
let checksRunning = 0
let foundChange = false

function openScreen(): void {
  opening = true
  openedAt = Date.now()
  foundChange = false
}

function isOpening(): boolean {
  return opening && Date.now() - openedAt < OPENING_MS
}

/** Lets a screen that is about to be redrawn read the answers just checked. */
export function reopenScreen(): void {
  openScreen()
}

export function forgetReads(): void {
  generation += 1
  entries.clear()
}

export function isBackgroundWrite(url: string): boolean {
  return BACKGROUND_WRITES.test(url)
}

export function isCacheable(url: string): boolean {
  return !NEVER_CACHED.test(url)
}

function toResponse(entry: Entry, method: string): Response {
  return new Response(method === 'HEAD' ? null : entry.body, {
    status: entry.status,
    statusText: entry.statusText,
    headers: entry.headers,
  })
}

/** Stores a copy of the answer and reports whether it differs from the last one. */
async function remember(key: string, response: Response, startedIn: number): Promise<boolean> {
  const isJson = response.headers.get('content-type')?.includes('json')
  if (!response.ok || response.status === 204 || !isJson) return false

  const body = await response.clone().text()
  // A save or sign-out while this was on its way makes the answer outdated.
  if (startedIn !== generation || body.length > MAX_BODY_CHARS) return false

  const previous = entries.get(key)
  const total = response.headers.get('content-range')
  const changed =
    previous !== undefined &&
    (previous.body !== body ||
      (previous.headers.find(([name]) => name === 'content-range')?.[1] ?? null) !== total)

  entries.delete(key)
  entries.set(key, {
    body,
    status: response.status,
    statusText: response.statusText,
    headers: [...response.headers],
    savedAt: Date.now(),
  })
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string)
  return changed
}

async function checkInBackground(key: string, load: () => Promise<Response>): Promise<void> {
  const startedIn = generation
  const screen = openedAt
  checksRunning += 1
  try {
    const changed = await remember(key, await load(), startedIn)
    if (changed && screen === openedAt) foundChange = true
  } catch {
    // Offline or a failed check: keep showing what we have.
  } finally {
    checksRunning -= 1
    // One message for the whole screen, once every check is back.
    if (checksRunning === 0 && foundChange) {
      foundChange = false
      window.dispatchEvent(new CustomEvent(SCREEN_DATA_CHANGED))
    }
  }
}

/**
 * Answers a read from memory when the screen is just opening, otherwise with
 * `load`. `check` repeats the read for a background check, free of the
 * caller's abort signal.
 */
export async function readThroughCache(
  key: string,
  method: string,
  load: () => Promise<Response>,
  check: () => Promise<Response>,
): Promise<Response> {
  const entry = entries.get(key)
  if (entry && isOpening()) {
    const age = Date.now() - entry.savedAt
    if (age < KEEP_MS) {
      if (age > FRESH_MS) void checkInBackground(key, check)
      return toResponse(entry, method)
    }
    entries.delete(key)
  }

  const startedIn = generation
  const response = await load()
  void remember(key, response, startedIn).catch(() => undefined)
  return response
}

/** Notices when a new screen opens and when the user starts using it. */
export function watchScreens(): void {
  let screen = window.location.pathname + window.location.search
  const onMove = () => {
    const next = window.location.pathname + window.location.search
    if (next === screen) return
    screen = next
    openScreen()
  }

  for (const name of ['pushState', 'replaceState'] as const) {
    const original = window.history[name].bind(window.history)
    window.history[name] = (...args: Parameters<History['pushState']>) => {
      original(...args)
      onMove()
    }
  }
  window.addEventListener('popstate', onMove, { capture: true })

  const onUse = () => {
    opening = false
  }
  window.addEventListener('pointerdown', onUse, { capture: true, passive: true })
  window.addEventListener('keydown', onUse, { capture: true, passive: true })

  for (const name of FORGET_EVENTS) window.addEventListener(name, forgetReads)
  window.addEventListener('storage', (event) => {
    if (event.key === 'user_session') {
      try {
        if (
          sessionStorage.getItem('user_session') ||
          sessionStorage.getItem('auth_detached') === '1'
        ) {
          return
        }
      } catch {
        // ignore
      }
      forgetReads()
    }
  })
}
