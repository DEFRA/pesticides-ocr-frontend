import Joi from 'joi'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'

export const app = {
  pageTitle: 'checkConfirm.checkAnswers.pageTitle',
  hideBackLink: true
}

export const validate = {
  // TODO: Add validation for the check answers form
  payload: Joi.object({}).unknown(true).allow(null),
  failAction: viewFailAction('check-confirm/check-answers/index')
}
