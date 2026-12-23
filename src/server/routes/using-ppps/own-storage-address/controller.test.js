import { createServer } from '#/server/server.js'
import { answerStep, revisitStep } from '#/test-helpers/journey-helpers.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { withLanguage } from '#/server/common/helpers/language-path.js'
import { getSessionCookie } from '#/test-helpers/session-helpers.js'

// The real lookup finds nothing, so these tests use made-up addresses.
vi.mock('#/server/common/helpers/address-service.js', async () => {
  const { findTestAddresses } = await import('#/test-helpers/address-service-helpers.js')

  return { findAddresses: vi.fn(findTestAddresses) }
})

const heading = 'What is the location where you store PPPs?'
const searchUrl = '/using-ppps/own-storage-address'
const selectUrl = '/using-ppps/own-storage-address/select'
const manualUrl = '/using-ppps/own-storage-address/manual'

// Pages are asked for, and redirect, in English.
const en = (path) => withLanguage(path, 'en')

describe('#ownStorageAddress', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  const post = (url, payload, cookie) =>
    server.inject({ method: 'POST', url: en(url), payload, headers: { cookie } })

  const search = async (payload) => {
    const cookie = await getSessionCookie(server, searchUrl)
    await post(searchUrl, payload, cookie)

    return cookie
  }

  const checkAnswersText = async (cookie) =>
    (await revisitStep(server, { url: '/check-answers/en', cookie }))('main').text()

  describe('Search', () => {
    test('Should ask the question, as the title and heading', async () => {
      const { result } = await server.inject({ method: 'GET', url: en(searchUrl) })
      const page = await revisitStep(server, { url: en(searchUrl) })

      expect(result).toEqual(expect.stringContaining(`${heading} |`))
      expect(page('h1').text().trim()).toBe(heading)
      expect(page('label[for="addressPostcode"]').text().trim()).toBe('Postcode')
      expect(page('button[type="submit"]').text().trim()).toBe('Find an address')
    })

    test('Should offer to enter the address manually', async () => {
      const page = await revisitStep(server, { url: en(`${searchUrl}?change=true`) })

      expect(page('a:contains("enter an address manually")').attr('href')).toBe(
        en(`${manualUrl}?change=true`)
      )
    })

    test('Should go to the results, keeping change mode', async () => {
      const cookie = await getSessionCookie(server, searchUrl)

      const { statusCode, headers } = await post(
        en(`${searchUrl}?change=true`),
        { addressPostcode: 'AA3 1AB' },
        cookie
      )

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe(en(`${selectUrl}?change=true`))
    })

    test('Should show an error for a postcode that is not real', async () => {
      const { result, statusCode } = await server.inject({
        method: 'POST',
        url: en(searchUrl),
        payload: { addressPostcode: 'not a postcode' }
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(expect.stringContaining('Enter a real postcode'))
      expect(result).toEqual(expect.stringContaining(heading))
    })

    test('Should keep its search apart from the business address search', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB', addressBuilding: 'Highfield' })

      const business = await revisitStep(server, { url: '/business-address/en', cookie })

      expect(business('#addressPostcode').val()).toBeFalsy()
    })

    test('Should keep the search out of the answers sent to the backend', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB' })

      expect(await checkAnswersText(cookie)).not.toEqual(expect.stringContaining('AA3 1AB'))
    })
  })

  describe('Select', () => {
    test('Should list the addresses found in a dropdown under the question', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB' })

      const page = await revisitStep(server, { url: en(selectUrl), cookie })

      expect(page('h1').text().trim()).toBe(heading)
      expect(page('select#address option').first().text().trim()).toBe('4 addresses found')
      expect(page('.govuk-back-link').attr('href')).toBe(en(searchUrl))
    })

    test('Should ask to confirm the only address found, with a manual entry link', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB', addressBuilding: 'Highfield' })

      const page = await revisitStep(server, { url: en(selectUrl), cookie })

      expect(page('#address-found').text()).toEqual(expect.stringContaining('Highfield Farm'))
      expect(page('button[type="submit"]').text().trim()).toBe('Use this address')
      expect(page('a:contains("enter an address manually")').attr('href')).toBe(en(manualUrl))
    })

    test('Should say when no address was found, offering to enter one manually', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB', addressBuilding: 'Nowhere' })

      const page = await revisitStep(server, { url: en(selectUrl), cookie })

      expect(page('h1').text().trim()).toBe('No address found')
      expect(page('a:contains("Search again")').attr('href')).toBe(en(searchUrl))
      expect(page('a:contains("enter an address manually")').attr('href')).toBe(en(manualUrl))
    })

    test('Should send someone who has not searched to the search', async () => {
      const { headers } = await server.inject({ method: 'GET', url: en(selectUrl) })

      expect(headers.location).toBe(en(searchUrl))
    })

    test('Should save the chosen address under usingPPPs and go on to the list of storage addresses', async () => {
      const cookie = await search({ addressPostcode: 'aa31ab' })

      const { statusCode, headers } = await post(selectUrl, { address: '1' }, cookie)

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/using-ppps/storage-addresses/en')
      expect(await checkAnswersText(cookie)).toEqual(expect.stringContaining('Highfield Farm'))
    })

    test('Should not keep the search once an address is chosen', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB' })
      await post(selectUrl, { address: '2' }, cookie)

      const { headers } = await server.inject({ method: 'GET', url: en(selectUrl), headers: { cookie } })

      expect(headers.location).toBe(en(searchUrl))
    })

    test('Should add each address chosen to the list rather than replacing the last one', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB' })
      await post(selectUrl, { address: '2' }, cookie)
      await post(searchUrl, { addressPostcode: 'AA3 1AB' }, cookie)
      await post(selectUrl, { address: '1' }, cookie)

      const page = await revisitStep(server, { url: '/using-ppps/storage-addresses/en', cookie })

      expect(page('.govuk-summary-card')).toHaveLength(2)
    })

    test('Should show an error when no address is chosen', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB' })

      const { result, statusCode } = await post(selectUrl, { address: '' }, cookie)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(expect.stringContaining('Select an address'))
    })
  })

  describe('Manual entry', () => {
    const address = {
      addressLine1: '1 Barn Lane',
      addressLine2: '',
      addressTown: 'York',
      addressPostcode: 'YO1 7HH',
      addressRegion: 'england'
    }

    test('Should ask the question, with the address fields', async () => {
      const page = await revisitStep(server, { url: en(manualUrl) })

      expect(page('h1').text().trim()).toBe(heading)
      expect(page('h1 + p').text().trim()).toBe('This is the address most relevant to the PPP you store.')
      expect(page('title').text()).toEqual(expect.stringContaining(`${heading} |`))
      expect(page('input[name="addressRegion"]')).toHaveLength(3)
      expect(page('.govuk-back-link').attr('href')).toBe(en(searchUrl))
      expect(page('main').text()).not.toEqual(expect.stringContaining('outside of Great Britain'))
    })

    test('Should save the address under usingPPPs and go on to the list of storage addresses', async () => {
      const cookie = await getSessionCookie(server, manualUrl)

      const { headers } = await post(manualUrl, address, cookie)
      const page = await revisitStep(server, { url: en(`${manualUrl}?address=1`), cookie })

      expect(headers.location).toBe('/using-ppps/storage-addresses/en')
      expect(page('#addressLine1').val()).toBe('1 Barn Lane')
      expect(page('input[name="addressRegion"]:checked').val()).toBe('england')
    })

    test('Should not keep a search once the address is entered by hand', async () => {
      const cookie = await search({ addressPostcode: 'AA3 1AB' })

      await post(manualUrl, address, cookie)
      const { headers } = await server.inject({ method: 'GET', url: en(selectUrl), headers: { cookie } })

      expect(headers.location).toBe(en(searchUrl))
    })

    test('Should show the GOV.UK message for a missing first line', async () => {
      const { result, statusCode } = await server.inject({
        method: 'POST',
        url: en(manualUrl),
        payload: { ...address, addressLine1: '' }
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining('Enter address line 1, typically the building and street')
      )
    })
  })

  test('Should tell the browser not to store any of the pages', async () => {
    const cookie = await answerStep(server, { url: en(searchUrl), payload: { addressPostcode: 'AA3 1AB' } })

    for (const url of [searchUrl, selectUrl, manualUrl]) {
      const { headers } = await server.inject({ method: 'GET', url: en(url), headers: { cookie } })

      expect(headers['cache-control']).toBe('no-store')
    }
  })
})
