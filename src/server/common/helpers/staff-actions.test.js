import { vi } from 'vitest'
import { requireAuthorised } from '@defra/hapi-oidc-auth'

import { config } from '#/config/config.js'
import { STAFF_ACTIONS_KEY } from '#/server/common/constants/session-keys.js'
import { STAFF_ACTION } from '#/server/common/constants/staff-actions.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  getStaffActions,
  hasStaffActions,
  requireAction,
  staffCan,
  storeStaffActions
} from './staff-actions.js'

vi.mock('@defra/hapi-oidc-auth', async (importOriginal) => ({
  ...(await importOriginal()),
  requireAuthorised: vi.fn()
}))

vi.mock('./forwarded-token.js', () => ({
  getForwardedToken: () => 'access-token'
}))

const requestWith = (store = {}) => ({
  yar: {
    id: 'session-1',
    get: (key) => store[key],
    set: (key, value) => {
      store[key] = value
    },
    clear: (key) => {
      delete store[key]
    }
  },
  logger: { error: vi.fn() }
})

describe('#staffActions helpers', () => {
  describe('getStaffActions', () => {
    test('returns the stored actions', () => {
      const request = requestWith({ [STAFF_ACTIONS_KEY]: [STAFF_ACTION.SEARCH] })

      expect(getStaffActions(request)).toEqual([STAFF_ACTION.SEARCH])
    })

    test('treats a session from before this change as having no actions', () => {
      expect(getStaffActions(requestWith())).toEqual([])
    })

    test('treats a request with no session as having no actions', () => {
      expect(getStaffActions({})).toEqual([])
      expect(getStaffActions({ yar: {} })).toEqual([])
      expect(getStaffActions(undefined)).toEqual([])
    })
  })

  describe('staffCan', () => {
    test('has a true or false for every action', () => {
      const can = staffCan(
        requestWith({
          [STAFF_ACTIONS_KEY]: [STAFF_ACTION.SEARCH, STAFF_ACTION.EXPORT]
        })
      )

      expect(can).toEqual({
        READ: false,
        UPDATE: false,
        DELETE: false,
        SEARCH: true,
        EXPORT: true,
        HISTORY: false,
        METRICS: false
      })
    })

    test('ignores actions the frontend does not know', () => {
      const can = staffCan(
        requestWith({ [STAFF_ACTIONS_KEY]: ['registration:anything'] })
      )

      expect(Object.values(can).every((allowed) => allowed === false)).toBe(
        true
      )
    })
  })

  describe('storeStaffActions', () => {
    let fetch
    const originalUrl = config.get('ocrBackend.url')

    beforeEach(() => {
      fetch = vi.fn()
      vi.stubGlobal('fetch', fetch)
      config.set('ocrBackend.url', 'http://ocr-backend.test')
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      config.set('ocrBackend.url', originalUrl)
    })

    test('replaces the stored actions with the ones the backend returns', async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: statusCodes.ok,
        json: async () => ({ actions: [STAFF_ACTION.METRICS] })
      })
      const request = requestWith({
        [STAFF_ACTIONS_KEY]: [STAFF_ACTION.SEARCH]
      })

      await storeStaffActions(request)

      expect(getStaffActions(request)).toEqual([STAFF_ACTION.METRICS])
      expect(request.logger.error).not.toHaveBeenCalled()
    })

    test('clears the stored actions and logs when the backend call fails', async () => {
      fetch.mockResolvedValue({
        ok: false,
        status: statusCodes.internalServerError,
        json: async () => ({})
      })
      const request = requestWith({
        [STAFF_ACTIONS_KEY]: [STAFF_ACTION.SEARCH]
      })

      await storeStaffActions(request)

      expect(hasStaffActions(request)).toBe(false)
      expect(request.logger.error).toHaveBeenCalledWith(
        expect.any(Error),
        expect.stringContaining('Whoami API error')
      )
    })

    test('stores nothing and logs when the body has no actions list', async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: statusCodes.ok,
        json: async () => ({ actions: 'registration:search' })
      })
      const request = requestWith()

      await storeStaffActions(request)

      expect(hasStaffActions(request)).toBe(false)
      expect(request.logger.error).toHaveBeenCalledWith(
        expect.any(Error),
        expect.stringContaining('unexpected body')
      )
    })
  })

  describe('requireAction', () => {
    const h = { continue: Symbol('continue') }

    test('passes a signed-in officer who has the action', () => {
      vi.mocked(requireAuthorised).mockReturnValue(h.continue)
      const request = requestWith({ [STAFF_ACTIONS_KEY]: [STAFF_ACTION.SEARCH] })

      expect(requireAction(STAFF_ACTION.SEARCH)(request, h)).toBe(h.continue)
    })

    test('is not found for a signed-in officer without the action', () => {
      vi.mocked(requireAuthorised).mockReturnValue(h.continue)
      const request = requestWith({ [STAFF_ACTIONS_KEY]: [STAFF_ACTION.SEARCH] })

      expect(() => requireAction(STAFF_ACTION.EXPORT)(request, h)).toThrow(
        expect.objectContaining({
          output: expect.objectContaining({ statusCode: statusCodes.notFound })
        })
      )
    })

    test('leaves a visitor who is not signed in to the sign-in check', () => {
      const toSignIn = Symbol('redirect to sign-in')
      vi.mocked(requireAuthorised).mockReturnValue(toSignIn)

      expect(requireAction(STAFF_ACTION.SEARCH)(requestWith(), h)).toBe(
        toSignIn
      )
    })
  })
})
