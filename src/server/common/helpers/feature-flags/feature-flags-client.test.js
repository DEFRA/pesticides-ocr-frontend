import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'

import { config } from '#/config/config.js'
import {
  fetchFeatureFlags,
  parseFeatureFlagsResponse
} from './feature-flags-client.js'

const BACKEND_URL = 'http://ocr-backend.test'

describe('parseFeatureFlagsResponse', () => {
  test('accepts the backend response shape', () => {
    expect(
      parseFeatureFlagsResponse({
        featureFlags: { exampleFeature: true, otherFeature: false }
      })
    ).toEqual({ exampleFeature: true, otherFeature: false })
  })

  test.each([
    ['no body', undefined],
    ['no featureFlags key', { flags: {} }],
    ['an array', { featureFlags: [] }],
    ['a non-boolean value', { featureFlags: { exampleFeature: 'true' } }]
  ])('rejects %s', (_label, body) => {
    expect(() => parseFeatureFlagsResponse(body)).toThrow(
      'OCR backend /feature-flags returned an unexpected body'
    )
  })
})

describe('fetchFeatureFlags', () => {
  const originalUrl = config.get('ocrBackend.url')
  let fetch

  beforeEach(() => {
    fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    config.set('ocrBackend.url', BACKEND_URL)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    config.set('ocrBackend.url', originalUrl)
  })

  test('returns null without calling out when no backend URL is configured', async () => {
    config.set('ocrBackend.url', '')
    await expect(fetchFeatureFlags()).resolves.toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  test('reads the flags from the backend GET /feature-flags', async () => {
    fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ featureFlags: { exampleFeature: true } })
    })

    await expect(fetchFeatureFlags()).resolves.toEqual({
      exampleFeature: true
    })
    expect(fetch).toHaveBeenCalledWith(
      new URL('/feature-flags', BACKEND_URL),
      expect.objectContaining({ headers: { accept: 'application/json' } })
    )
  })

  test('throws on a non-2xx answer', async () => {
    fetch.mockResolvedValue({ ok: false, status: 503 })
    await expect(fetchFeatureFlags()).rejects.toThrow(
      'OCR backend /feature-flags returned 503'
    )
  })
})
