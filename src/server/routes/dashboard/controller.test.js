import { load } from 'cheerio'

import { createServer } from '#/server/server.js'
import { STAFF_ACTION } from '#/server/common/constants/staff-actions.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { signInCaseOfficer } from '#/test-helpers/session-helpers.js'

describe('#dashboardController (protected)', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('redirects an unauthenticated visitor to the Entra sign-in', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: '/dashboard/en'
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toContain('/auth/entra/sign-in')
  })

  test('renders the dashboard for a signed-in case officer (mock)', async () => {
    const cookie = await signInCaseOfficer(server)

    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/dashboard/en',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toEqual(expect.stringContaining('OCR Register dashboard'))
    expect(result).toMatch(/You are signed in as <strong>[^<]+<\/strong>/)
    expect(result).toEqual(expect.stringContaining('href="/dashboard/metrics/en"'))
  })

  describe('links follow the officer\'s actions', () => {
    const dashboardFor = async (actions) => {
      const cookie = await signInCaseOfficer(server, { actions })
      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/dashboard/en',
        headers: { cookie }
      })
      return { statusCode, $: load(result) }
    }
    const SEARCH_LINK = 'a[href="/search/en"]'
    const METRICS_LINK = 'a[href="/dashboard/metrics/en"]'

    test('shows search and metrics to an officer who has both', async () => {
      const { $ } = await dashboardFor([
        STAFF_ACTION.SEARCH,
        STAFF_ACTION.METRICS
      ])

      expect($(SEARCH_LINK)).toHaveLength(1)
      expect($(METRICS_LINK)).toHaveLength(1)
      expect($('body').text()).not.toContain('No case-officer features')
    })

    test('hides the metrics link without metrics:read', async () => {
      const { $ } = await dashboardFor([STAFF_ACTION.SEARCH])

      expect($(SEARCH_LINK)).toHaveLength(1)
      expect($(METRICS_LINK)).toHaveLength(0)
    })

    test('hides the search link without registration:search', async () => {
      const { $ } = await dashboardFor([STAFF_ACTION.METRICS])

      expect($(SEARCH_LINK)).toHaveLength(0)
      expect($(METRICS_LINK)).toHaveLength(1)
    })

    test('still shows the dashboard to an officer with no actions', async () => {
      const { statusCode, $ } = await dashboardFor([])

      expect(statusCode).toBe(statusCodes.ok)
      expect($(SEARCH_LINK)).toHaveLength(0)
      expect($(METRICS_LINK)).toHaveLength(0)
      expect($('body').text()).toContain('No case-officer features')
    })
  })

  test('sign-in lands on the dashboard when it is on', async () => {
    const { statusCode, headers } = await server.inject('/auth/landing')

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/dashboard')
  })
})
