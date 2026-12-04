import path from 'node:path'
import { readFileSync } from 'node:fs'

import { buildAccount } from '@defra/hapi-oidc-auth'

import { config } from '#/config/config.js'
import { isCaseOfficerPage } from '#/server/common/helpers/case-officer-pages.js'
import { buildNavigation } from './build-navigation.js'
import { createLogger } from '#/server/common/helpers/logging/logger.js'
import { getBackLink, getFormAction } from '#/server/common/helpers/journey-navigation.js'

const logger = createLogger()
const assetPath = config.get('assetPath')
const manifestPath = path.join(
  config.get('root'),
  '.public/.vite/manifest.json'
)

let viteManifest

export function context(request) {
  if (config.get('isProduction') && !viteManifest) {
    try {
      viteManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
    } catch (error) {
      logger.error(`Vite ${path.basename(manifestPath)} not found`)
    }
  }

  const caseOfficerPage = isCaseOfficerPage(request?.path)

  return {
    assetPath: `${assetPath}/assets`,
    serviceName: config.get('serviceName'),
    serviceUrl: '/',
    // Google Tag Manager + cookie banner (EQ-388/EQ-363) render only when
    // analytics is enabled — production by default, or ANALYTICS_ENABLED=true to
    // exercise it locally. The container id is config-driven (per environment).
    analyticsEnabled: config.get('analytics.enabled') && !caseOfficerPage,
    analyticsGtmId: config.get('analytics.gtmId'),
    feedbackSurveyUrl: caseOfficerPage
      ? undefined
      : config.get('feedbackSurveyUrl'),
    breadcrumbs: [],
    account: buildAccount(request),
    navigation: buildNavigation(request),
    // { <flagName>: boolean } - use as `{% if featureFlags.registerSearch %}`.
    featureFlags: request?.featureFlags?.all() ?? {},
    pageTitle: request?.route?.settings?.app?.pageTitle,
    items: request?.route?.settings?.app?.items,
    backLink: getBackLink(request),
    formAction: getFormAction(request),
    getAssetPath(asset) {
      if (!config.get('isProduction')) {
        return `${assetPath}/${asset}`
      }

      const viteAssetPath = viteManifest?.[asset]?.file
      return `${assetPath}/${viteAssetPath ?? asset}`
    }
  }
}
