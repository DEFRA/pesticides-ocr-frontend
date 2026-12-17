import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { agriSubsectorsItems, agriSubsectorsValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectSubsectorOrOther = 'usingPpps.agriSubsectors.errors.selectSubsectorOrOther'
const otherTooLong = 'usingPpps.agriSubsectors.errors.otherTooLong'
const otherIsASector = 'usingPpps.agriSubsectors.errors.otherIsASector'

export const app = {
  pageTitle: 'usingPpps.agriSubsectors.pageTitle',
  items: agriSubsectorsItems
}

export const validate = {
  payload: Joi.object({
    agriSubsectors: Joi.array()
      .items(Joi.string().valid(...agriSubsectorsValues))
      .single()
      .min(1)
      .when('agriSubsectorsOther', {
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
    agriSubsectorsOther: Joi.string()
      .trim()
      .max(100)
      .empty('')
      .invalid(...agriSubsectorsValues)
      .insensitive()
      .messages({
        'string.max': otherTooLong,
        'any.invalid': otherIsASector
      })
  }),
  failAction: viewFailAction('using-ppps/agri-subsectors/index')
}
