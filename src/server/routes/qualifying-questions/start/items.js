import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'

export const NEW_REGISTRATION = 'new'
export const UPDATE_REGISTRATION = 'update'

export const startItems = [
  { value: NEW_REGISTRATION, text: 'Register for the first time' },
  { value: UPDATE_REGISTRATION, text: 'Update an existing registration' }
]

// Updating is offered only while its feature flag is on.
export const availableStartItems = (request) =>
  request.featureFlags.isEnabled(FEATURE_FLAGS.REGISTRATION_UPDATE)
    ? startItems
    : startItems.filter((item) => item.value !== UPDATE_REGISTRATION)

export const startValues = startItems.map((item) => item.value)
