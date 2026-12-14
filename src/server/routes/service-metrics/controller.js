import { statusCodes } from '#/server/common/constants/status-codes.js'
import { backendErrorResponse } from '#/server/common/helpers/backend-error-response.js'
import { getForwardedToken } from '#/server/common/helpers/forwarded-token.js'
import { dateText } from '#/server/common/helpers/date-text.js'
import { getTranslator } from '#/server/common/helpers/i18n.js'
import { app } from './options.js'
import { fetchJourneyMetrics } from './metrics-client.js'

const VIEW = 'service-metrics/index'

const PERCENT = 100

const percentage = (rate, t) =>
  typeof rate === 'number'
    ? `${Math.round(rate * PERCENT)}%`
    : t('serviceMetrics.noStarts')

const numeric = (value) => ({ text: String(value), format: 'numeric' })

const toRow = (label, figures, t) => [
  { text: label },
  numeric(figures.starts),
  numeric(figures.registrations),
  numeric(figures.notEligible),
  numeric(figures.finished),
  numeric(figures.dropOuts),
  numeric(percentage(figures.completionRate, t)),
  numeric(figures.feedbackStarted),
  numeric(figures.feedbackReturned)
]

const toRows = (metrics, t) => [
  toRow(t('serviceMetrics.allTime'), metrics, t),
  ...metrics.byMonth.map((month) =>
    toRow(dateText(month.month, t), month, t)
  )
]

const errorView = (h, statusCode, t) =>
  h.view(VIEW, {
    pageTitle: `${t('common.errorPrefix')} ${t(app.pageTitle)}`,
    errorList: [
      {
        text:
          statusCode === statusCodes.forbidden
            ? t('serviceMetrics.errors.forbidden')
            : t('common.serviceUnavailable')
      }
    ]
  })

export const serviceMetricsController = {
  async handler(request, h) {
    const t = getTranslator(request)
    try {
      const metrics = await fetchJourneyMetrics(getForwardedToken(request))
      return h.view(VIEW, { rows: toRows(metrics, t) })
    } catch (err) {
      return backendErrorResponse(err, request, h, {
        label: 'Metrics',
        render: (statusCode) => errorView(h, statusCode, t)
      })
    }
  }
}
