// Reads the resolved feature flags from pesticides-ocr-backend.
//
// WIRE-FORMAT CONTRACT: GET /feature-flags -> 200
//   { "featureFlags": { "<flagName>": <boolean>, ... } }
// served by pesticides-ocr-backend src/routes/feature-flags/feature-flags.js.
// Keep the two in sync.

import { config } from '#/config/config.js'

export const FEATURE_FLAGS_PATH = '/feature-flags'
const REQUEST_TIMEOUT_MS = 2000

export function parseFeatureFlagsResponse(body) {
  const flags = body?.featureFlags
  const isFlagMap =
    flags !== null &&
    typeof flags === 'object' &&
    !Array.isArray(flags) &&
    Object.values(flags).every((value) => typeof value === 'boolean')

  if (!isFlagMap) {
    throw new Error(
      `OCR backend ${FEATURE_FLAGS_PATH} returned an unexpected body`
    )
  }
  return { ...flags }
}

export async function fetchFeatureFlags() {
  const base = config.get('ocrBackend.url')
  if (!base) {
    return null
  }

  const response = await fetch(new URL(FEATURE_FLAGS_PATH, base), {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  })
  if (!response.ok) {
    throw new Error(
      `OCR backend ${FEATURE_FLAGS_PATH} returned ${response.status}`
    )
  }
  return parseFeatureFlagsResponse(await response.json())
}
