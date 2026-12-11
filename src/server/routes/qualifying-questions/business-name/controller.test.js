import { createServer } from '#/server/server.js'
import { answerStep, revisitStep } from '#/test-helpers/journey-helpers.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { injectWithSession } from '#/test-helpers/session-helpers.js'
import { SELLING, USING } from '#/server/routes/qualifying-questions/business-activities/items.js'

describe('#businessNameController', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  describe('GET /business-name', () => {
    test('Should return view', async () => {
      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: '/business-name/en'
      })

      expect(result).toEqual(expect.stringContaining('Business Name |'))
      expect(statusCode).toBe(statusCodes.ok)
    })

    test('Should ask for the business or organisation name', async () => {
      const page = await revisitStep(server, { url: '/business-name/en' })

      expect(page('h1').text()).toBe('What is your business or organisation name?')
      expect(page('label[for="businessName"]').text().trim()).toBe(
        'Enter your business or organisation name'
      )
    })
  })

  describe('POST /business-name', () => {
    test('Should redirect to business address page', async () => {
      const { statusCode, headers } = await injectWithSession(server, {
        method: 'POST',
        url: '/business-name/en',
        payload: { businessName: 'Pesticides Ltd' }
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-address/en')
    })

    test('Should redirect to business address when only selling PPPs', async () => {
      const cookie = await answerStep(server, {
        url: '/business-activities/en',
        payload: { businessActivities: [SELLING] }
      })

      const { statusCode, headers } = await server.inject({
        method: 'POST',
        url: '/business-name/en',
        payload: { businessName: 'Pesticides Ltd' },
        headers: { cookie }
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-address/en')
    })

    test('Should redirect to business address when selling alongside other activities', async () => {
      const cookie = await answerStep(server, {
        url: '/business-activities/en',
        payload: { businessActivities: [SELLING, USING] }
      })

      const { statusCode, headers } = await server.inject({
        method: 'POST',
        url: '/business-name/en',
        payload: { businessName: 'Pesticides Ltd' },
        headers: { cookie }
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-address/en')
    })

    test('Should return view with error message', async () => {
      const { result, statusCode } = await server.inject({
        method: 'POST',
        url: '/business-name/en',
        payload: { businessName: '' }
      })

      expect(result).toEqual(expect.stringContaining('Enter a business name'))
      expect(statusCode).toBe(statusCodes.ok)
    })

    test('Should show the enter message when the business name is only spaces', async () => {
      const { result, statusCode } = await server.inject({
        method: 'POST',
        url: '/business-name/en',
        payload: { businessName: '   ' }
      })

      expect(result).toEqual(expect.stringContaining('Enter a business name'))
      expect(statusCode).toBe(statusCodes.ok)
    })

    test('Should show an error when the business name is over 200 characters', async () => {
      const { result, statusCode } = await server.inject({
        method: 'POST',
        url: '/business-name/en',
        payload: { businessName: 'a'.repeat(201) }
      })

      expect(result).toEqual(
        expect.stringContaining('Business or organisation name must be 200 characters or less')
      )
      expect(statusCode).toBe(statusCodes.ok)
    })

    test('Should accept a business name of exactly 200 characters', async () => {
      const { statusCode, headers } = await injectWithSession(server, {
        method: 'POST',
        url: '/business-name/en',
        payload: { businessName: 'a'.repeat(200) }
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-address/en')
    })
  })

  describe('Pre-populating from the session', () => {
    const url = '/business-name/en'

    test('Should populate the business name held in the session', async () => {
      const cookie = await answerStep(server, { url, payload: { businessName: 'Pesticides Ltd' } })

      const page = await revisitStep(server, { url, cookie })

      expect(page('#businessName').val()).toBe('Pesticides Ltd')
    })

    test('Should render the business name empty when none is held in the session', async () => {
      const page = await revisitStep(server, { url })

      expect(page('#businessName').val()).toBeFalsy()
    })

    test('Should save an amended business name', async () => {
      const cookie = await answerStep(server, { url, payload: { businessName: 'Pesticides Ltd' } })

      const { statusCode, headers } = await server.inject({
        method: 'POST',
        url,
        payload: { businessName: 'Crop Care Ltd' },
        headers: { cookie }
      })
      const page = await revisitStep(server, { url, cookie })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/business-address/en')
      expect(page('#businessName').val()).toBe('Crop Care Ltd')
    })

    test('Should not store the page re-rendered after a validation error', async () => {
      const { headers } = await server.inject({
        method: 'POST',
        url,
        payload: { businessName: '' }
      })

      expect(headers['cache-control']).toBe('no-store')
    })

    test('Should tell the browser not to store the page', async () => {
      const { headers } = await server.inject({ method: 'GET', url })

      expect(headers['cache-control']).toBe('no-store')
    })
  })
})
