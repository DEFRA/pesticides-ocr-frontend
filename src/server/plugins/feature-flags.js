import Boom from '@hapi/boom'

import { config } from '#/config/config.js'
import {
  ALL_FEATURES_ON_ENVIRONMENTS,
  FEATURE_FLAGS
} from '#/server/common/constants/feature-flags.js'
import { createFeatureFlagStore } from '#/server/common/helpers/feature-flags/feature-flag-store.js'
import { fetchFeatureFlags } from '#/server/common/helpers/feature-flags/feature-flags-client.js'
import { createLogger } from '#/server/common/helpers/logging/logger.js'

// Key used to gate pages behind a flag, either a whole route plugin (preferred,
// see withFeatureFlag in src/server/routes/routes.js):
//   withFeatureFlag(FEATURE_FLAGS.REGISTER_SEARCH, search)
// or a single route, which overrides its plugin's flag:
//   options: { plugins: { featureFlag: FEATURE_FLAGS.REGISTER_EXPORT } }
export const FEATURE_FLAG_ROUTE_OPTION = 'featureFlag'

const routeFlag = (route) =>
  route.settings.plugins?.[FEATURE_FLAG_ROUTE_OPTION] ??
  route.realm.pluginOptions?.[FEATURE_FLAG_ROUTE_OPTION]

// Gates every route of a route plugin behind a flag by registering it with
// `{ featureFlag }` plugin options, which the gate reads from the route's realm.
export const withFeatureFlag = (flag, routePlugin) => ({
  ...routePlugin,
  options: { ...routePlugin.options, [FEATURE_FLAG_ROUTE_OPTION]: flag }
})

function defaultStore() {
  return createFeatureFlagStore({
    names: Object.values(FEATURE_FLAGS),
    load: fetchFeatureFlags,
    ttlMs: config.get('featureFlags.cacheTtlSeconds') * 1000,
    logger: createLogger(),
    fallback: ALL_FEATURES_ON_ENVIRONMENTS.includes(config.get('cdpEnvironment'))
  })
}

// - decorates `request.featureFlags` (isEnabled / all) for handlers; the
//   Nunjucks context exposes `featureFlags` to templates;
// - 404s a page gated by a disabled flag. Runs onPreAuth, before sign-in, so a
//   disabled case-officer page never redirects to Entra;
// - loads the flags once before the server starts and fails start-up if any
//   route references an undeclared flag.
export const featureFlags = {
  plugin: {
    name: 'feature-flags',
    register(server, options = {}) {
      const store = options.store ?? defaultStore()

      server.decorate('request', 'featureFlags', () => store.snapshot(), {
        apply: true
      })

      server.ext('onPreStart', async () => {
        const flags = store.snapshot()
        for (const route of server.table()) {
          const name = routeFlag(route)
          if (name !== undefined) {
            flags.assertKnown(name)
          }
        }
        await store.refresh()
      })

      server.ext('onPreAuth', (request, h) => {
        const name = routeFlag(request.route)
        if (name !== undefined && !request.featureFlags.isEnabled(name)) {
          throw Boom.notFound()
        }
        return h.continue
      })
    }
  }
}
