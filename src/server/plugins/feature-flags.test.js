import { describe, test, expect, vi, afterEach } from 'vitest'
import hapi from '@hapi/hapi'
import Boom from '@hapi/boom'

import { config } from '#/config/config.js'
import { featureFlags } from './feature-flags.js'
import { createFeatureFlagStore } from '#/server/common/helpers/feature-flags/feature-flag-store.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

const ok = (_request, h) => h.response('ok')

const gatedPage = {
  method: 'GET',
  path: '/new-thing',
  options: { plugins: { featureFlag: 'newThing' } },
  handler: ok
}

function storeWith(values) {
  return createFeatureFlagStore({
    names: ['newThing'],
    load: vi.fn().mockResolvedValue(values),
    ttlMs: 60_000,
    logger: { warn: vi.fn() }
  })
}

async function createTestServer(values, routes) {
  const server = hapi.server()
  await server.register({
    plugin: featureFlags.plugin,
    options: { store: storeWith(values) }
  })
  // Stands in for Entra sign-in: always rejects, so we can tell whether the
  // flag check runs before authentication.
  server.auth.scheme('always-401', () => ({
    authenticate: () => {
      throw Boom.unauthorized()
    }
  }))
  server.auth.strategy('always-401', 'always-401')
  server.route(routes)
  await server.initialize()
  return server
}

describe('feature-flags plugin', () => {
  let server

  afterEach(async () => {
    await server?.stop({ timeout: 0 })
    server = null
  })

  test('loads the flags before start-up and serves a page whose flag is on', async () => {
    server = await createTestServer({ newThing: true }, [gatedPage])
    const { statusCode } = await server.inject('/new-thing')
    expect(statusCode).toBe(statusCodes.ok)
  })

  test('404s a page whose flag is off', async () => {
    server = await createTestServer({ newThing: false }, [gatedPage])
    const { statusCode } = await server.inject('/new-thing')
    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('404s a disabled signed-in page before sign-in is attempted', async () => {
    server = await createTestServer({ newThing: false }, [
      {
        ...gatedPage,
        options: { ...gatedPage.options, auth: 'always-401' }
      }
    ])
    const { statusCode } = await server.inject('/new-thing')
    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('leaves pages without a flag untouched', async () => {
    server = await createTestServer({ newThing: false }, [
      { method: 'GET', path: '/open', handler: ok }
    ])
    const { statusCode } = await server.inject('/open')
    expect(statusCode).toBe(statusCodes.ok)
  })

  test('exposes the flags to handlers via request.featureFlags', async () => {
    server = await createTestServer({ newThing: true }, [
      {
        method: 'GET',
        path: '/branch',
        handler: (request, h) => h.response(request.featureFlags.all())
      }
    ])
    const { result } = await server.inject('/branch')
    expect(result).toEqual({ newThing: true })
  })

  test('starts when the first load fails, 404s gated pages, and recovers on retry', async () => {
    let clock = 0
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('backend down'))
      .mockResolvedValue({ newThing: true })
    const store = createFeatureFlagStore({
      names: ['newThing'],
      load,
      ttlMs: 60_000,
      retryMs: 5000,
      logger: { warn: vi.fn(), error: vi.fn() },
      now: () => clock
    })
    server = hapi.server()
    await server.register({ plugin: featureFlags.plugin, options: { store } })
    server.route(gatedPage)
    await server.initialize()

    expect((await server.inject('/new-thing')).statusCode).toBe(
      statusCodes.notFound
    )

    clock = 5000
    await server.inject('/new-thing')
    await store.refresh()
    expect((await server.inject('/new-thing')).statusCode).toBe(
      statusCodes.ok
    )
  })

  test('fails start-up when a route references an undeclared flag', async () => {
    server = hapi.server()
    await server.register({
      plugin: featureFlags.plugin,
      options: { store: storeWith({ newThing: true }) }
    })
    server.route({ ...gatedPage, options: { plugins: { featureFlag: 'typo' } } })
    await expect(server.initialize()).rejects.toThrow(
      'Unknown feature flag "typo"'
    )
  })
})

describe('feature-flags plugin default store', () => {
  const original = {
    cdpEnvironment: config.get('cdpEnvironment'),
    url: config.get('ocrBackend.url')
  }

  afterEach(() => {
    config.set('cdpEnvironment', original.cdpEnvironment)
    config.set('ocrBackend.url', original.url)
  })

  async function flagsOn(cdpEnvironment) {
    config.set('cdpEnvironment', cdpEnvironment)
    config.set('ocrBackend.url', '')
    const server = hapi.server()
    await server.register(featureFlags)
    server.route({
      method: 'GET',
      path: '/flags',
      handler: (request, h) => h.response(request.featureFlags.all())
    })
    await server.initialize()
    const { result } = await server.inject('/flags')
    await server.stop({ timeout: 0 })
    return result
  }

  test.each(['dev', 'local'])(
    'makes every feature available on %s, even without the backend',
    async (environment) => {
      expect(Object.values(await flagsOn(environment))).not.toContain(false)
    }
  )

  test('keeps features off elsewhere without the backend', async () => {
    expect(Object.values(await flagsOn('test'))).not.toContain(true)
  })
})
