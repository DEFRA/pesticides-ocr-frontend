import { requireAuthorised } from '@defra/hapi-oidc-auth'

import { searchController, exportController } from './controller.js'
import { app, cache, validate, validateExport } from './options.js'
import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'

// Enforcement-officer / admin search of the register (EQ-227, EQ-402), and the
// per-registration CSV export. Both sit behind the case-officer Entra auth
// (requireAuthorised → role case_officer).
export const search = {
  plugin: {
    name: 'search',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: '/search',
          ...searchController,
          options: {
            app,
            cache,
            validate,
            pre: [{ method: requireAuthorised }]
          }
        },
        {
          method: 'GET',
          path: '/search/export',
          ...exportController,
          options: {
            app,
            cache,
            validate: validateExport,
            // Export needs its own flag on top of the search flag set in routes.js.
            plugins: { featureFlag: FEATURE_FLAGS.REGISTER_EXPORT },
            pre: [{ method: requireAuthorised }]
          }
        }
      ])
    }
  }
}
