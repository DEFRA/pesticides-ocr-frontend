import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { withLanguage } from '#/server/common/helpers/language-path.js'
import { STAFF_ACTION } from '#/server/common/constants/staff-actions.js'

// Pages are asked for in English (/en) unless the URL already has a language.
export async function getSessionCookie(server, url) {
  const { headers } = await server.inject({ method: 'GET', url: withLanguage(url, 'en') })
  const [setCookie] = headers['set-cookie'] ?? []

  return setCookie ? setCookie.split(';')[0] : null
}

export async function injectWithSession(server, { ...options }) {
  const cookie = await getSessionCookie(server, options.url)

  return server.inject({
    ...options,
    headers: { ...options.headers, cookie }
  })
}

export function createSessionRequest({ payload, formSession = {} } = {}) {
  const store = { formSession }

  const request = {
    payload,
    yar: {
      get: (key) => store[key],
      set: (key, value) => {
        store[key] = value
      }
    }
  }

  return { request, readSession: () => store.formSession }
}

export const sessionResponseToolkit = {
  redirect: (location) => ({ location }),
  view: (name, context) => ({ name, context })
}

export const ALL_STAFF_ACTIONS = Object.values(STAFF_ACTION)

// Complete a mock case-officer sign-in (entra.mode is mock in tests) and return
// the authenticated session cookie. The sign-in callback asks the backend's
// GET /whoami for the officer's actions, so that call is stubbed to return
// `actions` (every action unless told otherwise).
export async function signInCaseOfficer(server, { actions = ALL_STAFF_ACTIONS } = {}) {
  const start = await server.inject({ method: 'GET', url: '/auth/entra/start' })
  const startCookie = start.headers['set-cookie'][0].split(';')[0]

  const originalUrl = config.get('ocrBackend.url')
  config.set('ocrBackend.url', originalUrl || 'http://ocr-backend.test')
  const originalFetch = globalThis.fetch
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ actions })
  })

  let callback
  try {
    callback = await server.inject({
      method: 'GET',
      url: start.headers.location,
      headers: { cookie: startCookie }
    })
  } finally {
    globalThis.fetch = originalFetch
    config.set('ocrBackend.url', originalUrl)
  }

  const setCookie = callback.headers['set-cookie']
  // Fail loudly rather than silently falling back to the pre-auth cookie, which
  // would let a broken sign-in flow masquerade as authenticated in the tests.
  if (!setCookie?.length) {
    throw new Error('Expected a session cookie after the OIDC callback')
  }
  return setCookie[0].split(';')[0]
}
