import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { amenitySubsectorsItems, amenitySubsectorsValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectSubsectorOrOther = 'usingPpps.amenitySubsectors.errors.selectSubsectorOrOther'
const otherTooLong = 'usingPpps.amenitySubsectors.errors.otherTooLong'
const otherIsASector = 'usingPpps.amenitySubsectors.errors.otherIsASector'

export const app = {
  pageTitle: 'usingPpps.amenitySubsectors.pageTitle',
  items: amenitySubsectorsItems
}

export const validate = {
  payload: Joi.object({
    amenitySubsectors: Joi.array()
      .items(Joi.string().valid(...amenitySubsectorsValues))
      .single()
      .min(1)
      .when('amenitySubsectorsOther', {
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
    amenitySubsectorsOther: Joi.string()
      .trim()
      .max(100)
      .empty('')
      .invalid(...amenitySubsectorsValues)
      .insensitive()
      .messages({
        'string.max': otherTooLong,
        'any.invalid': otherIsASector
      })
  }),
  failAction: viewFailAction('using-ppps/amenity-subsectors/index')
}
