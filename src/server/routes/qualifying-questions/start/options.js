import Joi from 'joi'
import { getTranslator, translateItems } from '#/server/common/helpers/i18n.js'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { availableStartItems, startItems, startValues } from './items.js'

// Text is keys into the locale files (see common/helpers/i18n.js).
export const selectWhatToDo = 'qualifyingQuestions.start.errors.selectWhatToDo'

export const app = {
  pageTitle: 'qualifyingQuestions.start.pageTitle',
  // Outside the journey map, so the back link can't be worked out from the answers.
  backLink: '/',
  items: startItems
}

export const validate = {
  payload: Joi.object({
    registrationChoice: Joi.string()
      .valid(...startValues)
      .required()
      .messages({
        'any.only': selectWhatToDo,
        'any.required': selectWhatToDo,
        'string.base': selectWhatToDo,
        'string.empty': selectWhatToDo
      })
  }),
  failAction: viewFailAction('qualifying-questions/start/index', (request) => ({
    items: translateItems(availableStartItems(request), getTranslator(request))
  }))
}
