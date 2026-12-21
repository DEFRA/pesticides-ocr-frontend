import { isAuthenticated } from '@defra/hapi-oidc-auth'

import { config } from '#/config/config.js'
import {
  hasStaffActions,
  storeStaffActions
} from '#/server/common/helpers/staff-actions.js'

export const staffActions = {
  plugin: {
    name: 'staff-actions',
    register(server) {
      const signInCallbackPath = config.get('entra.redirectPath')

      server.ext('onPostAuth', async (request, h) => {
        if (
          request.route.path !== signInCallbackPath &&
          request.yar?.id &&
          isAuthenticated(request) &&
          !hasStaffActions(request)
        ) {
          await storeStaffActions(request)
        }
        return h.continue
      })

      server.ext('onPostHandler', async (request, h) => {
        if (
          request.route.path === signInCallbackPath &&
          isAuthenticated(request)
        ) {
          await storeStaffActions(request)
        }
        return h.continue
      })
    }
  }
}
