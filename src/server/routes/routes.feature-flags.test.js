import { load } from 'cheerio'

import { config } from '#/config/config.js'
import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { withLanguage } from '#/server/common/helpers/language-path.js'
import { injectWithSession } from '#/test-helpers/session-helpers.js'
import { revisitStep } from '#/test-helpers/journey-helpers.js'

const ALL_FLAGS = Object.values(FEATURE_FLAGS)

// Pages are asked for in English.
const en = (url) => withLanguage(url, 'en')

async function startServerWithFlagsOff(...off) {
  const featureFlags = Object.fromEntries(ALL_FLAGS.map((name) => [name, !off.includes(name)]))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ featureFlags }))
  )
  config.set('ocrBackend.url', 'http://ocr-backend.test')
  const server = await createServer()
  await server.initialize()
  return server
}

describe('feature-gated pages', () => {
  const originalUrl = config.get('ocrBackend.url')
  let server

  afterEach(async () => {
    await server?.stop({ timeout: 0 })
    config.set('ocrBackend.url', originalUrl)
    vi.unstubAllGlobals()
  })

  describe('with every flag off', () => {
    beforeEach(async () => {
      server = await startServerWithFlagsOff(...ALL_FLAGS)
    })

    test.each([
      '/start',
      '/business-contact',
      '/business-name',
      '/check-answers',
      '/confirmation',
      '/not-eligible',
      '/verify-email',
      '/update',
      '/search',
      '/search/export',
      '/dashboard/metrics',
      '/feedback',
      '/feedback/thank-you'
    ])('GET %s returns 404', async (url) => {
      const { statusCode } = await server.inject(en(url))
      expect(statusCode).toBe(statusCodes.notFound)
    })

    test('the home page stays up, without its Start button', async () => {
      const { statusCode, result } = await server.inject(en('/'))
      expect(statusCode).toBe(statusCodes.ok)
      expect(load(result)('a[href="/start/en"]')).toHaveLength(0)
    })
  })

  test('export has its own flag within search', async () => {
    server = await startServerWithFlagsOff(FEATURE_FLAGS.REGISTER_EXPORT)
    expect((await server.inject(en('/search'))).statusCode).not.toBe(statusCodes.notFound)
    expect((await server.inject(en('/search/export'))).statusCode).toBe(statusCodes.notFound)
  })

  test('export needs the search flag too', async () => {
    server = await startServerWithFlagsOff(FEATURE_FLAGS.REGISTER_SEARCH)
    expect((await server.inject(en('/search'))).statusCode).toBe(statusCodes.notFound)
    expect((await server.inject(en('/search/export'))).statusCode).toBe(statusCodes.notFound)
  })

  describe('with email verification off', () => {
    beforeEach(async () => {
      server = await startServerWithFlagsOff(FEATURE_FLAGS.EMAIL_VERIFICATION)
    })

    test('the contact step skips check your email', async () => {
      const { statusCode, headers } = await injectWithSession(server, {
        method: 'POST',
        url: '/business-contact',
        payload: {
          contactName: 'John Smith',
          contactTelephone: '01234 567890',
          contactEmail: 'John.Smith@pesticides.co.uk'
        }
      })
      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-name')
    })

    test('the business name page links back to the contact step', async () => {
      const page = await revisitStep(server, { url: '/business-name' })
      expect(page('.govuk-back-link').attr('href')).toBe('/business-contact/en')
    })
  })

  test('the start page offers no update while updating is off', async () => {
    server = await startServerWithFlagsOff(FEATURE_FLAGS.REGISTRATION_UPDATE)
    const page = await revisitStep(server, { url: '/start' })
    const choices = page('input[name="registrationChoice"]')
      .map((_, input) => page(input).attr('value'))
      .get()
    expect(choices).toEqual(['new'])
    expect(page('label[for="registrationChoice"]').text().trim()).toBe('Register for the first time')
  })

  test('a forged update choice is rejected, and the page still offers no update, while updating is off', async () => {
    server = await startServerWithFlagsOff(FEATURE_FLAGS.REGISTRATION_UPDATE)
    const { statusCode, result } = await injectWithSession(server, {
      method: 'POST',
      url: '/start',
      payload: { registrationChoice: 'update' }
    })
    const page = load(result)
    expect(statusCode).toBe(statusCodes.ok)
    expect(page('.govuk-error-summary').text()).toContain('Select what you would like to do')
    expect(page('input[value="update"]')).toHaveLength(0)
    expect(page('label[for="registrationChoice"]').text().trim()).toBe('Register for the first time')
  })

  test('the start page validation failure offers no update while updating is off', async () => {
    server = await startServerWithFlagsOff(FEATURE_FLAGS.REGISTRATION_UPDATE)
    const { result } = await injectWithSession(server, {
      method: 'POST',
      url: '/start',
      payload: {}
    })
    const page = load(result)
    expect(page('input[value="update"]')).toHaveLength(0)
    expect(page('label[for="registrationChoice"]').text().trim()).toBe('Register for the first time')
  })
})
