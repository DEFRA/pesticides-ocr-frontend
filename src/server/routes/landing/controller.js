import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'

export function landingPath(featureFlags) {
  if (featureFlags.isEnabled(FEATURE_FLAGS.ADMIN_DASHBOARD)) {
    return '/dashboard'
  }
  if (featureFlags.isEnabled(FEATURE_FLAGS.REGISTER_SEARCH)) {
    return '/search'
  }
  return '/'
}

export const landingController = {
  handler(request, h) {
    return h.redirect(landingPath(request.featureFlags))
  }
}
