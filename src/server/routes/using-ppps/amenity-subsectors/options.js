import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { amenitySubsectorsItems, amenitySubsectorsValues } from './items.js'

const selectSubsectorOrOther = 'Select an amenity sector or describe your main type of work'
const otherTooLong = 'Please use 100 characters or fewer'
const otherIsASector = "Describe work that isn't in the list above"

export const app = {
  pageTitle: 'What amenity sectors do you apply PPPs in?',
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
