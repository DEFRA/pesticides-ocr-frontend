import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { whoAppliesItems, whoAppliesValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectWhoApplies = 'usingPpps.whoApplies.errors.selectWhoApplies'

export const app = {
  pageTitle: 'usingPpps.whoApplies.pageTitle',
  items: whoAppliesItems
}

export const validate = {
  payload: Joi.object({
    whoApplies: Joi.string()
      .valid(...whoAppliesValues)
      .required()
      .messages({
        'any.only': selectWhoApplies,
        'any.required': selectWhoApplies,
        'string.base': selectWhoApplies,
        'string.empty': selectWhoApplies
      })
  }),
  failAction: viewFailAction('using-ppps/who-applies/index')
}
