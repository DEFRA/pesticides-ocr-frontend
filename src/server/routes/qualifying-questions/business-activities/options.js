import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { businessActivityItems, businessActivityValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectAtLeastOne = 'qualifyingQuestions.businessActivities.errors.selectAtLeastOne'

export const app = {
  pageTitle: 'qualifyingQuestions.businessActivities.pageTitle',
  items: businessActivityItems
}

export const validate = {
  payload: Joi.object({
    businessActivities: Joi.array()
      .items(Joi.string().valid(...businessActivityValues))
      .single()
      .min(1)
      .required()
  }).required().messages({
    'any.required': selectAtLeastOne,
    'any.only': selectAtLeastOne,
    'array.min': selectAtLeastOne,
    'object.base': selectAtLeastOne
  }),
  failAction: viewFailAction('qualifying-questions/business-activities/index')
}
