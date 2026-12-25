import { API_BASE_URL } from './api'
import {
  forgetReads,
  isBackgroundWrite,
  isCacheable,
  readThroughCache,
  watchScreens,
} from './readCache'

/** Database reads made straight from the browser. */
const isDatabaseUrl = (url: string) => url.includes('/rest/v1/')

/**
 * Lets identical reads that overlap share one network request, and answers a
 * screen that is opened again from memory (see `readCache`).
 */
export function installDedupeFetch(): void {
  const originalFetch = window.fetch.bind(window)
  const inFlight = new Map<string, Promise<Response>>()
  watchScreens()

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (
      init?.method ?? (input instanceof Request ? input.method : 'GET')
    ).toUpperCase()
    const url = input instanceof Request ? input.url : String(input)
    const isOurs = url.startsWith(API_BASE_URL) || isDatabaseUrl(url)

    if (method !== 'GET' && method !== 'HEAD') {
      if (!isOurs || isBackgroundWrite(url)) return originalFetch(input, init)
      // A read that started before a save may hold the old data, so a refresh
      // after the save must not join it.
      const forget = () => {
        inFlight.clear()
        forgetReads()
      }
      forget()
      try {
        return await originalFetch(input, init)
      } finally {
        forget()
      }
    }

    if (!isOurs || input instanceof Request || init?.cache) return originalFetch(input, init)

    const headers = [...new Headers(init?.headers)].map(([name, value]) => `${name}:${value}`)
    const key = [method, url, ...headers].join('\n')

    const share = async (): Promise<Response> => {
      let request = inFlight.get(key)
      if (!request) {
        request = originalFetch(input, init?.signal ? { ...init, signal: undefined } : init)
        inFlight.set(key, request)
        const started = request
        const done = () => {
          if (inFlight.get(key) === started) inFlight.delete(key)
        }
        started.then(done, done)
      }
      // Each caller reads its own copy of the body.
      return (await request).clone()
    }

    // An abortable request is not shared: aborting it would abort the others.
    const load = init?.signal ? () => originalFetch(input, init) : share
    if (!isCacheable(url)) return load()
    return readThroughCache(key, method, load, share)
  }
}
