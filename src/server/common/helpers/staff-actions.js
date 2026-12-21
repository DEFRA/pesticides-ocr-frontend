import Boom from '@hapi/boom'
import { requireAuthorised } from '@defra/hapi-oidc-auth'

import { STAFF_ACTIONS_KEY } from '#/server/common/constants/session-keys.js'
import { STAFF_ACTION } from '#/server/common/constants/staff-actions.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { getForwardedToken } from './forwarded-token.js'
import { backendError, backendGet, parseJson } from './ocr-backend-client.js'

export const getStaffActions = (request) =>
  (request?.yar?.id && request.yar.get(STAFF_ACTIONS_KEY)) ?? []

export const hasStaffActions = (request) =>
  Boolean(request?.yar?.id) && request.yar.get(STAFF_ACTIONS_KEY) != null

export function staffCan(request) {
  const actions = getStaffActions(request)
  return Object.fromEntries(
    Object.entries(STAFF_ACTION).map(([name, action]) => [
      name,
      actions.includes(action)
    ])
  )
}

async function fetchAllowedActions(token) {
  const res = await backendGet('/whoami', token)
  if (!res.ok) {
    throw backendError(res.status, `OCR backend GET /whoami returned ${res.status}`)
  }
  const body = await parseJson(res, 'GET /whoami')
  if (!Array.isArray(body?.actions)) {
    throw backendError(
      statusCodes.badGateway,
      'OCR backend GET /whoami returned an unexpected body'
    )
  }
  return body.actions
}

export async function storeStaffActions(request) {
  try {
    const actions = await fetchAllowedActions(getForwardedToken(request))
    request.yar.set(STAFF_ACTIONS_KEY, actions)
  } catch (err) {
    request.yar.clear(STAFF_ACTIONS_KEY)
    request.logger.error(err, `Whoami API error: ${err.message}`)
  }
}

export function requireAction(action) {
  return (request, h) => {
    const guard = requireAuthorised(request, h)
    if (guard !== h.continue) {
      return guard
    }
    if (!getStaffActions(request).includes(action)) {
      throw Boom.notFound()
    }
    return h.continue
  }
}
