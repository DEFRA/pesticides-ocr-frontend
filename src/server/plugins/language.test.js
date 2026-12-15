import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { signInCaseOfficer } from '#/test-helpers/session-helpers.js'

describe('#language plugin', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('a page without a language redirects to English, keeping the query', async () => {
    const { statusCode, headers } = await server.inject({ method: 'GET', url: '/cookies?saved=true' })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/cookies/en?saved=true')
  })

  test.each(['/business-name/fr', '/business-name/EN', '/cookies/fr'])(
    'an unknown language in %s is a 404, not a redirect',
    async (url) => {
      const { statusCode, headers } = await server.inject({ method: 'GET', url })

      expect(statusCode).toBe(statusCodes.notFound)
      expect(headers.location).toBeUndefined()
    }
  )

  test('the en/cy tag is hidden when SHOW_LANGUAGE_LABEL is off', async () => {
    config.set('showLanguageLabel', false)

    try {
      const { result } = await server.inject({ method: 'GET', url: '/cookies/cy' })

      expect(result).not.toContain('data-testid="language-label"')
      expect(result).toContain('govuk-language-navigation')
    } finally {
      config.set('showLanguageLabel', true)
    }
  })

  test('a bookmarked Welsh page opens in Welsh', async () => {
    const { statusCode, result } = await server.inject({ method: 'GET', url: '/cookies/cy' })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('<html lang="cy"')
    expect(result).toMatch(/data-testid="language-label"[^>]*>\s*cy\s*</)
  })

  test('the language navigation links to the same page in each language', async () => {
    const { result } = await server.inject({ method: 'GET', url: '/cookies/cy?saved=true' })

    expect(result).toContain('href="/cookies/en?saved=true"')
    expect(result).toMatch(/aria-current="true"\s+lang="cy">Cymraeg</)
    // Below the phase banner on the right, as in aqie-front-end; not in the service bar.
    expect(result).toMatch(/<div class="app-top-nav__language">\s*<nav class="govuk-language-navigation"/)
    expect(result).not.toMatch(/govuk-service-navigation[\s\S]*govuk-language-navigation[\s\S]*govuk-phase-banner/)
  })

  test('the language navigation is below the phase banner, right of the back link, as in aqie-front-end', async () => {
    const { result } = await server.inject({ method: 'GET', url: '/business-name/cy' })

    expect(result).toMatch(/govuk-phase-banner[\s\S]*<div class="app-top-nav">[\s\S]*id="main-content"/)
    expect(result).toMatch(
      /<div class="app-top-nav">\s*<a href="\/check-your-email\/cy" class="govuk-back-link">[\s\S]*?<\/a>\s*<div class="app-top-nav__language">\s*<nav class="govuk-language-navigation"/
    )
  })

  test('an English page has lang="en"', async () => {
    const { result } = await server.inject({ method: 'GET', url: '/cookies/en' })

    expect(result).toContain('<html lang="en"')
    expect(result).toMatch(/data-testid="language-label"[^>]*>\s*en\s*</)
  })

  test("a form post's redirect stays in the page's language", async () => {
    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/cookies/cy',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'cookies[analytics]=no'
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/cookies/cy?saved=true')
  })

  test('a form post without a language is not redirected, so nothing typed is lost', async () => {
    const { headers } = await server.inject({
      method: 'POST',
      url: '/cookies',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'cookies[analytics]=no'
    })

    expect(headers.location).toBe('/cookies?saved=true')
  })

  test('a request target that is not a URL is a bad request, not a server error', async () => {
    const { statusCode } = await server.inject({ method: 'OPTIONS', url: '*' })

    expect(statusCode).toBe(statusCodes.badRequest)
  })

  // The sign-in plugin's pages extend the layout with their own `t`.
  test('the sign-in page renders in English, without the language navigation', async () => {
    const { statusCode, result } = await server.inject({ method: 'GET', url: '/auth/entra/sign-in' })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('<html lang="en"')
    expect(result).not.toContain('govuk-language-navigation')
    expect(result).not.toContain('data-testid="language-label"')
  })

  test('the account page renders for a signed-in case officer', async () => {
    const cookie = await signInCaseOfficer(server)

    const { statusCode } = await server.inject({ method: 'GET', url: '/auth/account', headers: { cookie } })

    expect(statusCode).toBe(statusCodes.ok)
  })

  test('a sentence with a link in it keeps the link', async () => {
    const { result } = await server.inject({ method: 'GET', url: '/cookies/cy' })

    expect(result).toMatch(/available under the\s*<a class="govuk-footer__link"[^>]*>Open Government Licence v3.0<\/a>, except where/)
  })

  test("a Welsh page's form error is shown on the Welsh page, with its hidden \"Error:\"", async () => {
    const { result } = await server.inject({
      method: 'POST',
      url: '/business-name/cy',
      payload: { businessName: '' }
    })

    expect(result).toContain('<span class="govuk-visually-hidden">Error:</span> Enter a business name')
  })

  test('the health check keeps its URL', async () => {
    const { statusCode } = await server.inject({ method: 'GET', url: '/health' })

    expect(statusCode).toBe(statusCodes.ok)
  })
})
