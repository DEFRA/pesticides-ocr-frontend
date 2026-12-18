import { isAuthenticated } from '@defra/hapi-oidc-auth'

import { storeStaffActions } from '#/server/common/helpers/staff-actions.js'

const SIGN_IN_CALLBACK_PATH = '/auth/entra/callback'

export const staffActions = {
  plugin: {
    name: 'staff-actions',
    register(server) {
      server.ext('onPostHandler', async (request, h) => {
        if (
          request.route.path === SIGN_IN_CALLBACK_PATH &&
          isAuthenticated(request)
        ) {
          await storeStaffActions(request)
        }
        return h.continue
      })
    }
  }
}
