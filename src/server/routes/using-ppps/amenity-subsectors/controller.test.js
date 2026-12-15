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

const url = '/using-ppps/amenity-subsectors/en'
const question = 'What amenity sectors do you apply PPPs in?'
const selectSubsectorOrOther = 'Select an amenity sector or describe your main type of work'

describe('#amenitySubsectorsController', () => {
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

  describe('GET /using-ppps/amenity-subsectors', () => {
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
      expect(textOf('#amenitySubsectors-hint')).toBe('Select all that apply')
    })

    test('Should show every amenity sector, in order', () => {
      const labels = page('input[name="amenitySubsectors"]')
        .map((_index, input) => page(`label[for="${page(input).attr('id')}"]`).text().trim())
        .get()

      expect(labels).toEqual([
        'Gardens and Lawncare',
        'Infrastructure and Transport',
        'Site and Property Maintenance',
        'Sports and Public Amenity land'
      ])
    })

    test('Should offer Other after the checkboxes, with no "or" divider', () => {
      expect(page('h4')).toHaveLength(0)
      expect(textOf('label[for="amenitySubsectorsOther"]')).toBe('Other')
      expect(textOf('#amenitySubsectorsOther-hint')).toBe(
        'Describe your main type of work in a few words'
      )
      expect(page('textarea#amenitySubsectorsOther')).toHaveLength(1)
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
        professionalSectors: ['amenity'],
        professionalSectorsOther: ''
      })

      const revisited = await revisitStep(server, { url, cookie })

      expect(revisited('.govuk-back-link').attr('href')).toBe('/using-ppps/ppp-sectors/en')
    })
  })

  describe('POST /using-ppps/amenity-subsectors', () => {
    test('Should not tick an option whose value is part of a single rejected value', async () => {
      const { result, statusCode } = await server.inject({
        method: 'POST',
        url: '/using-ppps/amenity-subsectors/en',
        payload: { amenitySubsectors: 'parks-x' }
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(checkedValues(load(result), 'amenitySubsectors')).toEqual([])
    })

    const postAmenitySubsectors = (payload) =>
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
      [['amenity', 'horticulture'], '/using-ppps/horti-subsectors/en'],
      [['agriculture', 'amenity', 'horticulture'], '/using-ppps/horti-subsectors/en'],
      [['amenity'], '/using-ppps/storing/en'],
      [['agriculture', 'amenity'], '/using-ppps/member-schemes/en'],
      [['amenity', 'forestry'], '/using-ppps/storing/en']
    ])('Should go on from the sectors %o to %s', async (professionalSectors, location) => {
      const { statusCode, headers } = await afterSectors(professionalSectors, {
        amenitySubsectors: ['gardens-lawncare'],
        amenitySubsectorsOther: ''
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe(location)
    })

    test('Should accept a sector and Other together', async () => {
      const { statusCode } = await postAmenitySubsectors({ amenitySubsectors: ['gardens-lawncare'], amenitySubsectorsOther: 'Cemeteries' })

      expect(statusCode).toBe(statusCodes.redirect)
    })

    test('Should accept Other on its own', async () => {
      const { statusCode, headers } = await afterSectors(['amenity'], {
        amenitySubsectorsOther: 'Cemeteries'
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/using-ppps/storing/en')
    })

    test.each([
      [{ amenitySubsectorsOther: '' }],
      [{ amenitySubsectorsOther: '   ' }],
      [{ amenitySubsectors: ['gardens'], amenitySubsectorsOther: '' }]
    ])('Should show an error for %o', async (payload) => {
      const { result, statusCode } = await postAmenitySubsectors(payload)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(expect.stringContaining(selectSubsectorOrOther))
    })

    test('Should show an error when Other is longer than 100 characters', async () => {
      const { result, statusCode } = await postAmenitySubsectors({
        amenitySubsectorsOther: 'a'.repeat(101)
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(expect.stringContaining('Please use 100 characters or fewer'))
    })

    test.each(['gardens-lawncare', 'GARDENS-LAWNCARE'])(
      'Should show an error when Other is a sector from the list, %s',
      async (other) => {
        const { statusCode, result } = await postAmenitySubsectors({ amenitySubsectorsOther: other })

        expect(statusCode).toBe(statusCodes.ok)
        expect(load(result)('.govuk-error-summary').text()).toContain(
          "Describe work that isn't in the list above"
        )
      }
    )
  })

  describe('Pre-populating from the session', () => {
    test('Should check the amenity sectors held in the session', async () => {
      const cookie = await answerStep(server, {
        url,
        payload: { amenitySubsectors: ['gardens-lawncare', 'sports-public-amenity'], amenitySubsectorsOther: '' }
      })

      const page = await revisitStep(server, { url, cookie })

      expect(checkedValues(page, 'amenitySubsectors')).toEqual(['gardens-lawncare', 'sports-public-amenity'])
      expect(page('#amenitySubsectorsOther').val()).toBeFalsy()
    })

    test('Should populate the Other text held in the session', async () => {
      const cookie = await answerStep(server, { url, payload: { amenitySubsectorsOther: ' Cemeteries ' } })

      const page = await revisitStep(server, { url, cookie })

      expect(checkedValues(page, 'amenitySubsectors')).toEqual([])
      expect(page('#amenitySubsectorsOther').val().trim()).toBe('Cemeteries')
    })

    test('Should keep a sector and the Other text held in the session together', async () => {
      const cookie = await answerStep(server, {
        url,
        payload: { amenitySubsectors: ['gardens-lawncare'], amenitySubsectorsOther: 'Cemeteries' }
      })

      const page = await revisitStep(server, { url, cookie })

      expect(checkedValues(page, 'amenitySubsectors')).toEqual(['gardens-lawncare'])
      expect(page('#amenitySubsectorsOther').val().trim()).toBe('Cemeteries')
    })

    test('Should tell the browser not to store the page', async () => {
      const { headers } = await server.inject({ method: 'GET', url })

      expect(headers['cache-control']).toBe('no-store')
    })
  })
})
