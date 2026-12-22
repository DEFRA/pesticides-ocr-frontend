import Joi from 'joi'

import { STAFF_ACTION } from '#/server/common/constants/staff-actions.js'
import { getTranslator } from '#/server/common/helpers/i18n.js'
import { requireAction } from '#/server/common/helpers/staff-actions.js'
import { viewFailAction } from '#/server/common/helpers/view-fail-action.js'
import { exampleReference } from './reference.js'

// Matches the backend's bound on a free-text search term.
const MAX_SEARCH_LENGTH = 100

export const SEARCH_FIELD = 'search'

// Text is keys into the locale files (see common/helpers/i18n.js).
export const app = {
  pageTitle: 'search.pageTitle'
}

// The search page holds personal data (contact name, email, phone) and the URL
// carries the search term, so never let the browser or a proxy keep a copy —
// Back after sign-out on a shared machine must not show it. Hapi applies this
// to every response from the route, including validation errors and the auth
// guard's redirects.
export const cache = { otherwise: 'no-store' }

const renderErrors = viewFailAction('search/index', (request) => {
  const t = getTranslator(request)

  return {
    pageTitle: `${t('common.errorPrefix')} ${t(app.pageTitle)}`,
    exampleReference: exampleReference(),
    [SEARCH_FIELD]: request.query[SEARCH_FIELD]
  }
})

// Hapi runs query validation (and its failAction) BEFORE route `pre` handlers,
// i.e. before `requireAction`. So the failAction runs the same guard itself
// first: an unauthorised visitor gets the guard's sign-in redirect / 404, never
// the rendered page.
function guardedFailAction(request, h, error) {
  const guard = requireAction(STAFF_ACTION.SEARCH)(request, h)
  return guard === h.continue ? renderErrors(request, h, error) : guard
}

// Matches the backend's wildcard rule: a run of * counts as one.
const WILDCARD = '*'
const MAX_WILDCARDS = 5

const MAX_PAGE = 10000

function validateWildcards(term, helpers) {
  const collapsedTerm = term.replaceAll(/\*+/g, WILDCARD)
  if (collapsedTerm === WILDCARD) {
    return helpers.error('search.wildcardOnly')
  }
  if (collapsedTerm.split(WILDCARD).length - 1 > MAX_WILDCARDS) {
    return helpers.error('search.tooManyWildcards', { limit: MAX_WILDCARDS })
  }
  return collapsedTerm
}

export const validate = {
  query: Joi.object({
    [SEARCH_FIELD]: Joi.string()
      .trim()
      .max(MAX_SEARCH_LENGTH)
      .custom(validateWildcards)
      .messages({
        'string.base': 'search.errors.oneTerm',
        'string.empty': 'search.errors.enterTerm',
        'string.max': 'search.errors.tooLong',
        'search.wildcardOnly': 'search.errors.wildcardOnly',
        'search.tooManyWildcards': 'search.errors.tooManyWildcards'
      }),
    page: Joi.number().integer().min(1).max(MAX_PAGE).default(1).failover(1)
  }),
  options: { stripUnknown: true },
  failAction: guardedFailAction
}

// The export takes one reference (each result card links to its own). Its
// format is checked in the controller, since the prefix is config-driven.
export const validateExport = {
  query: Joi.object({
    reference: Joi.string().trim().required()
  }),
  options: { stripUnknown: true },
  failAction: (request, h) => {
    const guard = requireAction(STAFF_ACTION.EXPORT)(request, h)
    return guard === h.continue ? h.redirect('/search').takeover() : guard
  }
}
