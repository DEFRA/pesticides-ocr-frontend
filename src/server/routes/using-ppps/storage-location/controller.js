import { getSession } from '#/server/common/helpers/get-session.js'
import { redirectToNextPage } from '#/server/common/helpers/journey-navigation.js'
import { getNextPage, STORAGE_LOCATION_PAGE } from '#/server/common/helpers/journey.js'
import {
  getUsingPPPsAnswers,
  setUsingPPPsAnswer
} from '#/server/common/helpers/using-ppps-answers.js'
import { getTranslator } from '#/server/common/helpers/i18n.js'
import { storageLocationItemsFor } from './items.js'

export const get = {
  handler(request, h) {
    request.yar.set('formSession', getSession(request, 'formSession'))

    const formSession = getSession(request, 'formSession')

    return h.view('using-ppps/storage-location/index', {
      items: storageLocationItemsFor(formSession, getTranslator(request)),
      values: { storageLocation: getUsingPPPsAnswers(formSession)['storageLocation'] }
    })
  }
}

export const post = {
  handler(request, h) {
    const formSession = getSession(request, 'formSession')

    setUsingPPPsAnswer(formSession, 'storageLocation', request.payload['storageLocation'])
    request.yar.set('formSession', formSession)

    return redirectToNextPage(request, h, getNextPage(STORAGE_LOCATION_PAGE, formSession))
  }
}
