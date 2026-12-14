import Joi from 'joi'
import { getSession } from '#/server/common/helpers/get-session.js'
import { getTranslator } from '#/server/common/helpers/i18n.js'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { storageLocationItemsFor, storageLocationValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
const selectStorageLocation = 'usingPpps.storageLocation.errors.selectStorageLocation'

export const app = {
  pageTitle: 'usingPpps.storageLocation.pageTitle'
}

export const validate = {
  payload: Joi.object({
    storageLocation: Joi.array()
      .items(Joi.string().valid(...storageLocationValues))
      .single()
      .unique()
      .min(1)
      .required()
  })
    .required()
    .messages({
      'any.required': selectStorageLocation,
      'any.only': selectStorageLocation,
      'array.base': selectStorageLocation,
      'array.min': selectStorageLocation,
      'array.unique': selectStorageLocation,
      'object.base': selectStorageLocation
    }),
  failAction: viewFailAction('using-ppps/storage-location/index', (request) => ({
    items: storageLocationItemsFor(getSession(request, 'formSession'), getTranslator(request))
  }))
}
