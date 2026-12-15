import Joi from 'joi'
import { requiredText } from '#/server/common/helpers/address-fields.js'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'
import { CHECK_YOUR_EMAIL_PAGE } from '#/server/common/helpers/journey.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const ENTER_BUSINESS_NAME_MESSAGE = 'qualifyingQuestions.businessName.errors.enterName'

// The backend's limit, so a long name gets an error here rather than failing at submit.
const BUSINESS_NAME_MAX_LENGTH = 200

export const app = {
  pageTitle: 'qualifyingQuestions.businessName.pageTitle',
  // After check your email, which is outside the journey map, or straight after
  // the contact when email verification is off.
  backLink: (_formSession, request) =>
    request?.featureFlags?.isEnabled(FEATURE_FLAGS.EMAIL_VERIFICATION) === false
      ? '/business-contact'
      : CHECK_YOUR_EMAIL_PAGE
}

export const validate = {
  payload: Joi.object({
    businessName: requiredText(ENTER_BUSINESS_NAME_MESSAGE).max(BUSINESS_NAME_MAX_LENGTH).messages({
      'string.max': 'qualifyingQuestions.businessName.errors.nameTooLong'
    })
  }),
  failAction: viewFailAction('qualifying-questions/business-name/index')
}
