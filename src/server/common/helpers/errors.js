import { statusCodes } from '../constants/status-codes.js'
import { getTranslator } from './i18n.js'

// Keys into the locale files.
function statusCodeMessage(statusCode) {
  switch (statusCode) {
    case statusCodes.notFound:
      return 'error.notFound'
    case statusCodes.forbidden:
      return 'error.forbidden'
    case statusCodes.unauthorized:
      return 'error.unauthorized'
    case statusCodes.badRequest:
      return 'error.badRequest'
    default:
      return 'error.somethingWentWrong'
  }
}

// Build a structured, greppable server-side log payload for an error response —
// the route and reason, plus any `details` array a plugin attached. Server-side
// only; never rendered to the user.
function buildErrorLogPayload(request, statusCode) {
  const { response } = request
  const payload = { statusCode, path: request.path, reason: response.message }
  if (response.details?.length) {
    payload.details = response.details
  }
  return payload
}

// The reason belongs in the log MESSAGE (not only the merged fields): the ECS
// logging pipeline can drop extra fields off a request-scoped log, but the
// message string always survives — so the reason stays visible for diagnosis.
// Server-side only; never rendered to the user.
function buildErrorLogMessage(request, statusCode) {
  const { response } = request
  const details = response.details?.length
    ? ` [${response.details.join(', ')}]`
    : ''
  return `${statusCode} on ${request.path}: ${response.message}${details}`
}

export function catchAll(request, h) {
  const { response } = request

  if (!('isBoom' in response)) {
    return h.continue
  }

  // Plugins (e.g. @defra/hapi-oidc-auth) and our own data clients throw plain
  // errors carrying an intended `.statusCode` (e.g. 401/422, or 502 when the OCR
  // backend is unreachable). Hapi boomifies those to a 500 `output.statusCode`,
  // so recover the intended code when present — including 5xx, so an upstream
  // failure surfaces as e.g. 502 rather than a generic 500. A genuine Boom error
  // carries no own `.statusCode`, so `thrown` is undefined and the Boom status is
  // kept; only an explicit thrown `.statusCode` is honoured.
  const boomStatus = response.output.statusCode
  const thrown = response.statusCode
  const isRecoveredStatus =
    boomStatus >= statusCodes.internalServerError &&
    Number.isInteger(thrown) &&
    thrown >= statusCodes.badRequest
  const statusCode = isRecoveredStatus ? thrown : boomStatus
  const errorMessage = getTranslator(request)(statusCodeMessage(statusCode))

  if (statusCode >= statusCodes.internalServerError) {
    request.logger.error(response?.stack)
    // A plugin may raise an upstream 5xx (e.g. 502/503/504 from Entra/JWKS) that
    // Hapi boomifies to a generic 500; the stack alone can hide the real reason,
    // so also log it (with route/details) when the error carries a message.
    if (response.message) {
      request.logger.error(
        buildErrorLogPayload(request, statusCode),
        `Plugin server error ${buildErrorLogMessage(request, statusCode)}`
      )
    }
  } else if (isRecoveredStatus) {
    // The client-facing page shows only a generic message, so the specific
    // reason (e.g. why an Entra sign-in was rejected) is otherwise lost. Record
    // it server-side only for diagnosis — never surface it to the user.
    request.logger.warn(
      buildErrorLogPayload(request, statusCode),
      `Plugin client error ${buildErrorLogMessage(request, statusCode)}`
    )
  } else {
    // Genuine Boom client error (e.g. 404/403): the generic page is enough and
    // the reason is already meaningful, so nothing extra is logged.
  }

  // A 404's URL is whatever was requested, so it's never sent to analytics.
  return h
    .view('error/index', {
      ...(statusCode === statusCodes.notFound && { analyticsEnabled: false }),
      pageTitle: errorMessage,
      heading: statusCode,
      message: errorMessage
    })
    .code(statusCode)
}
