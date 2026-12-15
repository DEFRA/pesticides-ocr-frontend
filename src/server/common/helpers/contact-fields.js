import Joi from 'joi'
import { requiredText } from '#/server/common/helpers/address-fields.js'

// The backend's limits, so long input gets an error here rather than failing at submit.
const NAME_MAX_LENGTH = 100
const JOB_TITLE_MAX_LENGTH = 100
const TELEPHONE_MAX_LENGTH = 20
const EMAIL_MAX_LENGTH = 254

// The Joi rules for a contact's name, job title, telephone and email, shared by
// the pages that ask for a contact (business contact, third-party storage).
// Messages are keys into the locale files (see helpers/i18n.js).
export const contactFields = () => ({
  contactName: requiredText('components.contactFields.errors.enterName').max(NAME_MAX_LENGTH).messages({
    'string.max': 'components.contactFields.errors.nameTooLong'
  }),
  contactJobTitle: Joi.string().trim().allow('').max(JOB_TITLE_MAX_LENGTH).messages({
    'string.max': 'components.contactFields.errors.jobTitleTooLong'
  }),
  contactTelephone: Joi.string()
    .trim()
    .max(TELEPHONE_MAX_LENGTH)
    .pattern(/^[0-9+()\- ]+$/)
    .required()
    .messages({
      'any.required': 'components.contactFields.errors.enterTelephone',
      'string.empty': 'components.contactFields.errors.enterTelephone',
      'string.max': 'components.contactFields.errors.telephoneTooLong',
      'string.pattern.base': 'components.contactFields.errors.invalidTelephone'
    }),
  contactEmail: Joi.string().trim().max(EMAIL_MAX_LENGTH).email().required().messages({
    'any.required': 'components.contactFields.errors.enterEmail',
    'string.empty': 'components.contactFields.errors.enterEmail',
    'string.max': 'components.contactFields.errors.emailTooLong',
    'string.email': 'components.contactFields.errors.invalidEmail'
  })
})
