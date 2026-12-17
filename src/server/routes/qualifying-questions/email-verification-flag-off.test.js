import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { getSessionCookie } from '#/test-helpers/session-helpers.js'
import { completeJourney } from '#/test-helpers/journey-helpers.js'

// Every flag on except emailVerification.
vi.mock(import('#/server/common/helpers/feature-flags/feature-flags-client.js'), async () => {
  const { FEATURE_FLAGS } = await import('#/server/common/constants/feature-flags.js')
  const flags = Object.fromEntries(
    Object.values(FEATURE_FLAGS).map((name) => [name, name !== FEATURE_FLAGS.EMAIL_VERIFICATION])
  )
  return { fetchFeatureFlags: vi.fn().mockResolvedValue(flags) }
})

describe('#emailVerification with the emailVerification flag off', () => {
  const backendUrl = 'http://ocr-backend.test'
  let server
  let originalBackendUrl
  let originalSecret

  beforeAll(async () => {
    originalBackendUrl = config.get('ocrBackend.url')
    originalSecret = config.get('journeyToken.secret')
    config.set('ocrBackend.url', backendUrl)
    config.set('journeyToken.secret', '')
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    config.set('ocrBackend.url', originalBackendUrl)
    config.set('journeyToken.secret', originalSecret)
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Should not send the applicant to /check-your-email, which is not available', async () => {
    const cookie = await getSessionCookie(server, '/business-contact')
    await server.inject({
      method: 'POST',
      url: '/business-contact',
      headers: { cookie },
      payload: {
        contactName: 'Jo Bloggs',
        contactTelephone: '01234 567890',
        contactEmail: 'jo@example.com'
      }
    })

    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/business-name/en',
      headers: { cookie }
    })
    const checkYourEmail = await server.inject({
      method: 'GET',
      url: '/check-your-email/en',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(checkYourEmail.statusCode).toBe(statusCodes.notFound)
  })

  test('Should register without a journey token secret', async () => {
    const cookie = await completeJourney(server)
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      status: statusCodes.created,
      json: async () => ({ reference: 'PPP-123-45A' })
    })

    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/check-answers',
      headers: { cookie },
      payload: {}
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/confirmation')
    const [url, { headers: sent }] = fetchSpy.mock.calls.find(([target]) => target === `${backendUrl}/register`)
    expect(url).toBe(`${backendUrl}/register`)
    expect(sent).not.toHaveProperty('x-journey-token')
  })
})
