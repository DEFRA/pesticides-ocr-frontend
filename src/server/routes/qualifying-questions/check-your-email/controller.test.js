import { vi } from 'vitest'
import { load } from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { getSessionCookie } from '#/test-helpers/session-helpers.js'
import { withLanguage } from '#/server/common/helpers/language-path.js'
import { completeJourney } from '#/test-helpers/journey-helpers.js'
import {
  getCurrentEmailVerification,
  requestEmailVerification
} from '#/server/common/helpers/email-verification-client.js'
import { backendError } from '#/server/common/helpers/ocr-backend-client.js'
import {
  applicantError,
  currentVerification,
  linkSent,
  mockEmailVerification
} from '#/test-helpers/email-verification-helpers.js'

vi.mock(import('#/server/common/helpers/email-verification-client.js'))

describe('#checkYourEmailController', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    mockEmailVerification({ status: 'pending' })
  })

  const contact = {
    contactName: 'Jo Bloggs',
    contactTelephone: '01234 567890',
    contactEmail: 'jo@example.com'
  }

  // Pages are asked for in English, as /<page>/en.
  const visit = (cookie, url = '/check-your-email') =>
    server.inject({ method: 'GET', url: withLanguage(url, 'en'), headers: { cookie } })

  const post = (cookie, url, payload) =>
    server.inject({ method: 'POST', url, headers: { cookie }, payload })

  const enterEmail = async (url = '/business-contact') => {
    const cookie = await getSessionCookie(server, '/business-contact')
    await post(cookie, url, contact)
    return cookie
  }

  const confirmed = async () => {
    const cookie = await enterEmail()
    vi.mocked(getCurrentEmailVerification).mockResolvedValueOnce(currentVerification('verified'))
    await post(cookie, '/check-your-email')
    return cookie
  }

  const errorSummaryOf = (html) => load(html)('.govuk-error-summary__list').text().trim()

  describe('GET /check-your-email', () => {
    test('Should show where the link was sent and when it expires', async () => {
      const cookie = await enterEmail()

      const { result, statusCode, headers } = await visit(cookie)
      const page = load(result)

      expect(statusCode).toBe(statusCodes.ok)
      expect(headers['cache-control']).toBe('no-store')
      expect(result).toEqual(expect.stringContaining('Check your email |'))
      expect(page('h1').text()).toBe('Check your email')
      expect(page('main strong').text()).toBe('jo@example.com')
      expect(result).toEqual(expect.stringContaining('The link expires in 15 minutes.'))
      expect(page('main').text()).toEqual(expect.stringContaining('containing a verification link.'))
      expect(page('.govuk-back-link').attr('href')).toBe('/business-contact/en')
    })

    test('Should offer another email inside "Not received an email?"', async () => {
      const cookie = await enterEmail()

      const page = load((await visit(cookie)).result)
      const details = page('details.govuk-details')

      expect(details.find('.govuk-details__summary-text').text().trim()).toBe('Not received an email?')
      expect(details.attr('open')).toBeUndefined()
      expect(details.text()).toEqual(expect.stringContaining('check your spam or junk folder'))
      expect(details.find('form').attr('action')).toBe('/check-your-email/resend/en')
      expect(details.find('form').attr('method')).toBe('post')
      expect(details.find('button').text().trim()).toBe('request a new verification link')
      expect(details.text()).toEqual(expect.stringContaining('check that the email address shown is correct'))
    })

    test('Should show a Continue button for an address confirmed in another browser or on another device', async () => {
      const cookie = await enterEmail()

      const page = load((await visit(cookie)).result)
      const continueForm = page('main form').filter((_index, form) => form.attribs.action === '/check-your-email/en')

      expect(page('main form')).toHaveLength(2)
      expect(continueForm.attr('method')).toBe('post')
      expect(continueForm.find('button').text().trim()).toBe('Continue')
    })

    test('Should not show a change-email link', async () => {
      const cookie = await enterEmail()

      const page = load((await visit(cookie)).result)

      expect(page('main').text()).not.toEqual(expect.stringContaining('different device'))
      expect(page('main a:contains("Change email address")')).toHaveLength(0)
    })

    test('Should keep the Welsh language on both forms', async () => {
      const cookie = await enterEmail()

      const page = load((await visit(cookie, '/check-your-email/cy')).result)
      const actions = page('main form')
        .map((_index, form) => form.attribs.action)
        .get()

      expect(actions).toEqual(['/check-your-email/resend/cy', '/check-your-email/cy'])
    })

    test('Should keep change mode in the form', async () => {
      const cookie = await enterEmail('/business-contact?change=true')

      const page = load((await visit(cookie, '/check-your-email?change=true')).result)

      expect(page('.govuk-back-link').attr('href')).toBe('/check-answers/en')
      expect(page('main form').map((_index, form) => form.attribs.action).get()).toEqual([
        '/check-your-email/resend/en?change=true',
        '/check-your-email/en?change=true'
      ])
    })

    test('Should say when the link has expired and open the resend section', async () => {
      vi.mocked(requestEmailVerification).mockResolvedValueOnce(linkSent({ expiresInMinutes: -1 }))
      const cookie = await enterEmail()

      const { result } = await visit(cookie)
      const page = load(result)

      expect(page('details.govuk-details').attr('open')).toBeDefined()
      expect(page('main button:contains("Continue")')).toHaveLength(0)
    })

    test('Should ask for the email address when no link has been sent', async () => {
      const cookie = await getSessionCookie(server, '/business-contact')

      const { statusCode, headers } = await visit(cookie)

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-contact/en')
    })
  })

  describe('POST /check-your-email', () => {
    test('Should continue the journey once the address is confirmed on another device', async () => {
      const cookie = await enterEmail()
      vi.mocked(getCurrentEmailVerification).mockResolvedValueOnce(currentVerification('verified'))

      const { statusCode, headers } = await post(cookie, '/check-your-email')

      expect(getCurrentEmailVerification).toHaveBeenCalledTimes(1)
      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-name')
    })

    test('Should return to check answers after the address is changed from there', async () => {
      mockEmailVerification({ status: 'verified' })
      const cookie = await completeJourney(server)

      const changed = await post(cookie, '/business-contact?change=true', { ...contact, contactEmail: 'jane@example.com' })
      const { headers } = await post(cookie, '/check-your-email?change=true')

      expect(changed.headers.location).toBe('/check-your-email?change=true')
      expect(headers.location).toBe('/check-answers')
    })

    test('Should not ask the backend again once the address is confirmed', async () => {
      const cookie = await confirmed()

      const { headers } = await post(cookie, '/check-your-email')

      expect(getCurrentEmailVerification).toHaveBeenCalledTimes(1)
      expect(headers.location).toBe('/business-name')
    })

    test.each([
      ['pending', 'Confirm your email address using the link in the email we sent you', false],
      ['expired', 'The link has expired. Request another email to get a new link.', true],
      ['none', 'Request another email to get a link to confirm your email address', true]
    ])('Should stay on the page with an error when the link is %s', async (status, message, opensResend) => {
      const cookie = await enterEmail()
      vi.mocked(getCurrentEmailVerification).mockResolvedValueOnce(currentVerification(status))

      const { result, statusCode } = await post(cookie, '/check-your-email')
      const page = load(result)

      expect(statusCode).toBe(statusCodes.ok)
      expect(errorSummaryOf(result)).toBe(message)
      expect(page('details.govuk-details').attr('open') !== undefined).toBe(opensResend)
      expect(page('main button:contains("Continue")')).toHaveLength(opensResend ? 0 : 1)
      expect((await visit(cookie, '/business-name')).headers.location).toBe('/check-your-email/en')
    })

    test('Should show the error page for an unknown status', async () => {
      const cookie = await enterEmail()
      vi.mocked(getCurrentEmailVerification).mockResolvedValueOnce({ status: 'unexpected' })

      const { statusCode } = await post(cookie, '/check-your-email')

      expect(statusCode).toBe(statusCodes.badGateway)
    })

    test('Should show the error page when the backend rejects the journey token', async () => {
      const cookie = await enterEmail()
      vi.mocked(getCurrentEmailVerification).mockRejectedValueOnce(
        backendError(statusCodes.badGateway, 'OCR backend email verification status returned 401 JOURNEY_TOKEN_INVALID')
      )

      const { result, statusCode } = await post(cookie, '/check-your-email')

      expect(statusCode).toBe(statusCodes.badGateway)
      expect(result).toEqual(expect.stringContaining('Something went wrong'))
    })

    test('Should ask for the email address when no link has been sent', async () => {
      const cookie = await getSessionCookie(server, '/business-contact')

      const { headers } = await post(cookie, '/check-your-email')

      expect(headers.location).toBe('/business-contact')
      expect(getCurrentEmailVerification).not.toHaveBeenCalled()
    })
  })

  describe('POST /check-your-email/resend', () => {
    test('Should send another email and confirm it was sent, once', async () => {
      const cookie = await enterEmail()

      const { statusCode, headers } = await post(cookie, '/check-your-email/resend')
      const first = await visit(cookie)
      const second = await visit(cookie)

      expect(requestEmailVerification).toHaveBeenCalledTimes(2)
      expect(requestEmailVerification).toHaveBeenLastCalledWith(expect.anything(), 'jo@example.com')
      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/check-your-email')
      expect(load(first.result)('.govuk-notification-banner--success').text()).toEqual(
        expect.stringContaining('We have sent another email to jo@example.com')
      )
      expect(load(second.result)('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should need the new link to be confirmed after a resend', async () => {
      const cookie = await confirmed()

      await post(cookie, '/check-your-email/resend')

      expect((await visit(cookie, '/business-name')).headers.location).toBe('/check-your-email/en')
    })

    test.each([
      [applicantError('RESEND_COOLDOWN', 42), 'Wait 42 seconds before requesting another email'],
      [applicantError('EMAIL_SEND_FAILED'), 'We could not send the email. Check the address is correct and try again.']
    ])('Should show the error for %o on the page', async (error, message) => {
      const cookie = await enterEmail()
      vi.mocked(requestEmailVerification).mockResolvedValueOnce(error)

      const { result, statusCode } = await post(cookie, '/check-your-email/resend')

      expect(statusCode).toBe(statusCodes.ok)
      expect(errorSummaryOf(result)).toBe(message)
      expect(load(result)('main form').first().attr('action')).toBe('/check-your-email/resend')
    })

    test('Should show the too many requests page with the time to try again', async () => {
      const cookie = await enterEmail()
      vi.mocked(requestEmailVerification).mockResolvedValueOnce(applicantError('RATE_LIMITED', 300))

      const { result, statusCode } = await post(cookie, '/check-your-email/resend')
      const $ = load(result)

      expect(statusCode).toBe(statusCodes.ok)
      expect($('h1').text().trim()).toBe('You’ve requested too many verification links')
      expect($('main').text()).toEqual(
        expect.stringContaining('You will need to wait 5 minutes before requesting a new link.')
      )
      expect($('.govuk-inset-text').text().trim()).toMatch(/^You can request a new link after \d{1,2}:\d{2}(am|pm)$/)
      expect($('main a.govuk-button').text().trim()).toBe('Continue')
      expect($('main a.govuk-button').attr('href')).toBe('/check-your-email')
    })

    test('Should show the too many requests page without a time when none is given', async () => {
      const cookie = await enterEmail()
      vi.mocked(requestEmailVerification).mockResolvedValueOnce(applicantError('RATE_LIMITED'))

      const { result } = await post(cookie, '/check-your-email/resend')
      const $ = load(result)

      expect($('h1').text().trim()).toBe('You’ve requested too many verification links')
      expect($('.govuk-inset-text')).toHaveLength(0)
    })

    test('Should show the error page when email verification is not configured', async () => {
      const cookie = await enterEmail()
      vi.mocked(requestEmailVerification).mockRejectedValueOnce(
        backendError(statusCodes.serviceUnavailable, 'OCR backend email verification request returned 503 SERVICE_NOT_CONFIGURED')
      )

      const { statusCode } = await post(cookie, '/check-your-email/resend')

      expect(statusCode).toBe(statusCodes.serviceUnavailable)
    })
  })

  describe('Pages after the email address', () => {
    test('Should wait for the email address to be confirmed', async () => {
      const cookie = await enterEmail()

      const pages = await Promise.all(
        ['/business-name', '/business-address', '/business-activities', '/using-ppps/who-applies', '/using-ppps/quantity', '/using-ppps/member-schemes', '/business-address/manual'].map((url) => visit(cookie, url))
      )

      pages.forEach(({ statusCode, headers }) => {
        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/check-your-email/en')
      })
    })

    test('Should return to check answers once the address is confirmed', async () => {
      const cookie = await enterEmail()

      const answers = await visit(cookie, '/check-answers')
      const submit = await post(cookie, '/check-answers')

      expect(answers.headers.location).toBe('/check-your-email/en?change=true')
      expect(submit.headers.location).toBe('/check-your-email?change=true')
    })

    test('Should let the journey continue once the address is confirmed', async () => {
      const cookie = await confirmed()

      const { statusCode } = await visit(cookie, '/business-name')

      expect(statusCode).toBe(statusCodes.ok)
    })

    test('Should not wait when no email address has been entered', async () => {
      const cookie = await getSessionCookie(server, '/business-name')

      const { statusCode } = await visit(cookie, '/business-name')

      expect(statusCode).toBe(statusCodes.ok)
    })
  })
})
