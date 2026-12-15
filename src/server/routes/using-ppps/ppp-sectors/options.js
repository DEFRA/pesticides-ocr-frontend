import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { pppSectorsItems, pppSectorsValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectSectorOrOther = 'usingPpps.pppSectors.errors.selectSectorOrOther'
const otherTooLong = 'usingPpps.pppSectors.errors.otherTooLong'
const otherIsASector = 'usingPpps.pppSectors.errors.otherIsASector'

export const app = {
  pageTitle: 'usingPpps.pppSectors.pageTitle',
  items: pppSectorsItems
}

export const validate = {
  payload: Joi.object({
    professionalSectors: Joi.array()
      .items(Joi.string().valid(...pppSectorsValues))
      .single()
      .min(1)
      .when('professionalSectorsOther', {
        is: Joi.exist(),
        then: Joi.optional(),
        otherwise: Joi.required()
      })
      .messages({
        'any.required': selectSectorOrOther,
        'any.only': selectSectorOrOther,
        'array.min': selectSectorOrOther,
        'array.base': selectSectorOrOther
      }),
    professionalSectorsOther: Joi.string()
      .trim()
      .max(100)
      .empty('')
      .invalid(...pppSectorsValues)
      .insensitive()
      .messages({
        'string.max': otherTooLong,
        'any.invalid': otherIsASector
      })
  }),
  failAction: viewFailAction('using-ppps/ppp-sectors/index')
}
