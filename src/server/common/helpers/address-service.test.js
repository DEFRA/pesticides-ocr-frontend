import { createHmac } from 'node:crypto'
import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'
import { createLogger } from './logging/logger.js'
import { findAddresses } from './address-service.js'

const BACKEND_URL = 'https://ocr-backend.test'
const SECRET = 'shared-secret'
const JOURNEY_TOKEN = `nonce-1.${createHmac('sha256', SECRET).update('nonce-1').digest('hex')}`

const ADDRESS = {
  addressLine1: '1 Example Street',
  addressTown: 'Exampletown',
  addressPostcode: 'AA1 1AA',
  addressRegion: 'england'
}

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })

const requestWith = ({ addressService = true } = {}) => {
  const store = { journeyToken: JOURNEY_TOKEN }
  return {
    featureFlags: {
      isEnabled: (flag) => flag === FEATURE_FLAGS.ADDRESS_SERVICE && addressService
    },
    yar: {
      get: (key) => store[key],
      set: (key, value) => {
        store[key] = value
      }
    }
  }
}

describe('#findAddresses', () => {
  const fetch = vi.fn()
  const originalUrl = config.get('ocrBackend.url')
  const originalSecret = config.get('journeyToken.secret')
  let error

  beforeEach(() => {
    vi.stubGlobal('fetch', fetch)
    fetch.mockReset().mockResolvedValue(json(statusCodes.ok, { addresses: [ADDRESS] }))
    config.set('ocrBackend.url', BACKEND_URL)
    config.set('journeyToken.secret', SECRET)
    error = vi.spyOn(createLogger(), 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    config.set('ocrBackend.url', originalUrl)
    config.set('journeyToken.secret', originalSecret)
  })

  test('Should find the addresses from the backend for the postcode and building', async () => {
    const addresses = await findAddresses({ postcode: 'AA1 1AA', building: '1' }, requestWith())

    expect(addresses).toEqual([ADDRESS])
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, options] = fetch.mock.calls[0]
    expect(url.href).toBe(`${BACKEND_URL}/addresses?postcode=AA1+1AA&building=1`)
    expect(options.headers).toEqual({
      accept: 'application/json',
      'x-journey-token': JOURNEY_TOKEN
    })
  })

  test('Should leave the building out of the search when none was given', async () => {
    await findAddresses({ postcode: 'AA1 1AA', building: '' }, requestWith())

    expect(fetch.mock.calls[0][0].searchParams.has('building')).toBe(false)
  })

  test.each([
    ['the addressService flag is off', () => requestWith({ addressService: false })],
    ['there is no request', () => undefined]
  ])('Should find no addresses without asking the backend when %s', async (_name, request) => {
    expect(await findAddresses({ postcode: 'AA1 1AA' }, request())).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
  })

  test.each([
    ['returns an error', () => fetch.mockResolvedValue(json(statusCodes.badGateway, { code: 'ADDRESS_SEARCH_FAILED' }))],
    ['cannot be reached', () => fetch.mockRejectedValue(new TypeError('fetch failed'))],
    ['returns no list of addresses', () => fetch.mockResolvedValue(json(statusCodes.ok, { addresses: 'none' }))],
    [
      'returns a body that is not JSON',
      () => fetch.mockResolvedValue(new Response('<html>', { status: statusCodes.ok }))
    ]
  ])('Should find no addresses, and log why, when the backend %s', async (_name, arrange) => {
    arrange()

    expect(await findAddresses({ postcode: 'AA1 1AA' }, requestWith())).toEqual([])
    expect(error).toHaveBeenCalledWith(expect.any(Error), 'Address search failed')
  })

  test.each([
    ['no journey token secret', () => config.set('journeyToken.secret', '')],
    ['no backend URL', () => config.set('ocrBackend.url', '')]
  ])('Should find no addresses, and log why, with %s set', async (_name, arrange) => {
    arrange()

    expect(await findAddresses({ postcode: 'AA1 1AA' }, requestWith())).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith(expect.any(Error), 'Address search failed')
  })

  test('Should not log the postcode when the search fails', async () => {
    fetch.mockResolvedValue(json(statusCodes.badGateway, {}))

    await findAddresses({ postcode: 'ZZ9 9ZZ' }, requestWith())

    expect(error.mock.calls[0][0].message).not.toContain('ZZ9')
  })
})
