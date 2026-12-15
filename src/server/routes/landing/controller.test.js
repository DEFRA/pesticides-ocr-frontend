import { landingController, landingPath } from './controller.js'
import { createFeatureFlagsView } from '#/server/common/helpers/feature-flags/feature-flag-store.js'
import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'

const flags = (values) =>
  createFeatureFlagsView(Object.values(FEATURE_FLAGS), values)

describe('#landingPath', () => {
  test('lands on the dashboard when it is on', () => {
    expect(
      landingPath(flags({ adminDashboard: true, registerSearch: true }))
    ).toBe('/dashboard')
  })

  test('lands on search while the dashboard is off', () => {
    expect(
      landingPath(flags({ adminDashboard: false, registerSearch: true }))
    ).toBe('/search')
  })

  test('lands on the home page when neither is on', () => {
    expect(landingPath(flags({}))).toBe('/')
  })
})

describe('#landingController', () => {
  test('redirects to the landing path', () => {
    const h = { redirect: vi.fn().mockReturnValue('redirected') }
    const request = { featureFlags: flags({ registerSearch: true }) }

    expect(landingController.handler(request, h)).toBe('redirected')
    expect(h.redirect).toHaveBeenCalledWith('/search')
  })
})
