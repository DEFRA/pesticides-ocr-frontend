import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { memberSchemesItems, memberSchemesValues } from './items.js'

export const app = {
  pageTitle: 'usingPpps.memberSchemes.pageTitle',
  items: memberSchemesItems
}

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectSchemeOrOther = 'usingPpps.memberSchemes.errors.selectSchemeOrOther'
const otherTooLong = 'usingPpps.memberSchemes.errors.otherTooLong'
const otherIsAScheme = 'usingPpps.memberSchemes.errors.otherIsAScheme'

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
        'string.max': otherTooLong,
        'any.invalid': otherIsAScheme
      })
  }),
  failAction: viewFailAction('using-ppps/member-schemes/index')
}
