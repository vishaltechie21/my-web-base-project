import { API_BASE_URL } from './api'

/**
 * Lets identical API reads that overlap share one network request.
 *
 * Several components on a page often ask for the same thing at the same moment
 * (organization, profile, dropdown lists). Nothing is cached: once the response
 * arrives, the next call goes to the server again.
 */
export function installDedupeFetch(): void {
  const originalFetch = window.fetch.bind(window)
  const inFlight = new Map<string, Promise<Response>>()

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (
      init?.method ?? (input instanceof Request ? input.method : 'GET')
    ).toUpperCase()

    if (method !== 'GET' && method !== 'HEAD') {
      // A read that started before a save may hold the old data, so a refresh
      // after the save must not join it.
      inFlight.clear()
      try {
        return await originalFetch(input, init)
      } finally {
        inFlight.clear()
      }
    }

    // An abortable request is left alone: aborting it would abort the others.
    const shareable =
      method === 'GET' && !(input instanceof Request) && !init?.signal && !init?.cache
    const url = shareable ? String(input) : ''
    if (!shareable || !url.startsWith(API_BASE_URL)) return originalFetch(input, init)

    const headers = [...new Headers(init?.headers)].map(([name, value]) => `${name}:${value}`)
    const key = [url, ...headers].join('\n')

    let request = inFlight.get(key)
    if (!request) {
      request = originalFetch(input, init)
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
}
