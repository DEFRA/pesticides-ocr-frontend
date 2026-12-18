import { serviceMetricsController } from './controller.js'
import { app } from './options.js'
import { STAFF_ACTION } from '#/server/common/constants/staff-actions.js'
import { requireAction } from '#/server/common/helpers/staff-actions.js'

export const serviceMetrics = {
  plugin: {
    name: 'service-metrics',
    register(server) {
      server.route({
        method: 'GET',
        path: '/dashboard/metrics',
        ...serviceMetricsController,
        options: {
          app,
          pre: [{ method: requireAction(STAFF_ACTION.METRICS) }]
        }
      })
    }
  }
}
