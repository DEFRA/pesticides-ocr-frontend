import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'
import { getJourneyToken, TOKEN_HEADER } from './journey-beacon.js'
import { createLogger } from './logging/logger.js'
import { backendBaseUrl } from './ocr-backend-client.js'

const logger = createLogger()

async function searchBackend(request, { postcode, building }) {
  const token = getJourneyToken(request)
  if (!token) {
    throw new Error('Address search needs JOURNEY_TOKEN_SECRET which is not configured')
  }

  const url = new URL('/addresses', backendBaseUrl())
  url.searchParams.set('postcode', postcode)
  if (building) {
    url.searchParams.set('building', building)
  }

  const response = await fetch(url, {
    headers: { accept: 'application/json', [TOKEN_HEADER]: token }
  })
  if (!response.ok) {
    throw new Error(`OCR backend GET /addresses returned ${response.status}`)
  }

  const { addresses } = await response.json()
  if (!Array.isArray(addresses)) {
    throw new Error('OCR backend GET /addresses returned nothing')
  }
  return addresses
}

export async function findAddresses(search, request) {
  if (!request?.featureFlags?.isEnabled(FEATURE_FLAGS.ADDRESS_SERVICE)) {
    return []
  }

  try {
    return await searchBackend(request, search)
  } catch (error) {
    logger.error(error, 'Address search failed')
    return []
  }
}
