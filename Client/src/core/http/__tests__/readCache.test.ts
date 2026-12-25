import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Just enough browser for the cache: an address bar, history and events. */
function fakeBrowser() {
  const target = new EventTarget()
  const location = { pathname: '/a', search: '' }
  const move = (_state: unknown, _title: string, url?: string | URL | null) => {
    location.pathname = String(url)
  }
  return Object.assign(target, { location, history: { pushState: move, replaceState: move } })
}

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  })

describe('readCache', () => {
  let browser: ReturnType<typeof fakeBrowser>
  let cache: typeof import('../readCache')
  let answer: unknown
  let load: ReturnType<typeof vi.fn<() => Promise<Response>>>

  const open = (path: string) => browser.history.pushState(null, '', path)
  const read = async () => (await cache.readThroughCache('k', 'GET', load, load)).json()
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

  beforeEach(async () => {
    vi.restoreAllMocks()
    vi.resetModules()
    browser = fakeBrowser()
    vi.stubGlobal('window', browser)
    cache = await import('../readCache')
    cache.watchScreens()
    answer = 1
    load = vi.fn(async () => json(answer))
    open('/list')
    await read()
    await settle()
  })

  it('answers a screen opened again without a request', async () => {
    open('/other')
    open('/list')
    expect(await read()).toBe(1)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('goes to the server once the user is using the screen', async () => {
    open('/other')
    open('/list')
    browser.dispatchEvent(new Event('pointerdown'))
    answer = 2
    expect(await read()).toBe(2)
  })

  it.each(['sessionUpdated', 'newNotification'])('forgets everything on %s', async (name) => {
    browser.dispatchEvent(new Event(name))
    open('/other')
    open('/list')
    answer = 2
    expect(await read()).toBe(2)
  })

  it('does not keep an answer that was on its way during a save', async () => {
    cache.forgetReads()
    let reply: (response: Response) => void = () => undefined
    load.mockImplementationOnce(() => new Promise((resolve) => (reply = resolve)))
    const slow = read()
    cache.forgetReads()
    reply(json('old'))
    await slow
    await settle()
    open('/other')
    open('/list')
    expect(await read()).toBe(1)
  })

  it('does not keep errors', async () => {
    cache.forgetReads()
    load.mockImplementationOnce(async () => json('error', 500))
    await read()
    await settle()
    open('/list2')
    expect(await read()).toBe(1)
  })

  it.each([
    [1, 0],
    [2, 1],
  ])('shows an older answer at once and reports only a change (%s)', async (next, events) => {
    const changed = vi.fn()
    browser.addEventListener(cache.SCREEN_DATA_CHANGED, changed)
    const later = Date.now() + 60_000
    vi.spyOn(Date, 'now').mockReturnValue(later)
    open('/other')
    open('/list')
    answer = next
    expect(await read()).toBe(1)
    await settle()
    expect(changed).toHaveBeenCalledTimes(events)
    expect(await read()).toBe(next)
  })
})
