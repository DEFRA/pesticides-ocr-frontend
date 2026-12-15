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

export const post = {
  async handler(request, h) {
    const formSession = getSession(request, 'formSession')
    const missingPage = findFirstMissingPage(formSession)

    if (missingPage !== CHECK_ANSWERS_PAGE) {
      return h.redirect(`${missingPage}?change=true`)
    }

    // Only the answers to pages the journey still has, on the route these
    // answers take, are sent.
    const answers = removeSkippedAnswers(currentJourneyAnswers(formSession))
    const url = `${config.get('ocrBackend.url')}/register`
    const postOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(answers)
    }

    let response
    try {
      response = await fetch(url, postOptions)
    } catch (error) {
      return Boom.internal(`Failed to submit form data: ${error.message}`)
    }

    if (response.status !== statusCodes.created) {
      return Boom.boomify(new Error(`Failed to submit form data: ${response.statusText}`), {
        statusCode: response.status
      })
    }

    const responseData = await response.json()
    request.yar.set('formSession', {})
    request.yar.clear(ADDRESS_SEARCH_KEY)
    request.yar.clear(OWN_STORAGE_ADDRESS_SEARCH_KEY)
    request.yar.set('confirmationReference', responseData.reference)

    return h.redirect('/confirmation')
  }
}
