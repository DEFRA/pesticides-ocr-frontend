import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { memberSchemesItems, memberSchemesValues } from './items.js'

export const app = {
  pageTitle: 'Are you a member of any assurance schemes? (optional)',
  items: memberSchemesItems
}

const selectSchemeOrOther =
  'Select a member scheme or describe your main type of work'
const otherIsAScheme = "Describe work that isn't in the list above"

export const validate = {
  payload: Joi.object({
    memberSchemes: Joi.array()
      .items(Joi.string().valid(...memberSchemesValues))
      .single()
      .unique()
      .messages({
        'any.only': selectSchemeOrOther,
        'array.base': selectSchemeOrOther,
        'array.unique': selectSchemeOrOther
      }),
    memberSchemesOther: Joi.string()
      .trim()
      .max(100)
      .empty('')
      .invalid(...memberSchemesValues)
      .insensitive()
      .messages({
        'string.max': 'Please use 100 characters or fewer',
        'any.invalid': otherIsAScheme
      })
  }),
  failAction: viewFailAction('using-ppps/member-schemes/index')
}
