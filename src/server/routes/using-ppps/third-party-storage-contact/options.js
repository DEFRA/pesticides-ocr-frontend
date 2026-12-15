import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { contactFields } from '#/server/common/helpers/contact-fields.js'
import { requiredText } from '#/server/common/helpers/address-fields.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const ENTER_BUSINESS_NAME_MESSAGE = 'usingPpps.thirdPartyStorageContact.errors.enterBusinessName'
const NAME_MAX_LENGTH = 100

export const app = {
  pageTitle: 'usingPpps.thirdPartyStorageContact.pageTitle'
}

export const validate = {
  payload: Joi.object({
    ...contactFields(),
    businessName: requiredText(ENTER_BUSINESS_NAME_MESSAGE).max(NAME_MAX_LENGTH).messages({
      'string.max': 'usingPpps.thirdPartyStorageContact.errors.businessNameTooLong'
    })
  }),
  failAction: viewFailAction('using-ppps/third-party-storage-contact/index')
}
