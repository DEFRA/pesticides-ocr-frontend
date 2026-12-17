import { vi } from 'vitest'
import { load } from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { withLanguage } from '#/server/common/helpers/language-path.js'
import { getSessionCookie } from '#/test-helpers/session-helpers.js'
import { config } from '#/config/config.js'
import {
  answerUpToStoring,
  completeJourney,
  MANUAL_BUSINESS_ADDRESS,
  revisitStep
} from '#/test-helpers/journey-helpers.js'
import { ADDRESS_SEARCH_PAGE, ADDRESS_SELECT_PAGE } from '#/server/common/constants/address-pages.js'
import {
  OWN_STORAGE_ADDRESS_PAGE,
  OWN_STORAGE_ADDRESS_SELECT_PAGE
} from '#/server/common/helpers/journey.js'
import { SELLING, USING } from '#/server/routes/qualifying-questions/business-activities/items.js'
import { mockEmailVerification, useJourneyTokenSecret } from '#/test-helpers/email-verification-helpers.js'

// The journey confirms the email address with the backend, which these tests don't call.
vi.mock(import('#/server/common/helpers/email-verification-client.js'))

describe('#checkAnswersController', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  // /register fails closed without a journey token.
  useJourneyTokenSecret()

  beforeEach(() => {
    mockEmailVerification()
  })

  const loadAnswers = (cookie) =>
    server.inject({ method: 'GET', url: '/check-answers/en', headers: { cookie } })

  const answerAs = (cookie) => (url, payload) =>
    server.inject({ method: 'POST', url, headers: { cookie }, payload })

  // An organisation that applies PPPs itself, in forestry only, and doesn't
  // store them: the route that reaches check answers through the PPP pages.
  const completeUsingJourney = async () => {
    const cookie = await answerUpToStoring(server)
    const answer = answerAs(cookie)

    await answer('/using-ppps/storing', { storing: 'no' })
    const quantity = await answer('/using-ppps/quantity', { quantity: '60-149' })

    return { cookie, quantity }
  }

  const sellerContact = {
    contactName: 'Jo Bloggs',
    contactTelephone: '01234 567890',
    contactEmail: 'jo@example.com'
  }

  // An organisation that only sells PPPs: selling has no section of its own, so
  // it answers the qualifying questions and goes on to check answers. Returns
  // where each answer sent the user.
  const completeSellingJourney = async () => {
    const cookie = await getSessionCookie(server, '/business-contact')
    const answer = answerAs(cookie)

    const contact = await answer('/business-contact', sellerContact)
    await answer('/check-your-email')

    const responses = [
      contact,
      await answer('/business-name', { businessName: 'Pesticides Ltd' }),
      await answer('/business-address/manual', MANUAL_BUSINESS_ADDRESS),
      await answer('/business-activities', { businessActivities: [SELLING] })
    ]

    return { cookie, locations: responses.map(({ headers }) => headers.location) }
  }

  describe('GET /check-answers', () => {
    test('Should return view', async () => {
      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: '/check-answers/en'
      })

      expect(result).toEqual(expect.stringContaining('Check Answers |'))
      expect(statusCode).toBe(statusCodes.ok)
    })

    test('Should show the answers a user gave, using the wording from the question pages', async () => {
      const cookie = await getSessionCookie(server, '/business-activities')

      const answer = (url, payload) =>
        server.inject({ method: 'POST', url, headers: { cookie }, payload })

      await answer('/business-activities', {
        businessActivities: [USING, SELLING]
      })
      await answer('/using-ppps/storing', { storing: 'third-party' })
      await answer('/using-ppps/quantity', { quantity: '400-plus' })

      const { result } = await server.inject({
        method: 'GET',
        url: '/check-answers/en',
        headers: { cookie }
      })

      expect(result).toEqual(
        expect.stringContaining(
          'Using PPPs as part of your work<br>Seller of amateur plant protection products'
        )
      )
      expect(result).toEqual(
        expect.stringContaining('By a third party on our behalf')
      )
      expect(result).toEqual(expect.stringContaining('400 and over litres or kilograms'))
    })

    test('Should show storing products and the quantity with links to change them once answered', async () => {
      const cookie = await getSessionCookie(server, '/using-ppps/storing')
      const answer = answerAs(cookie)

      await answer('/using-ppps/storing', { storing: 'own' })
      await answer('/using-ppps/storage-location', { storageLocation: 'main-address' })
      await answer('/using-ppps/quantity', { quantity: '1-29' })

      const page = load((await loadAnswers(cookie)).result)
      const rowFor = (key) =>
        page('.govuk-summary-list__row').filter(
          (_index, element) => page(element).find('dt').text().trim() === key
        )
      const storing = rowFor('Storing products')
      const quantity = rowFor('Quantity of PPPs or adjuvants used in the last year')

      expect(storing.closest('.govuk-summary-list').prev('h2').text().trim()).toBe(
        'PPP activity details'
      )
      expect(storing.find('.govuk-summary-list__value').text().trim()).toBe('At sites we own')
      expect(storing.find('a').attr('href')).toBe('/using-ppps/storing/en?change=true')
      expect(storing.find('.govuk-visually-hidden').text().trim()).toBe('storing products')

      expect(storing.next().find('dt').text().trim()).toBe('PPP store location')
      expect(quantity.find('.govuk-summary-list__value').text().trim()).toBe(
        '1 to 29 litres or kilograms'
      )
      expect(quantity.find('a').attr('href')).toBe('/using-ppps/quantity/en?change=true')
      expect(quantity.find('.govuk-visually-hidden').text().trim()).toBe(
        'quantity of PPPs or adjuvants used in the last year'
      )
    })

    test('Should show the agricultural sectors straight after the sectors', async () => {
      const cookie = await getSessionCookie(server, '/using-ppps/ppp-sectors')
      const answer = answerAs(cookie)

      await answer('/using-ppps/ppp-sectors', {
        professionalSectors: ['agriculture'],
        professionalSectorsOther: ''
      })
      await answer('/using-ppps/agri-subsectors', {
        agriSubsectors: ['arable', 'outdoor-vegetables'],
        agriSubsectorsOther: ''
      })

      const page = load((await loadAnswers(cookie)).result)
      const row = page('.govuk-summary-list__row').filter(
        (_index, element) => page(element).find('dt').text().trim() === 'Agricultural sectors'
      )

      expect(row.prev().find('dt').text().trim()).toBe('Main sectors of work')
      expect(row.find('.govuk-summary-list__value').html()).toEqual(
        expect.stringMatching(/Arable\s*<br>\s*Outdoor vegetables/)
      )
      expect(row.find('a').attr('href')).toBe('/using-ppps/agri-subsectors/en?change=true')
      expect(row.find('.govuk-visually-hidden').text().trim()).toBe('agricultural sectors')
    })

    test('Should show the amenity sectors straight after the agricultural sectors', async () => {
      const cookie = await getSessionCookie(server, '/using-ppps/ppp-sectors')
      const answer = answerAs(cookie)

      await answer('/using-ppps/agri-subsectors', { agriSubsectors: ['arable'], agriSubsectorsOther: '' })
      await answer('/using-ppps/amenity-subsectors', {
        amenitySubsectors: ['gardens-lawncare'],
        amenitySubsectorsOther: ''
      })

      const page = load((await loadAnswers(cookie)).result)
      const row = page('.govuk-summary-list__row').filter(
        (_index, element) => page(element).find('dt').text().trim() === 'Amenity sectors'
      )

      expect(row.prev().find('dt').text().trim()).toBe('Agricultural sectors')
      expect(row.find('.govuk-summary-list__value').text().trim()).toBe('Gardens and Lawncare')
      expect(row.find('a').attr('href')).toBe('/using-ppps/amenity-subsectors/en?change=true')
      expect(row.find('.govuk-visually-hidden').text().trim()).toBe('amenity sectors')
    })

    test('Should show the horticultural sectors straight after the amenity sectors', async () => {
      const cookie = await getSessionCookie(server, '/using-ppps/ppp-sectors')
      const answer = answerAs(cookie)

      await answer('/using-ppps/amenity-subsectors', {
        amenitySubsectors: ['gardens-lawncare'],
        amenitySubsectorsOther: ''
      })
      await answer('/using-ppps/horti-subsectors', {
        hortiSubsectors: ['ornamentals'],
        hortiSubsectorsOther: ''
      })

      const page = load((await loadAnswers(cookie)).result)
      const row = page('.govuk-summary-list__row').filter(
        (_index, element) => page(element).find('dt').text().trim() === 'Horticultural sectors'
      )

      expect(row.prev().find('dt').text().trim()).toBe('Amenity sectors')
      expect(row.find('.govuk-summary-list__value').text().trim()).toBe('Ornamental Plants')
      expect(row.find('a').attr('href')).toBe('/using-ppps/horti-subsectors/en?change=true')
      expect(row.find('.govuk-visually-hidden').text().trim()).toBe('horticultural sectors')
    })

    test('Should show each place PPPs are stored as a PPP store location, in the order the pages ask', async () => {
      const cookie = await getSessionCookie(server, '/using-ppps/storing')
      const answer = answerAs(cookie)

      await answer('/using-ppps/storing', { storing: ['own', 'third-party'] })
      await answer('/using-ppps/storage-location', { storageLocation: ['main-address', 'another-address'] })
      await answer('/using-ppps/own-storage-address/manual', {
        addressLine1: '1 Barn Lane',
        addressLine2: '',
        addressTown: 'York',
        addressPostcode: 'YO1 7HH',
        addressRegion: 'england'
      })
      await answer('/using-ppps/third-party-storage-contact', {
        contactName: 'Sam Store',
        businessName: 'Safe Storage Ltd',
        contactJobTitle: 'Warehouse manager',
        contactTelephone: '01234 567890',
        contactEmail: 'sam@example.com'
      })
      await answer('/using-ppps/quantity', { quantity: '1-29' })

      const page = load((await loadAnswers(cookie)).result)
      const storing = page('.govuk-summary-list__row').filter(
        (_index, element) => page(element).find('dt').text().trim() === 'Storing products'
      )
      const rows = storing.nextAll().slice(0, 3)

      expect(rows.map((_index, row) => page(row).find('dt').text().trim()).get()).toEqual([
        'PPP store location',
        'PPP store location 2',
        'PPP store location 3'
      ])
      expect(rows.eq(0).find('.govuk-summary-list__value').text().trim()).toBe('At the main business address')
      expect(rows.eq(0).find('a').attr('href')).toBe('/using-ppps/storage-location/en?change=true')
      expect(rows.eq(1).find('.govuk-summary-list__value').html()).toEqual(
        expect.stringMatching(/1 Barn Lane\s*<br>\s*York\s*<br>\s*YO1 7HH\s*<br>\s*England/)
      )
      expect(rows.eq(1).find('a').attr('href')).toBe('/using-ppps/storage-addresses/en?change=true')
      expect(rows.eq(2).find('.govuk-summary-list__value').html()).toEqual(
        expect.stringMatching(
          /Sam Store\s*<br>\s*Warehouse manager\s*<br>\s*Safe Storage Ltd\s*<br>\s*01234 567890\s*<br>\s*sam@example.com/
        )
      )
      expect(rows.eq(2).find('a').attr('href')).toBe('/using-ppps/third-party-storage-contact/en?change=true')
      expect(rows.eq(2).find('.govuk-visually-hidden').text().trim()).toBe('PPP store location 3')
      expect(rows.eq(2).next().find('dt').text().trim()).toBe(
        'Quantity of PPPs or adjuvants used in the last year'
      )
    })

    test('Should keep the Welsh language on every Change link, including the storage ones', async () => {
      const cookie = await getSessionCookie(server, '/business-contact')
      const answer = answerAs(cookie)

      await answer('/business-contact', {
        contactName: 'Jo Bloggs',
        contactJobTitle: 'Owner',
        contactTelephone: '01234 567890',
        contactEmail: 'jo@example.com'
      })
      await answer('/check-your-email')
      await answer('/business-name', { businessName: 'Pesticides Ltd' })
      await answer('/business-address/manual', MANUAL_BUSINESS_ADDRESS)
      await answer('/business-activities', { businessActivities: [USING] })
      await answer('/using-ppps/storing', { storing: ['own', 'third-party'] })
      await answer('/using-ppps/storage-location', { storageLocation: ['main-address', 'another-address'] })
      await answer('/using-ppps/own-storage-address/manual', {
        addressLine1: '1 Barn Lane',
        addressLine2: '',
        addressTown: 'York',
        addressPostcode: 'YO1 7HH',
        addressRegion: 'england'
      })
      await answer('/using-ppps/third-party-storage-contact', {
        contactName: 'Sam Store',
        businessName: 'Safe Storage Ltd',
        contactJobTitle: 'Warehouse manager',
        contactTelephone: '01234 567890',
        contactEmail: 'sam@example.com'
      })
      await answer('/using-ppps/quantity', { quantity: '1-29' })

      const { result } = await server.inject({ method: 'GET', url: '/check-answers/cy', headers: { cookie } })
      const changeLinks = load(result)('a')
        .map((_index, link) => load(result)(link).attr('href'))
        .get()
        .filter((href) => href.includes('change=true'))

      expect(changeLinks.length).toBeGreaterThan(5)
      expect(changeLinks.filter((href) => !href.includes('/cy?change=true'))).toEqual([])
      expect(changeLinks).toEqual(
        expect.arrayContaining([
          '/using-ppps/storage-location/cy?change=true',
          '/using-ppps/storage-addresses/cy?change=true',
          '/using-ppps/third-party-storage-contact/cy?change=true'
        ])
      )
    })

    test('Should reach check answers for an organisation that uses PPPs, with its rows in order', async () => {
      const { cookie, quantity } = await completeUsingJourney()

      const page = load((await loadAnswers(cookie)).result)
      const pppRows = page('h2')
        .filter((_index, element) => page(element).text().trim() === 'PPP activity details')
        .next('.govuk-summary-list')
        .find('.govuk-summary-list__key')
        .map((_index, key) => page(key).text().trim())
        .get()

      expect(quantity.headers.location).toBe('/check-answers')
      expect(pppRows).toEqual([
        'Who applies PPPs',
        'Main sectors of work',
        'Storing products',
        'Quantity of PPPs or adjuvants used in the last year'
      ])
    })

    test('Should omit the rows of questions that have no answer', async () => {
      const cookie = await getSessionCookie(server, '/business-name')

      await server.inject({
        method: 'POST',
        url: '/business-name/en',
        headers: { cookie },
        payload: { businessName: 'Pesticides Ltd' }
      })

      const { result } = await loadAnswers(cookie)

      const keys = load(result)('.govuk-summary-list__key')
        .map((_index, key) => load(key).text().trim())
        .get()

      expect(result).toEqual(expect.stringContaining('Business name'))
      expect(keys).not.toContain('Main sectors of work')
      expect(result).not.toEqual(expect.stringContaining('Assurance schemes'))
      expect(keys).not.toContain('Storing products')
      expect(keys).not.toContain('Quantity of PPPs or adjuvants used in the last year')
    })

    test('Should show the contact job title or role with a link to change it when one was given', async () => {
      const cookie = await completeJourney(server)

      await server.inject({
        method: 'POST',
        url: '/business-contact/en?change=true',
        headers: { cookie },
        payload: {
          contactName: 'Jo Bloggs',
          contactJobTitle: 'Farm manager',
          contactTelephone: '01234 567890',
          contactEmail: 'jo@example.com'
        }
      })

      const page = load((await loadAnswers(cookie)).result)
      const row = page('.govuk-summary-list__row').filter(
        (_index, element) => page(element).find('dt').text().trim() === 'Job title or role'
      )

      expect(row).toHaveLength(1)
      expect(row.find('.govuk-summary-list__value').text().trim()).toBe('Farm manager')
      expect(row.find('a').attr('href')).toBe('/business-contact/en?change=true')
      expect(row.find('.govuk-visually-hidden').text().trim()).toBe('job title or role')
    })

    test('Should show who applies PPPs with a link to change it once answered', async () => {
      const cookie = await getSessionCookie(server, '/using-ppps/who-applies')

      await answerAs(cookie)('/using-ppps/who-applies', { whoApplies: 'contractor' })

      const page = load((await loadAnswers(cookie)).result)
      const row = page('.govuk-summary-list__row').filter(
        (_index, element) => page(element).find('dt').text().trim() === 'Who applies PPPs'
      )

      expect(row).toHaveLength(1)
      expect(row.find('.govuk-summary-list__value').text().trim()).toBe(
        'Another organisation applies PPPs on our behalf'
      )
      expect(row.find('a').attr('href')).toBe('/using-ppps/who-applies/en?change=true')
      expect(row.find('.govuk-visually-hidden').text().trim()).toBe('who applies PPPs')
    })

    test('Should not show a who applies PPPs row before it is answered', async () => {
      const cookie = await completeJourney(server)

      const { result } = await loadAnswers(cookie)

      expect(result).not.toEqual(expect.stringContaining('Who applies PPPs'))
    })

    describe('Contractor', () => {
      const rowsFor = (page, key) =>
        page('.govuk-summary-list__row').filter(
          (_index, element) => page(element).find('dt').text().trim() === key
        )

      test('Should show the contractor name and address straight after who applies PPPs, with links to change them', async () => {
        const cookie = await getSessionCookie(server, '/using-ppps/who-applies')
        const answer = answerAs(cookie)

        await answer('/using-ppps/who-applies', { whoApplies: 'contractor' })
        await answer('/using-ppps/contractor-address', {
          contractorName: 'Spray Contractors Ltd',
          addressLine1: '1 High Street',
          addressLine2: '',
          addressTown: 'York',
          addressPostcode: 'YO1 7HH',
          addressRegion: 'wales'
        })

        const page = load((await loadAnswers(cookie)).result)
        const name = rowsFor(page, 'Contractor name')
        const address = rowsFor(page, 'Contractor address')

        expect(
          rowsFor(page, 'Who applies PPPs').next().find('dt').text().trim()
        ).toBe('Contractor name')
        expect(name.next().find('dt').text().trim()).toBe('Contractor address')

        expect(name.find('.govuk-summary-list__value').text().trim()).toBe('Spray Contractors Ltd')
        expect(name.find('a').attr('href')).toBe('/using-ppps/contractor-address/en?change=true')
        expect(name.find('.govuk-visually-hidden').text().trim()).toBe('contractor name')

        expect(address.find('.govuk-summary-list__value').html().trim()).toBe(
          '1 High Street<br>York<br>YO1 7HH<br>Wales'
        )
        expect(address.find('a').attr('href')).toBe('/using-ppps/contractor-address/en?change=true')
        expect(address.find('.govuk-visually-hidden').text().trim()).toBe('contractor address')
      })

      test('Should show the sectors straight after the contractor rows, with a link to change them', async () => {
        const cookie = await getSessionCookie(server, '/using-ppps/who-applies')
        const answer = answerAs(cookie)

        await answer('/using-ppps/who-applies', { whoApplies: 'contractor' })
        await answer('/using-ppps/contractor-address', {
          contractorName: 'Spray Contractors Ltd',
          addressLine1: '1 High Street',
          addressLine2: '',
          addressTown: 'York',
          addressPostcode: 'YO1 7HH',
          addressRegion: 'wales'
        })
        await answer('/using-ppps/ppp-sectors', {
          professionalSectors: ['amenity', 'public-services'],
          professionalSectorsOther: ''
        })

        const page = load((await loadAnswers(cookie)).result)
        const sectors = rowsFor(page, 'Main sectors of work')

        expect(rowsFor(page, 'Contractor address').next().find('dt').text().trim()).toBe('Main sectors of work')
        expect(sectors.closest('.govuk-summary-list').prev('h2').text().trim()).toBe(
          'PPP activity details'
        )
        expect(sectors.find('.govuk-summary-list__value').html().trim()).toBe(
          'Amenity<br>Public Services and Local Authorities'
        )
        expect(sectors.find('a').attr('href')).toBe('/using-ppps/ppp-sectors/en?change=true')
        expect(sectors.find('.govuk-visually-hidden').text().trim()).toBe('main sectors of work')
      })

      test('Should show the Other text as the sectors when no sector was chosen', async () => {
        const cookie = await getSessionCookie(server, '/using-ppps/who-applies')
        const answer = answerAs(cookie)

        await answer('/using-ppps/who-applies', { whoApplies: 'self' })
        await answer('/using-ppps/ppp-sectors', { professionalSectorsOther: 'Vineyard management' })

        const page = load((await loadAnswers(cookie)).result)
        const sectors = rowsFor(page, 'Main sectors of work')

        expect(rowsFor(page, 'Who applies PPPs').next().find('dt').text().trim()).toBe('Main sectors of work')
        expect(sectors.find('.govuk-summary-list__value').text().trim()).toBe(
          'Vineyard management'
        )
      })

      test('Should not show the contractor rows before the contractor is given', async () => {
        const cookie = await getSessionCookie(server, '/using-ppps/who-applies')

        await answerAs(cookie)('/using-ppps/who-applies', { whoApplies: 'contractor' })

        const { result } = await loadAnswers(cookie)

        expect(result).not.toEqual(expect.stringContaining('Contractor name'))
        expect(result).not.toEqual(expect.stringContaining('Contractor address'))
      })
    })

    test('Should not show a job title or role row when it was left empty', async () => {
      const cookie = await completeJourney(server)

      await server.inject({
        method: 'POST',
        url: '/business-contact/en?change=true',
        headers: { cookie },
        payload: {
          contactName: 'Jo Bloggs',
          contactJobTitle: '',
          contactTelephone: '01234 567890',
          contactEmail: 'jo@example.com'
        }
      })

      const { result } = await loadAnswers(cookie)

      expect(result).toEqual(expect.stringContaining('Jo Bloggs'))
      expect(result).not.toEqual(expect.stringContaining('Job title or role'))
    })

    test('Should escape answers rather than trusting them as markup', async () => {
      const cookie = await getSessionCookie(server, '/business-name')

      await server.inject({
        method: 'POST',
        url: '/business-name/en',
        headers: { cookie },
        payload: { businessName: '<img src=x onerror=alert(1)>' }
      })

      const { result } = await server.inject({
        method: 'GET',
        url: '/check-answers/en',
        headers: { cookie }
      })

      expect(result).not.toEqual(expect.stringContaining('<img src=x'))
      expect(result).toEqual(expect.stringContaining('&lt;img src=x'))
    })
  })

  describe('POST /check-answers', () => {
    // The submission goes to the backend register endpoint, so the backend is
    // stubbed here rather than relied on being up.
    const backendUrl = 'http://localhost:3001'
    let configuredBackendUrl

    beforeAll(() => {
      configuredBackendUrl = config.get('ocrBackend.url')
      config.set('ocrBackend.url', backendUrl)
    })

    afterAll(() => {
      config.set('ocrBackend.url', configuredBackendUrl)
    })

    const stubBackend = (response) =>
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)

    const created = (reference = 'PPP-123-45A') => ({
      status: statusCodes.created,
      json: async () => ({ reference })
    })

    const submit = (cookie) =>
      server.inject({
        method: 'POST',
        url: '/check-answers/en',
        ...(cookie ? { headers: { cookie } } : {}),
        payload: {}
      })

    const registerCalls = (fetchSpy) =>
      fetchSpy.mock.calls.filter(([url]) => url === `${backendUrl}/register`)

    afterEach(() => {
      vi.restoreAllMocks()
    })

    test('Should redirect to confirmation page', async () => {
      stubBackend(created())
      const cookie = await completeJourney(server)

      const { statusCode, headers } = await submit(cookie)

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/confirmation/en')
    })

    test('Should send the answers held in session to the backend', async () => {
      const fetchSpy = stubBackend(created())
      const cookie = await completeJourney(server)

      await submit(cookie)

      const [url, options] = fetchSpy.mock.lastCall

      expect(url).toBe(`${backendUrl}/register`)
      expect(options.method).toBe('POST')
      expect(options.headers).toEqual({
        'Content-Type': 'application/json',
        'x-journey-token': expect.stringMatching(/^[\w-]+\.[0-9a-f]{64}$/)
      })
      expect(JSON.parse(options.body)).toEqual(
        expect.objectContaining({
          businessActivities: ['selling'],
          businessName: 'Pesticides Ltd'
        })
      )
    })

    test('Should not send the address search to the backend', async () => {
      const fetchSpy = stubBackend(created())
      const cookie = await completeJourney(server)

      await submit(cookie)

      const [, options] = fetchSpy.mock.lastCall

      expect(JSON.parse(options.body)).not.toHaveProperty('addressSearch')
    })

    test('Should keep the reference the backend issued for the confirmation page', async () => {
      stubBackend(created('PPP-987-65Z'))
      const cookie = await completeJourney(server)

      await submit(cookie)

      const { result } = await server.inject({
        method: 'GET',
        url: '/confirmation/en',
        headers: { cookie }
      })

      expect(result).toEqual(expect.stringContaining('PPP-987-65Z'))
    })

    test('Should return a bad request when the backend rejects the answers', async () => {
      stubBackend({
        status: statusCodes.badRequest,
        statusText: 'Bad Request'
      })
      const cookie = await completeJourney(server)

      const { statusCode } = await submit(cookie)

      expect(statusCode).toBe(statusCodes.badRequest)
    })

    test('Should not record a reference when the backend did not create the registration', async () => {
      stubBackend({ status: statusCodes.internalServerError })
      const cookie = await completeJourney(server)

      const { statusCode } = await submit(cookie)

      expect(statusCode).toBe(statusCodes.internalServerError)

      // Nothing was stored, so the confirmation page has no reference to show.
      const confirmation = await server.inject({
        method: 'GET',
        url: '/confirmation/en',
        headers: { cookie }
      })

      expect(confirmation.statusCode).toBe(statusCodes.badData)
    })

    describe('When the backend refuses the registration', () => {
      const refusal = (status, code) => ({
        status,
        statusText: 'Refused',
        json: async () => (code ? { code } : {})
      })

      test('Should send the applicant back to confirm the email address again when it is not verified', async () => {
        stubBackend(refusal(statusCodes.forbidden, 'EMAIL_NOT_VERIFIED'))
        const cookie = await completeJourney(server)

        const { statusCode, headers } = await submit(cookie)

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/business-contact/en?change=true')
      })

      test('Should pass on any other 403 from the backend', async () => {
        stubBackend(refusal(statusCodes.forbidden, 'SOMETHING_ELSE'))
        const cookie = await completeJourney(server)

        const { statusCode } = await submit(cookie)

        expect(statusCode).toBe(statusCodes.forbidden)
      })

      test('Should show a server error when the backend rejects the journey token', async () => {
        stubBackend(refusal(statusCodes.unauthorized, 'JOURNEY_TOKEN_INVALID'))
        const cookie = await completeJourney(server)

        const { statusCode } = await submit(cookie)

        expect(statusCode).toBe(statusCodes.badGateway)
      })

      test('Should show a service unavailable error when the backend is not configured', async () => {
        stubBackend(refusal(statusCodes.serviceUnavailable))
        const cookie = await completeJourney(server)

        const { statusCode } = await submit(cookie)

        expect(statusCode).toBe(statusCodes.serviceUnavailable)
      })

      test('Should not call the backend without a journey token secret', async () => {
        const fetchSpy = stubBackend(created())
        const cookie = await completeJourney(server)
        const secret = config.get('journeyToken.secret')
        config.set('journeyToken.secret', '')

        try {
          const { statusCode } = await submit(cookie)

          expect(statusCode).toBe(statusCodes.serviceUnavailable)
          expect(registerCalls(fetchSpy)).toHaveLength(0)
        } finally {
          config.set('journeyToken.secret', secret)
        }
      })
    })

    test('Should send the user to the first unanswered question instead of submitting', async () => {
      const fetchSpy = stubBackend(created())
      const cookie = await getSessionCookie(server, '/business-contact')

      await answerAs(cookie)('/business-contact', sellerContact)
      await answerAs(cookie)('/check-your-email')
      const { statusCode, headers } = await submit(cookie)

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-name/en?change=true')
      expect(registerCalls(fetchSpy)).toHaveLength(0)
    })

    test('Should submit the address and contact for an organisation that only sells PPPs', async () => {
      const fetchSpy = stubBackend(created())
      const { cookie } = await completeSellingJourney()

      const { headers } = await submit(cookie)

      const [, options] = registerCalls(fetchSpy).at(-1)

      expect(headers.location).toBe('/confirmation/en')
      expect(JSON.parse(options.body)).toEqual({
        businessActivities: [SELLING],
        businessName: 'Pesticides Ltd',
        address: MANUAL_BUSINESS_ADDRESS,
        primaryContact: expect.objectContaining(sellerContact)
      })
    })

    test('Should send storing products and the quantity band for an organisation that uses PPPs', async () => {
      const fetchSpy = stubBackend(created())
      const { cookie } = await completeUsingJourney()

      const { headers } = await submit(cookie)

      const [, options] = registerCalls(fetchSpy).at(-1)
      const body = JSON.parse(options.body)

      expect(headers.location).toBe('/confirmation/en')
      expect(body.usingPPPs).toEqual(expect.objectContaining({ storing: ['no'], quantity: '60-149' }))
      expect(body).not.toHaveProperty('storing')
      expect(body).not.toHaveProperty('quantity')
    })

    describe('With answers to pages the journey no longer has', () => {
      beforeAll(() => {
        server.route({
          method: 'POST',
          path: '/test/stale-answers',
          handler(request) {
            const formSession = request.yar.get('formSession')

            request.yar.set('formSession', {
              ...formSession,
              mainCustomer: 'farmers',
              addressActivities: ['storing'],
              usingPPPs: { ...formSession.usingPPPs, retiredAnswer: 'stale' }
            })

            return null
          }
        })
      })

      test('Should send only the answers to pages the journey still has', async () => {
        const fetchSpy = stubBackend(created())
        const { cookie } = await completeUsingJourney()
        await server.inject({ method: 'POST', url: '/test/stale-answers', headers: { cookie } })

        const { headers } = await submit(cookie)

        const [, options] = registerCalls(fetchSpy).at(-1)
        const body = JSON.parse(options.body)

        expect(headers.location).toBe('/confirmation/en')
        expect(body).not.toHaveProperty('mainCustomer')
        expect(body).not.toHaveProperty('addressActivities')
        expect(body.usingPPPs).not.toHaveProperty('retiredAnswer')
        expect(body.usingPPPs).toEqual(
          expect.objectContaining({ storing: ['no'], quantity: '60-149' })
        )
      })
    })

    test('Should clear the answers once the registration is submitted', async () => {
      stubBackend(created())
      const cookie = await completeJourney(server)

      await submit(cookie)
      const businessName = await server.inject({
        method: 'GET',
        url: '/business-name/en',
        headers: { cookie }
      })

      expect(businessName.result).not.toEqual(expect.stringContaining('Pesticides Ltd'))
    })

    test('Should clear the address search once the registration is submitted', async () => {
      stubBackend(created())
      const cookie = await completeJourney(server)

      await submit(cookie)
      const search = await revisitStep(server, { url: ADDRESS_SEARCH_PAGE, cookie })
      const select = await server.inject({ method: 'GET', url: withLanguage(ADDRESS_SELECT_PAGE, 'en'), headers: { cookie } })

      expect(search('#addressPostcode').val()).toBeFalsy()
      expect(search('#addressBuilding').val()).toBeFalsy()
      expect(select.statusCode).toBe(statusCodes.redirect)
      expect(select.headers.location).toBe(withLanguage(ADDRESS_SEARCH_PAGE, 'en'))
    })

    test('Should clear the own storage address search once the registration is submitted', async () => {
      stubBackend(created())
      const cookie = await completeJourney(server)
      await server.inject({
        method: 'POST',
        url: withLanguage(OWN_STORAGE_ADDRESS_PAGE, 'en'),
        headers: { cookie },
        payload: { addressPostcode: 'LS1 1AA', addressBuilding: 'Lower Meadow Barn' }
      })

      await submit(cookie)
      const search = await revisitStep(server, { url: OWN_STORAGE_ADDRESS_PAGE, cookie })
      const select = await server.inject({
        method: 'GET',
        url: withLanguage(OWN_STORAGE_ADDRESS_SELECT_PAGE, 'en'),
        headers: { cookie }
      })

      expect(search('#addressPostcode').val()).toBeFalsy()
      expect(search('#addressBuilding').val()).toBeFalsy()
      expect(select.statusCode).toBe(statusCodes.redirect)
      expect(select.headers.location).toBe(withLanguage(OWN_STORAGE_ADDRESS_PAGE, 'en'))
    })

    test('Should not submit the same registration twice', async () => {
      const fetchSpy = stubBackend(created())
      const cookie = await completeJourney(server)

      await submit(cookie)
      const { headers } = await submit(cookie)

      expect(registerCalls(fetchSpy)).toHaveLength(1)
      expect(headers.location).toBe('/business-contact/en?change=true')
    })

    test('Should register a second business in the same session without the first reference', async () => {
      const fetchSpy = stubBackend(created())
      const cookie = await completeJourney(server)

      await submit(cookie)
      await completeJourney(server, cookie)
      await submit(cookie)

      const [, options] = registerCalls(fetchSpy).at(-1)

      expect(registerCalls(fetchSpy)).toHaveLength(2)
      expect(JSON.parse(options.body)).not.toHaveProperty('confirmation-reference')
      expect(JSON.parse(options.body)).not.toHaveProperty('confirmationReference')
    })
  })

  test('Should tell the browser not to store the page', async () => {
    const { headers } = await server.inject({ method: 'GET', url: '/check-answers/en' })

    expect(headers['cache-control']).toBe('no-store')
  })

  describe('Changing an answer', () => {
    const backLinkOf = (html) => load(html)('.govuk-back-link').attr('href')
    const formActionOf = (html) => load(html)('main form').attr('action')

    const visit = (url, cookie) =>
      server.inject({ method: 'GET', url: withLanguage(url, 'en'), headers: { cookie } })

    const submit = (url, cookie, payload) =>
      server.inject({ method: 'POST', url: withLanguage(url, 'en'), headers: { cookie }, payload })

    test('Should link each answer to its page in change mode', async () => {
      const cookie = await completeJourney(server)

      const { result } = await loadAnswers(cookie)

      expect(result).toEqual(expect.stringContaining('href="/business-name/en?change=true"'))
      expect(result).toEqual(expect.stringContaining('href="/business-contact/en?change=true"'))
      expect(result).not.toEqual(expect.stringContaining('href="/using-ppps/storing/en?change=true"'))
      expect(result).not.toEqual(expect.stringContaining('href="/using-ppps/quantity/en?change=true"'))
    })

    test('Should keep Welsh through Change and back to check answers', async () => {
      const cookie = await completeJourney(server)

      const answers = await server.inject({ method: 'GET', url: '/check-answers/cy', headers: { cookie } })
      const change = await server.inject({ method: 'GET', url: '/business-name/cy?change=true', headers: { cookie } })
      const { headers } = await server.inject({
        method: 'POST',
        url: '/business-name/cy?change=true',
        headers: { cookie },
        payload: { businessName: 'Crop Care Ltd' }
      })

      expect(answers.result).toEqual(expect.stringContaining('href="/business-name/cy?change=true"'))
      expect(backLinkOf(change.result)).toBe('/check-answers/cy')
      expect(formActionOf(change.result)).toBe('/business-name/cy?change=true')
      expect(headers.location).toBe('/check-answers/cy')
    })

    test('Should return to check answers with the amended value', async () => {
      const cookie = await completeJourney(server)

      const page = await visit('/business-name?change=true', cookie)
      const { statusCode, headers } = await submit('/business-name?change=true', cookie, {
        businessName: 'Crop Care Ltd'
      })
      const { result } = await loadAnswers(cookie)

      expect(formActionOf(page.result)).toBe('/business-name/en?change=true')
      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/check-answers/en')
      expect(result).toEqual(expect.stringContaining('Crop Care Ltd'))
      expect(result).not.toEqual(expect.stringContaining('Pesticides Ltd'))
    })

    test('Should link back to check answers without changing the answer', async () => {
      const cookie = await completeJourney(server)

      const page = await visit('/business-name?change=true', cookie)
      const { result } = await loadAnswers(cookie)

      expect(backLinkOf(page.result)).toBe('/check-answers/en')
      expect(result).toEqual(expect.stringContaining('Pesticides Ltd'))
    })

    test('Should keep returning to check answers after an invalid value', async () => {
      const cookie = await completeJourney(server)

      const invalid = await submit('/business-name?change=true', cookie, { businessName: '' })
      const valid = await submit('/business-name?change=true', cookie, {
        businessName: 'Crop Care Ltd'
      })

      expect(invalid.statusCode).toBe(statusCodes.ok)
      expect(invalid.result).toEqual(expect.stringContaining('Enter a business name'))
      expect(backLinkOf(invalid.result)).toBe('/check-answers/en')
      expect(formActionOf(invalid.result)).toBe('/business-name/en?change=true')
      expect(valid.headers.location).toBe('/check-answers/en')
    })

    test('Should ask the PPP questions in turn once using PPPs is ticked', async () => {
      const cookie = await completeJourney(server)

      const activities = await submit('/business-activities?change=true', cookie, {
        businessActivities: [USING]
      })
      const whoApplies = await submit('/using-ppps/who-applies?change=true', cookie, { whoApplies: 'self' })
      const sectors = await submit('/using-ppps/ppp-sectors?change=true', cookie, {
        professionalSectors: ['forestry'],
        professionalSectorsOther: ''
      })
      const storing = await submit('/using-ppps/storing?change=true', cookie, { storing: 'no' })
      const quantity = await submit('/using-ppps/quantity?change=true', cookie, {
        quantity: '30-59'
      })

      expect(activities.headers.location).toBe('/using-ppps/who-applies/en?change=true')
      expect(whoApplies.headers.location).toBe('/using-ppps/ppp-sectors/en?change=true')
      expect(sectors.headers.location).toBe('/using-ppps/storing/en?change=true')
      expect(storing.headers.location).toBe('/using-ppps/quantity/en?change=true')
      expect(quantity.headers.location).toBe('/check-answers/en')
    })

    test('Should return to check answers once the business activities are changed', async () => {
      const cookie = await completeJourney(server)

      const { headers } = await submit('/business-activities?change=true', cookie, {
        businessActivities: [SELLING]
      })

      expect(headers.location).toBe('/check-answers/en')
    })

    test('Should remove answers an amended answer makes irrelevant', async () => {
      const { cookie } = await completeUsingJourney()

      await submit('/using-ppps/ppp-sectors?change=true', cookie, {
        professionalSectors: ['horticulture'],
        professionalSectorsOther: ''
      })
      await submit('/using-ppps/horti-subsectors?change=true', cookie, {
        hortiSubsectors: ['ornamentals'],
        hortiSubsectorsOther: ''
      })
      await submit('/using-ppps/member-schemes?change=true', cookie, {
        memberSchemes: ['leaf'],
        memberSchemesOther: ''
      })
      const withSchemes = await loadAnswers(cookie)

      await submit('/using-ppps/ppp-sectors?change=true', cookie, {
        professionalSectors: ['forestry'],
        professionalSectorsOther: ''
      })
      const withoutSchemes = await loadAnswers(cookie)

      expect(withSchemes.result).toEqual(expect.stringContaining('Assurance schemes'))
      expect(withoutSchemes.result).not.toEqual(expect.stringContaining('Assurance schemes'))
    })

    test('Should remove storing products and the quantity once using PPPs is no longer ticked', async () => {
      const { cookie } = await completeUsingJourney()
      const withQuantity = await loadAnswers(cookie)

      await submit('/business-activities?change=true', cookie, {
        businessActivities: ['selling']
      })
      const withoutQuantity = await loadAnswers(cookie)

      expect(withQuantity.result).toEqual(expect.stringContaining('60 to 149 litres or kilograms'))
      expect(withoutQuantity.result).not.toEqual(expect.stringContaining('Storing products'))
      expect(withoutQuantity.result).not.toEqual(
        expect.stringContaining('Quantity of PPPs or adjuvants used in the last year')
      )
    })

    test('Should link back to the previous page when moving through the journey', async () => {
      const cookie = await completeJourney(server)

      const contact = await visit('/business-contact', cookie)
      const address = await visit('/business-address', cookie)
      const name = await visit('/business-name', cookie)
      const activities = await visit('/business-activities', cookie)

      expect(backLinkOf(activities.result)).toBe('/business-address/en')
      expect(backLinkOf(address.result)).toBe('/business-name/en')
      expect(backLinkOf(name.result)).toBe('/check-your-email/en')
      expect(backLinkOf(contact.result)).toBe('/start/en')
    })

    test('Should not show a back link on check answers', async () => {
      const cookie = await completeJourney(server)

      const { result } = await loadAnswers(cookie)

      expect(backLinkOf(result)).toBeUndefined()
    })

    test('Should continue to the next page when moving through the journey', async () => {
      const cookie = await completeJourney(server)

      const { headers } = await submit('/business-name', cookie, { businessName: 'Crop Care Ltd' })

      expect(headers.location).toBe('/business-address/en')
    })

    test('Should ask the business address and activities before check answers when only selling', async () => {
      const { cookie, locations } = await completeSellingJourney()

      const activities = await visit('/business-activities', cookie)
      const address = await visit('/business-address', cookie)

      expect(locations).toEqual([
        '/check-your-email',
        '/business-address',
        '/business-activities',
        '/check-answers'
      ])
      expect(locations).not.toContain('/sell/en')
      expect(backLinkOf(activities.result)).toBe('/business-address/en')
      expect(backLinkOf(address.result)).toBe('/business-name/en')
    })

    test('Should show the address and contact on check answers when only selling', async () => {
      const { cookie } = await completeSellingJourney()

      const page = load((await loadAnswers(cookie)).result)
      const rowKeys = page('.govuk-summary-list__row dt')
        .map((_index, element) => page(element).text().trim())
        .get()
      const main = page('main').text()

      expect(rowKeys).toEqual(expect.arrayContaining(['Main address', 'Name', 'Email', 'Telephone']))
      expect(main).toEqual(expect.stringContaining('Seller of amateur plant protection products'))
      expect(main).toEqual(expect.stringContaining('Lower Meadow Barn'))
      expect(main).toEqual(expect.stringContaining('Jo Bloggs'))
    })

    test('Should list the business details in the order they are asked', async () => {
      const { cookie } = await completeSellingJourney()

      const page = load((await loadAnswers(cookie)).result)
      const rowKeys = page('.govuk-summary-list')
        .first()
        .find('.govuk-summary-list__row dt')
        .map((_index, element) => page(element).text().trim())
        .get()

      expect(rowKeys).toEqual([
        'Name',
        'Email',
        'Telephone',
        'Business name',
        'Main address',
        'Business PPP activities'
      ])
    })

    test('Should keep the address and contact once an existing journey changes to only selling', async () => {
      const cookie = await completeJourney(server)

      const { headers } = await submit('/business-activities?change=true', cookie, {
        businessActivities: [SELLING]
      })
      const { result } = await loadAnswers(cookie)

      expect(headers.location).toBe('/check-answers/en')
      expect(result).toEqual(expect.stringContaining('Seller of amateur plant protection products'))
      expect(result).toEqual(expect.stringContaining('Lower Meadow Barn'))
      expect(result).toEqual(expect.stringContaining('Jo Bloggs'))
    })
  })
})
