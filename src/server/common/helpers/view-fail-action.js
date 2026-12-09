import { buildErrorSummary } from './build-error-summary.js'
import { getTranslator } from './i18n.js'

export function viewFailAction(view, buildContext = () => ({})) {
  return function failAction(request, h, error) {
    const viewContext = {
      ...buildContext(request),
      ...buildErrorSummary(error, getTranslator(request)),
      values: request.payload
    }

    return h.view(view, viewContext).takeover()
  }
}
