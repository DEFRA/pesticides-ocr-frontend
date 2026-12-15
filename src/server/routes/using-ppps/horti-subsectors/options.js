import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { hortiSubsectorsItems, hortiSubsectorsValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectSubsectorOrOther = 'usingPpps.hortiSubsectors.errors.selectSubsectorOrOther'
const otherTooLong = 'usingPpps.hortiSubsectors.errors.otherTooLong'
const otherIsASector = 'usingPpps.hortiSubsectors.errors.otherIsASector'

export const app = {
  pageTitle: 'usingPpps.hortiSubsectors.pageTitle',
  items: hortiSubsectorsItems
}

export const validate = {
  payload: Joi.object({
    hortiSubsectors: Joi.array()
      .items(Joi.string().valid(...hortiSubsectorsValues))
      .single()
      .min(1)
      .when('hortiSubsectorsOther', {
        is: Joi.exist(),
        then: Joi.optional(),
        otherwise: Joi.required()
      })
      .messages({
        'any.required': selectSubsectorOrOther,
        'any.only': selectSubsectorOrOther,
        'array.min': selectSubsectorOrOther,
        'array.base': selectSubsectorOrOther
      }),
    hortiSubsectorsOther: Joi.string()
      .trim()
      .max(100)
      .empty('')
      .invalid(...hortiSubsectorsValues)
      .insensitive()
      .messages({
        'string.max': otherTooLong,
        'any.invalid': otherIsASector
      })
  }),
  failAction: viewFailAction('using-ppps/horti-subsectors/index')
}
