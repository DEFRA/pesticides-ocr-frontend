import { describe, test, expect, vi, beforeEach } from 'vitest'

import { createFeatureFlagStore } from './feature-flag-store.js'

const TTL_MS = 60_000

describe('createFeatureFlagStore', () => {
  let clock
  let logger
  let load

  const createStore = (options = {}) =>
    createFeatureFlagStore({
      names: ['newThing', 'otherThing'],
      load,
      ttlMs: TTL_MS,
      logger,
      now: () => clock,
      ...options
    })

  beforeEach(() => {
    clock = 0
    logger = { warn: vi.fn(), error: vi.fn() }
    load = vi.fn().mockResolvedValue({ newThing: true, otherThing: false })
  })

  test('has every flag off before the first load (fails closed)', () => {
    load.mockReturnValue(new Promise(() => {}))
    expect(createStore().snapshot().all()).toEqual({
      newThing: false,
      otherThing: false
    })
  })

  test('serves the loaded values', async () => {
    const store = createStore()
    await store.refresh()
    expect(store.snapshot().isEnabled('newThing')).toBe(true)
    expect(store.snapshot().isEnabled('otherThing')).toBe(false)
  })

  test('exposes only the flags the frontend declares', async () => {
    load.mockResolvedValue({ newThing: true, backendOnly: true })
    const store = createStore()
    await store.refresh()
    expect(store.snapshot().all()).toEqual({
      newThing: true,
      otherThing: false
    })
  })

  test('treats a declared flag the backend lacks as off, and warns', async () => {
    load.mockResolvedValue({ newThing: true })
    const store = createStore()
    await store.refresh()
    expect(store.snapshot().isEnabled('otherThing')).toBe(false)
    expect(logger.warn).toHaveBeenCalledWith(
      'Feature flags not declared by the OCR backend, treated as off: otherThing'
    )
  })

  test('has every flag off, without warning, when no backend is configured', async () => {
    load.mockResolvedValue(null)
    const store = createStore()
    await store.refresh()
    expect(store.snapshot().all()).toEqual({
      newThing: false,
      otherThing: false
    })
    expect(logger.warn).not.toHaveBeenCalled()
  })

  test('keeps the last known values when a refresh fails', async () => {
    const store = createStore()
    await store.refresh()
    load.mockRejectedValue(new Error('backend down'))
    await store.refresh()
    expect(store.snapshot().isEnabled('newThing')).toBe(true)
    expect(logger.warn).toHaveBeenCalledWith(
      'Could not load feature flags from the OCR backend, keeping the last known values: backend down'
    )
  })

  test('retries soon after a failed first load, logging it at error', async () => {
    load.mockRejectedValueOnce(new Error('backend down'))
    const store = createStore()
    await store.refresh()
    expect(logger.error).toHaveBeenCalledWith(
      'Could not load feature flags from the OCR backend, gated features are unavailable until it responds: backend down'
    )

    clock = 4_999
    store.snapshot()
    expect(load).toHaveBeenCalledTimes(1)

    clock = 5_000
    store.snapshot()
    expect(load).toHaveBeenCalledTimes(2)
    await store.refresh()
    expect(store.snapshot().isEnabled('newThing')).toBe(true)
  })

  test('refreshes in the background only once the values are older than the TTL', async () => {
    const store = createStore()
    await store.refresh()

    clock = TTL_MS - 1
    store.snapshot()
    expect(load).toHaveBeenCalledTimes(1)

    clock = TTL_MS
    load.mockResolvedValue({ newThing: false, otherThing: true })
    store.snapshot()
    store.snapshot()
    expect(load).toHaveBeenCalledTimes(2)

    await store.refresh()
    expect(store.snapshot().all()).toEqual({
      newThing: false,
      otherThing: true
    })
  })

  test('throws for an undeclared flag rather than reading it as off', () => {
    expect(() => createStore().snapshot().isEnabled('typo')).toThrow(
      'Unknown feature flag "typo"'
    )
  })

  describe('on an all-features-on environment (fallback on)', () => {
    test('has every flag on before the first load', () => {
      load.mockReturnValue(new Promise(() => {}))
      expect(createStore({ fallback: true }).snapshot().all()).toEqual({
        newThing: true,
        otherThing: true
      })
    })

    test('treats a flag the backend lacks as on, but uses the values it returns', async () => {
      load.mockResolvedValue({ newThing: false })
      const store = createStore({ fallback: true })
      await store.refresh()
      expect(store.snapshot().all()).toEqual({
        newThing: false,
        otherThing: true
      })
      expect(logger.warn).toHaveBeenCalledWith(
        'Feature flags not declared by the OCR backend, treated as on: otherThing'
      )
    })
  })
})
