import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { usingQuantityItems, usingQuantityValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectUsingQuantity = 'usingPpps.quantity.errors.selectUsingQuantity'

export const app = {
  pageTitle: 'usingPpps.quantity.pageTitle',
  items: usingQuantityItems
}

export const validate = {
  payload: Joi.object({
    quantity: Joi.string()
      .valid(...usingQuantityValues)
      .required()
      .messages({
        'any.only': selectUsingQuantity,
        'any.required': selectUsingQuantity,
        'string.base': selectUsingQuantity,
        'string.empty': selectUsingQuantity
      })
  }),
  failAction: viewFailAction('using-ppps/quantity/index')
}
