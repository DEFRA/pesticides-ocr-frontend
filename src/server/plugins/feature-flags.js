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
// or a single route, which needs its own flag as well as its plugin's:
//   options: { plugins: { featureFlag: FEATURE_FLAGS.REGISTER_EXPORT } }
export const FEATURE_FLAG_ROUTE_OPTION = 'featureFlag'

// Every flag a route needs: its plugin's and its own, all of which must be on.
const routeFlags = (route) =>
  [
    route.realm.pluginOptions?.[FEATURE_FLAG_ROUTE_OPTION],
    route.settings.plugins?.[FEATURE_FLAG_ROUTE_OPTION]
  ].filter((name) => name !== undefined)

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
// - 404s a page gated by a disabled flag (or by any disabled one of several). Runs onPreAuth, before sign-in, so a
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
          for (const name of routeFlags(route)) {
            flags.assertKnown(name)
          }
        }
        await store.refresh()
      })

      server.ext('onPreAuth', (request, h) => {
        const { isEnabled } = request.featureFlags
        if (!routeFlags(request.route).every((name) => isEnabled(name))) {
          throw Boom.notFound()
        }
        return h.continue
      })
    }
  }
}
