import { load } from 'cheerio'

import { createServer } from '#/server/server.js'
import {
  answerStep,
  revisitStep,
  checkedValues,
  MANUAL_BUSINESS_ADDRESS
} from '#/test-helpers/journey-helpers.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { getSessionCookie, injectWithSession } from '#/test-helpers/session-helpers.js'
import { USING } from '#/server/routes/qualifying-questions/business-activities/items.js'
import { mockEmailVerification } from '#/test-helpers/email-verification-helpers.js'

// The journey confirms the email address with the backend, which these tests don't call.
vi.mock(import('#/server/common/helpers/email-verification-client.js'))

const url = '/using-ppps/horti-subsectors/en'
const question = 'What horticultural sectors do you apply PPPs in?'
const selectSubsectorOrOther = 'Select a horticultural sector or describe your main type of work'

describe('#hortiSubsectorsController', () => {
  beforeEach(() => {
    mockEmailVerification()
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  describe('GET /using-ppps/horti-subsectors', () => {
    let page
    let statusCode

    const textOf = (selector) => page(selector).text().trim()

    beforeAll(async () => {
      const response = await server.inject({ method: 'GET', url })

      statusCode = response.statusCode
      page = load(response.result)
    })

    test('Should return the view with the question as its title and heading', () => {
      expect(statusCode).toBe(statusCodes.ok)
      expect(page('title').text()).toEqual(expect.stringContaining(`${question} |`))
      expect(textOf('h1')).toBe(question)
    })

    test('Should show the hint above the checkboxes', () => {
      expect(textOf('#hortiSubsectors-hint')).toBe('Select all that apply')
    })

    test('Should show every horticultural sector, in order', () => {
      const labels = page('input[name="hortiSubsectors"]')
        .map((_index, input) => page(`label[for="${page(input).attr('id')}"]`).text().trim())
        .get()

      expect(labels).toEqual([
        'Edible protected crops',
        'Orchards',
        'Ornamental Plants',
        'Soft Fruits – Outdoor and Protected',
        'Viticulture'
      ])
    })

    test('Should offer Other after the checkboxes, with no "or" divider', () => {
      expect(page('h4')).toHaveLength(0)
      expect(textOf('label[for="hortiSubsectorsOther"]')).toBe('Other')
      expect(textOf('#hortiSubsectorsOther-hint')).toBe(
        'Describe your main type of work in a few words'
      )
      expect(page('textarea#hortiSubsectorsOther')).toHaveLength(1)
    })

    test('Should link back to the PPP sectors once the route up to it is answered', async () => {
      const cookie = await getSessionCookie(server, '/business-contact')
      const answer = (path, payload) => answerStep(server, { url: path, payload, cookie })

      await answer('/business-contact', {
        contactName: 'Jo Bloggs',
        contactTelephone: '01234 567890',
        contactEmail: 'jo@example.com'
      })

      await answer('/check-your-email')
      await answer('/business-name', { businessName: 'Pesticides Ltd' })
      await answer('/business-address/manual', MANUAL_BUSINESS_ADDRESS)
      await answer('/business-activities', { businessActivities: [USING] })
      await answer('/using-ppps/who-applies', { whoApplies: 'self' })
      await answer('/using-ppps/ppp-sectors', {
        professionalSectors: ['horticulture'],
        professionalSectorsOther: ''
      })

      const revisited = await revisitStep(server, { url, cookie })

      expect(revisited('.govuk-back-link').attr('href')).toBe('/using-ppps/ppp-sectors/en')
    })
  })

  describe('POST /using-ppps/horti-subsectors', () => {
    test('Should not tick an option whose value is part of a single rejected value', async () => {
      const { result, statusCode } = await server.inject({
        method: 'POST',
        url: '/using-ppps/horti-subsectors/en',
        payload: { hortiSubsectors: 'ornamentals-x' }
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(checkedValues(load(result), 'hortiSubsectors')).toEqual([])
    })

    const postHortiSubsectors = (payload) =>
      injectWithSession(server, { method: 'POST', url, payload })

    // Ticks the PPP sectors first, since they decide where the page goes next.
    const afterSectors = async (professionalSectors, payload) => {
      const cookie = await answerStep(server, {
        url: '/using-ppps/ppp-sectors/en',
        payload: { professionalSectors, professionalSectorsOther: '' }
      })

      return server.inject({ method: 'POST', url, headers: { cookie }, payload })
    }

    test.each([
      [['horticulture'], '/using-ppps/member-schemes/en'],
      [['agriculture', 'amenity', 'horticulture'], '/using-ppps/member-schemes/en'],
      [['horticulture', 'forestry'], '/using-ppps/member-schemes/en']
    ])('Should go on from the sectors %o to %s', async (professionalSectors, location) => {
      const { statusCode, headers } = await afterSectors(professionalSectors, {
        hortiSubsectors: ['ornamentals'],
        hortiSubsectorsOther: ''
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe(location)
    })

    test('Should accept a sector and Other together', async () => {
      const { statusCode } = await postHortiSubsectors({ hortiSubsectors: ['ornamentals'], hortiSubsectorsOther: 'Vineyards' })

      expect(statusCode).toBe(statusCodes.redirect)
    })

    test('Should accept Other on its own', async () => {
      const { statusCode, headers } = await afterSectors(['horticulture'], {
        hortiSubsectorsOther: 'Vineyards'
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/using-ppps/member-schemes/en')
    })

    test.each([
      [{ hortiSubsectorsOther: '' }],
      [{ hortiSubsectorsOther: '   ' }],
      [{ hortiSubsectors: ['arable'], hortiSubsectorsOther: '' }]
    ])('Should show an error for %o', async (payload) => {
      const { result, statusCode } = await postHortiSubsectors(payload)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(expect.stringContaining(selectSubsectorOrOther))
    })

    test('Should show an error when Other is longer than 100 characters', async () => {
      const { result, statusCode } = await postHortiSubsectors({
        hortiSubsectorsOther: 'a'.repeat(101)
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(expect.stringContaining('Please use 100 characters or fewer'))
    })

    test.each(['orchards', 'ORCHARDS'])(
      'Should show an error when Other is a sector from the list, %s',
      async (other) => {
        const { statusCode, result } = await postHortiSubsectors({ hortiSubsectorsOther: other })

        expect(statusCode).toBe(statusCodes.ok)
        expect(load(result)('.govuk-error-summary').text()).toContain(
          "Describe work that isn't in the list above"
        )
      }
    )
  })

  describe('Pre-populating from the session', () => {
    test('Should check the horticultural sectors held in the session', async () => {
      const cookie = await answerStep(server, {
        url,
        payload: { hortiSubsectors: ['edible-protected', 'ornamentals'], hortiSubsectorsOther: '' }
      })

      const page = await revisitStep(server, { url, cookie })

      expect(checkedValues(page, 'hortiSubsectors')).toEqual(['edible-protected', 'ornamentals'])
      expect(page('#hortiSubsectorsOther').val()).toBeFalsy()
    })

    test('Should populate the Other text held in the session', async () => {
      const cookie = await answerStep(server, { url, payload: { hortiSubsectorsOther: ' Vineyards ' } })

      const page = await revisitStep(server, { url, cookie })

      expect(checkedValues(page, 'hortiSubsectors')).toEqual([])
      expect(page('#hortiSubsectorsOther').val().trim()).toBe('Vineyards')
    })

    test('Should keep a sector and the Other text held in the session together', async () => {
      const cookie = await answerStep(server, {
        url,
        payload: { hortiSubsectors: ['ornamentals'], hortiSubsectorsOther: 'Vineyards' }
      })

      const page = await revisitStep(server, { url, cookie })

      expect(checkedValues(page, 'hortiSubsectors')).toEqual(['ornamentals'])
      expect(page('#hortiSubsectorsOther').val().trim()).toBe('Vineyards')
    })

    test('Should tell the browser not to store the page', async () => {
      const { headers } = await server.inject({ method: 'GET', url })

      expect(headers['cache-control']).toBe('no-store')
    })
  })
})
