import { statusCodes } from '#/server/common/constants/status-codes.js'
import { backendErrorResponse } from '#/server/common/helpers/backend-error-response.js'
import { getForwardedToken } from '#/server/common/helpers/forwarded-token.js'
import { getTranslator } from '#/server/common/helpers/i18n.js'
import { app, SEARCH_FIELD } from './options.js'
import { exampleReference, toReference } from './reference.js'
import { searchRegister } from './search-data.js'
import { buildPagination, pageHref } from './pagination.js'
import { buildResultRows } from './results-table.js'
import { fetchExport } from './search-client.js'

const VIEW = 'search/index'

// Context every render of the page needs.
const pageContext = (search) => ({
  exampleReference: exampleReference(),
  [SEARCH_FIELD]: search
})

// Error summary context for a single message. A message about the search term
// itself links to (and is shown on) the field; anything else is summary-only.
function errorContext(t, message, { onField = false } = {}) {
  return {
    pageTitle: `${t('common.errorPrefix')} ${t(app.pageTitle)}`,
    errorList: [
      onField ? { text: message, href: `#${SEARCH_FIELD}` } : { text: message }
    ],
    errors: onField
      ? {
          [SEARCH_FIELD]: {
            text: message,
            visuallyHiddenText: t('common.errorVisuallyHidden')
          }
        }
      : {}
  }
}

// Uses the configured prefix, so it is built per request.
const invalidReferenceMessage = (t) =>
  t('search.errors.invalidReference', { example: exampleReference() })

// A 400 on a reference is the backend rejecting its format. A free-text term is
// already bounded to what the backend accepts, so any other 400 is unexpected
// and shown as a service problem.
function apiErrorContext(t, statusCode, isReference) {
  if (statusCode === statusCodes.badRequest && isReference) {
    return errorContext(t, invalidReferenceMessage(t), { onField: true })
  }
  if (statusCode === statusCodes.forbidden) {
    return errorContext(t, t('search.errors.forbidden'))
  }
  return errorContext(t, t('common.serviceUnavailable'))
}

const handleApiError = (err, request, h, { search, isReference }) =>
  backendErrorResponse(err, request, h, {
    label: 'Search',
    render: (statusCode) =>
      h.view(VIEW, {
        ...pageContext(search),
        ...apiErrorContext(getTranslator(request), statusCode, isReference)
      })
  })

// Search the register (Search API). No term in the query is the initial visit,
// so only the form is shown.
export const searchController = {
  async handler(request, h) {
    const { [SEARCH_FIELD]: search, page } = request.query

    if (search === undefined) {
      return h.view(VIEW, pageContext())
    }

    const t = getTranslator(request)
    // As the layout's langUrl: links stay as they are without a language in the URL.
    const lang = request.app?.lang

    try {
      const token = getForwardedToken(request)
      const { operators, pagination } = await searchRegister({
        query: search,
        page,
        token,
        t
      })

      const { totalPages, totalRecords } = pagination

      if (totalPages > 0 && page > totalPages) {
        return h.redirect(pageHref(search, totalPages))
      }

      return h.view(VIEW, {
        ...pageContext(search),
        ...(totalPages > 1 && {
          pageTitle: t('search.pageTitleWithPage', { page, totalPages })
        }),
        operators,
        resultRows: buildResultRows(operators, t),
        totalRecords,
        pagination: buildPagination(search, pagination, { t, lang })
      })
    } catch (err) {
      return handleApiError(err, request, h, { search, isReference: false })
    }
  }
}

// Export one registration as CSV (Export API), linked from each result card.
// The backend builds the CSV; this forwards the officer's token and passes the
// file through. A value that isn't a reference shows the format error on the
// search page, as does any API error.
export const exportController = {
  async handler(request, h) {
    const search = request.query.reference
    const reference = toReference(search)

    if (!reference) {
      const t = getTranslator(request)

      return h.view(VIEW, {
        ...pageContext(search),
        ...errorContext(t, invalidReferenceMessage(t), { onField: true })
      })
    }

    try {
      const csv = await fetchExport(reference, getForwardedToken(request))

      return h
        .response(csv)
        .type('text/csv; charset=utf-8')
        .header(
          'content-disposition',
          `attachment; filename="ocr-registration-${reference}.csv"`
        )
    } catch (err) {
      return handleApiError(err, request, h, { search, isReference: true })
    }
  }
}
