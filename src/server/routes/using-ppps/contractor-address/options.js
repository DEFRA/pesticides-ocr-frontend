import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { addressFields, requiredText } from '#/server/common/helpers/address-fields.js'
import { regionItems } from '#/server/common/constants/regions.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const ENTER_CONTRACTOR_NAME_MESSAGE = 'usingPpps.contractorAddress.errors.enterName'
const NAME_MAX_LENGTH = 100
const ENTER_ADDRESS_LINE_1_MESSAGE = 'usingPpps.contractorAddress.errors.enterAddressLine1'

export const app = {
  pageTitle: 'usingPpps.contractorAddress.pageTitle',
  items: regionItems
}

export const validate = {
  payload: Joi.object({
    contractorName: requiredText(ENTER_CONTRACTOR_NAME_MESSAGE).max(NAME_MAX_LENGTH).messages({
      'string.max': 'usingPpps.contractorAddress.errors.nameTooLong'
    }),
    ...addressFields({ addressLine1Message: ENTER_ADDRESS_LINE_1_MESSAGE })
  }),
  failAction: viewFailAction('using-ppps/contractor-address/index')
}
