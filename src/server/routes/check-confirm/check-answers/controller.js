import { buildAnswers } from './helpers/build-answers.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import Boom from '@hapi/boom'
import { config } from '#/config/config.js'
import { getSession } from '#/server/common/helpers/get-session.js'
import { getTranslator } from '#/server/common/helpers/i18n.js'
import {
  CHECK_ANSWERS_PAGE,
  currentJourneyAnswers,
  findFirstMissingPage,
  removeSkippedAnswers
} from '#/server/common/helpers/journey.js'
import { getJourneyToken, TOKEN_HEADER } from '#/server/common/helpers/journey-beacon.js'
import { BACKEND_TIMEOUT_MS, backendError, errorBody } from '#/server/common/helpers/ocr-backend-client.js'
import {
  EMAIL_NOT_VERIFIED_FLASH,
  EMAIL_PAGE,
  clearEmailVerification,
  isEmailVerificationEnabled
} from '#/server/common/helpers/email-verification.js'
import {
  ADDRESS_SEARCH_KEY,
  OWN_STORAGE_ADDRESS_SEARCH_KEY
} from '#/server/common/constants/session-keys.js'

export const get = {
  handler(request, h) {
    const formData = getSession(request, 'formSession')
    request.yar.set('formSession', formData)

    return h.view('check-confirm/check-answers/index', {
      answers: buildAnswers(formData, getTranslator(request))
    })
  }
}

// Handles the backend's non-created responses, returning a redirect/error
// response, or undefined when the caller should continue to treat it as created.
const handleRejectedResponse = async (response, request, h) => {
  if (response.status === statusCodes.forbidden) {
    const { code } = await errorBody(response)

    // The verification is too old for the backend, or was for another
    // address, so the address is confirmed again. The other answers are kept.
    if (code === 'EMAIL_NOT_VERIFIED') {
      clearEmailVerification(request)
      request.yar.flash(EMAIL_NOT_VERIFIED_FLASH, true)
      return h.redirect(`${EMAIL_PAGE}?change=true`)
    }
  }

  // A rejected journey token means the two services disagree on the secret,
  // which the applicant can't fix, so it is a server error.
  if (response.status === statusCodes.unauthorized) {
    const { code } = await errorBody(response)
    const codeSuffix = code ? ` ${code}` : ''
    throw backendError(
      statusCodes.badGateway,
      `OCR backend registration returned ${response.status}${codeSuffix}`
    )
  }

  if (response.status === statusCodes.serviceUnavailable) {
    throw backendError(statusCodes.serviceUnavailable, 'OCR backend registration returned 503')
  }

  if (response.status !== statusCodes.created) {
    return Boom.boomify(new Error(`Failed to submit form data: ${response.statusText}`), {
      statusCode: response.status
    })
  }

  return undefined
}

export const post = {
  async handler(request, h) {
    const formSession = getSession(request, 'formSession')
    const missingPage = findFirstMissingPage(formSession)

    if (missingPage !== CHECK_ANSWERS_PAGE) {
      return h.redirect(`${missingPage}?change=true`)
    }

    // With email verification on, the backend only registers an email address
    // verified on this journey, and fails closed without the token, so don't
    // send a doomed request.
    const journeyToken = getJourneyToken(request)
    if (isEmailVerificationEnabled(request) && !journeyToken) {
      throw backendError(
        statusCodes.serviceUnavailable,
        'Registration needs JOURNEY_TOKEN_SECRET, which is not configured'
      )
    }

    // Only the answers to pages the journey still has, on the route these
    // answers take, are sent.
    const answers = removeSkippedAnswers(currentJourneyAnswers(formSession))
    const url = `${config.get('ocrBackend.url')}/register`
    const postOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(journeyToken && { [TOKEN_HEADER]: journeyToken })
      },
      body: JSON.stringify(answers),
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS)
    }

    let response
    try {
      response = await fetch(url, postOptions)
    } catch (error) {
      return Boom.internal(`Failed to submit form data: ${error.message}`)
    }

    const rejectedResult = await handleRejectedResponse(response, request, h)
    if (rejectedResult) {
      return rejectedResult
    }

    const responseData = await response.json()
    request.yar.set('formSession', {})
    request.yar.clear(ADDRESS_SEARCH_KEY)
    request.yar.clear(OWN_STORAGE_ADDRESS_SEARCH_KEY)
    request.yar.set('confirmationReference', responseData.reference)

    return h.redirect('/confirmation')
  }
}
