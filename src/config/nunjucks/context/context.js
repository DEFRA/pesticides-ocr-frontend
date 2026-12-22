import path from 'node:path'
import { readFileSync } from 'node:fs'

import { buildAccount } from '@defra/hapi-oidc-auth'

import { config } from '#/config/config.js'
import { isCaseOfficerPage } from '#/server/common/helpers/case-officer-pages.js'
import { staffCan } from '#/server/common/helpers/staff-actions.js'
import { buildNavigation } from './build-navigation.js'
import { textHtml } from './text-html.js'
import { dateText } from '#/server/common/helpers/date-text.js'
import { createLogger } from '#/server/common/helpers/logging/logger.js'
import { getBackLink, getFormAction } from '#/server/common/helpers/journey-navigation.js'
import {
  getLanguage,
  getTranslator,
  LANGUAGES,
  translate,
  translateItems
} from '#/server/common/helpers/i18n.js'
import { withLanguage } from '#/server/common/helpers/language-path.js'

const logger = createLogger()
const assetPath = config.get('assetPath')
const manifestPath = path.join(
  config.get('root'),
  '.public/.vite/manifest.json'
)

let viteManifest

// The language navigation: each language's name and description come from its
// own locale file, so they're always in that language. Pages without a language
// in their URL (the sign-in pages) can't be switched, so they get none.
function buildLanguageNavigation(request, lang) {
  if (!lang) {
    return undefined
  }

  const page = `${request.path}${request.url?.search ?? ''}`

  return {
    ariaLabel: translate(lang, 'languageNavigation.ariaLabel'),
    items: LANGUAGES.map((itemLang) => ({
      text: translate(itemLang, 'languageNavigation.languageName'),
      lang: itemLang,
      href: withLanguage(page, itemLang),
      current: itemLang === lang,
      languageDescriptionText: translate(itemLang, 'languageNavigation.changeLanguage')
    }))
  }
}

export function context(request) {
  if (config.get('isProduction') && !viteManifest) {
    try {
      viteManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
    } catch (error) {
      logger.error(`Vite ${path.basename(manifestPath)} not found`)
    }
  }

  const caseOfficerPage = isCaseOfficerPage(request?.path)
  const lang = request?.app?.lang
  const t = getTranslator(request)
  const langUrl = (url) => withLanguage(url, lang)

  return {
    assetPath: `${assetPath}/assets`,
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
    staffCan: staffCan(request),
    pageTitle: request?.route?.settings?.app?.pageTitle,
    items: translateItems(request?.route?.settings?.app?.items, t),
    backLink: langUrl(getBackLink(request)),
    formAction: langUrl(getFormAction(request)),
    // The page's language (en or cy), from the end of its URL, for <html lang>.
    htmlLang: getLanguage(request),
    lang,
    languageNavigation: buildLanguageNavigation(request, lang),
    showLanguageLabel: config.get('showLanguageLabel'),
    // t('area.page.key', { name: value }) gives the page's text in its language.
    t,
    // The same, for the layout and its partials: the sign-in plugin's pages
    // extend the layout but pass their own `t`, which replaces the one above.
    appText: t,
    // tHtml('area.page.key', { link: linkHtml }) for text with a link in it.
    tHtml: textHtml(t),
    // dateText('2026-12-08') gives "8 December 2026" with the month in the page's language.
    dateText: (value) => dateText(value, t),
    // langUrl('/business-name?change=true') gives the link in the page's language.
    langUrl,
    getAssetPath(asset) {
      if (!config.get('isProduction')) {
        return `${assetPath}/${asset}`
      }

      const viteAssetPath = viteManifest?.[asset]?.file
      return `${assetPath}/${viteAssetPath ?? asset}`
    }
  }
}
