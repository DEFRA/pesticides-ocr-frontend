import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { addressFields } from '#/server/common/helpers/address-fields.js'
import { regionItems } from '#/server/common/constants/regions.js'
import { manualPageContext } from './controller.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const ENTER_ADDRESS_LINE_1_MESSAGE = 'qualifyingQuestions.businessAddress.manual.errors.enterAddressLine1'

export const app = {
  pageTitle: 'qualifyingQuestions.businessAddress.manual.pageTitle',
  items: regionItems
}

export const validate = {
  payload: Joi.object(addressFields({ addressLine1Message: ENTER_ADDRESS_LINE_1_MESSAGE })),
  failAction: viewFailAction('qualifying-questions/business-address/manual/index', manualPageContext)
}
