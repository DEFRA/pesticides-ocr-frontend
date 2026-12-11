import { DEFAULT_LANGUAGE } from '#/server/common/helpers/i18n.js'
import { endsInUnknownLanguage, splitLanguage, withLanguage } from '#/server/common/helpers/language-path.js'

const FIRST_REDIRECT_STATUS = 300
const FIRST_CLIENT_ERROR_STATUS = 400

const isRedirect = (response) =>
  !response.isBoom && response.statusCode >= FIRST_REDIRECT_STATUS && response.statusCode < FIRST_CLIENT_ERROR_STATUS

// The page's language comes from the end of its URL, /en or /cy. It's taken
// off before routing, so routes are declared without it, and kept in
// request.app.lang for the views (see nunjucks/context/context.js).
function readLanguage(request, h) {
  // A request target Hapi can't read as a URL (e.g. OPTIONS *) has none. Hapi
  // answers it with a 400 after this hook.
  if (!request.url) {
    return h.continue
  }

  const { path, lang } = splitLanguage(request.path)

  if (lang) {
    request.app.lang = lang
    request.setUrl(`${path}${request.url.search}`)

    return h.continue
  }

  // A page asked for without a language opens in English. Only GETs are
  // redirected: a redirected form post would lose what was typed.
  const url = `${path}${request.url.search}`
  const englishUrl = withLanguage(url, DEFAULT_LANGUAGE)

  // withLanguage leaves a path such as //example.com alone, so it's never
  // turned into a redirect to another site.
  // A path ending in a two-letter code that isn't en or cy (/business-name/fr,
  // /business-name/EN) isn't redirected, so it is a 404 straight away.
  if (englishUrl !== url && !endsInUnknownLanguage(path) && ['get', 'head'].includes(request.method)) {
    return h.redirect(englishUrl).takeover()
  }

  return h.continue
}

// A page's redirects (to the next page, back to check answers) stay in its language.
function keepLanguageOnRedirect(request, h) {
  const { response } = request
  const { lang } = request.app

  if (lang && isRedirect(response) && response.headers.location) {
    response.location(withLanguage(response.headers.location, lang))
  }

  return h.continue
}

export const language = {
  plugin: {
    name: 'language',
    register(server) {
      server.ext('onRequest', readLanguage)
      server.ext('onPreResponse', keepLanguageOnRedirect)
    }
  }
}
