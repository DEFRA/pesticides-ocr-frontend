import { vi } from 'vitest'
import { load } from 'cheerio'

import { createServer } from '#/server/server.js'
import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { STAFF_ACTION } from '#/server/common/constants/staff-actions.js'

const BACKEND_URL = 'http://ocr-backend.test'

const json = (status, body) => ({
  ok: status === statusCodes.ok,
  status,
  json: async () => body
})

describe('#staffActions plugin (EQ-881)', () => {
  let server
  let fetch
  const originalUrl = config.get('ocrBackend.url')

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  beforeEach(() => {
    fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    config.set('ocrBackend.url', BACKEND_URL)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    config.set('ocrBackend.url', originalUrl)
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function signIn() {
    const start = await server.inject({ method: 'GET', url: '/auth/entra/start' })
    const startCookie = start.headers['set-cookie'][0].split(';')[0]
    const callback = await server.inject({
      method: 'GET',
      url: start.headers.location,
      headers: { cookie: startCookie }
    })
    return callback.headers['set-cookie'][0].split(';')[0]
  }

  const dashboard = async (cookie) => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/dashboard/en',
      headers: { cookie }
    })
    return { statusCode, $: load(result) }
  }

  const whoamiCalls = () =>
    fetch.mock.calls.filter(([url]) => url.toString().endsWith('/whoami'))

  test('asks the backend for the actions at sign-in, sending the access token', async () => {
    fetch.mockResolvedValue(json(statusCodes.ok, { actions: [STAFF_ACTION.SEARCH] }))

    await signIn()

    expect(whoamiCalls()).toHaveLength(1)
    const [url, options] = whoamiCalls()[0]
    expect(url.toString()).toBe(`${BACKEND_URL}/whoami`)
    expect(options.headers.authorization ?? options.headers.Authorization).toMatch(
      /^Bearer \S+$/
    )
  })

  test('stores the actions for the session, so pages follow them', async () => {
    fetch.mockResolvedValue(json(statusCodes.ok, { actions: [STAFF_ACTION.SEARCH] }))

    const cookie = await signIn()
    const { $ } = await dashboard(cookie)

    expect($('a[href="/search/en"]')).toHaveLength(1)
    expect($('a[href="/dashboard/metrics/en"]')).toHaveLength(0)
  })

  test('fetches the actions again at every sign-in', async () => {
    fetch.mockResolvedValueOnce(json(statusCodes.ok, { actions: [] }))
    fetch.mockResolvedValueOnce(
      json(statusCodes.ok, { actions: [STAFF_ACTION.METRICS] })
    )

    const first = await signIn()
    const second = await signIn()

    expect(whoamiCalls()).toHaveLength(2)
    expect((await dashboard(first)).$('a[href="/dashboard/metrics/en"]')).toHaveLength(0)
    expect((await dashboard(second)).$('a[href="/dashboard/metrics/en"]')).toHaveLength(1)
  })

  test('does not call the backend again on later pages', async () => {
    fetch.mockResolvedValue(json(statusCodes.ok, { actions: [STAFF_ACTION.SEARCH] }))
    const cookie = await signIn()
    fetch.mockClear()

    await dashboard(cookie)
    await dashboard(cookie)

    expect(whoamiCalls()).toHaveLength(0)
  })

  test('fetches the actions again on the next page when whoami failed at sign-in', async () => {
    fetch.mockResolvedValueOnce(json(statusCodes.internalServerError, {}))
    const cookie = await signIn()
    fetch.mockResolvedValue(json(statusCodes.ok, { actions: [STAFF_ACTION.SEARCH] }))

    const { $ } = await dashboard(cookie)
    await dashboard(cookie)

    expect($('a[href="/search/en"]')).toHaveLength(1)
    expect(whoamiCalls()).toHaveLength(2)
  })

  test.each([
    ['an error status', () => fetch.mockResolvedValue(json(statusCodes.internalServerError, {}))],
    ['a 403', () => fetch.mockResolvedValue(json(statusCodes.forbidden, {}))],
    ['a network failure', () => fetch.mockRejectedValue(new Error('connect ECONNREFUSED'))],
    ['a body without actions', () => fetch.mockResolvedValue(json(statusCodes.ok, { roles: ['case_officer'] }))],
    ['an unparseable body', () =>
      fetch.mockResolvedValue({
        ok: true,
        status: statusCodes.ok,
        json: async () => {
          throw new SyntaxError('Unexpected token')
        }
      })]
  ])(
    'completes the sign-in with no actions when whoami returns %s',
    async (_name, arrange) => {
      arrange()

      const cookie = await signIn()
      const { statusCode, $ } = await dashboard(cookie)

      expect(statusCode).toBe(statusCodes.ok)
      expect($('a[href="/search/en"]')).toHaveLength(0)
      expect($('a[href="/dashboard/metrics/en"]')).toHaveLength(0)
      expect($('body').text()).toContain('No case-officer features')
    }
  )
})
