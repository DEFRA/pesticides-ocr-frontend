import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { internationalPageContext } from './controller.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const ENTER_ADDRESS_MESSAGE = 'qualifyingQuestions.businessAddress.international.errors.enterAddress'
const ADDRESS_TOO_LONG_MESSAGE = 'qualifyingQuestions.businessAddress.international.errors.addressTooLong'

const INTERNATIONAL_ADDRESS_MAX_LENGTH = 500

export const app = {
  pageTitle: 'qualifyingQuestions.businessAddress.international.pageTitle'
}

export const validate = {
  payload: Joi.object({
    internationalAddress: Joi.string()
      .trim()
      .max(INTERNATIONAL_ADDRESS_MAX_LENGTH)
      .required()
      .messages({
        'any.required': ENTER_ADDRESS_MESSAGE,
        'string.base': ENTER_ADDRESS_MESSAGE,
        'string.empty': ENTER_ADDRESS_MESSAGE,
        'string.max': ADDRESS_TOO_LONG_MESSAGE
      })
  }),
  failAction: viewFailAction(
    'qualifying-questions/business-address/international/index',
    internationalPageContext
  )
}
