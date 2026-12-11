import { config } from '#/config/config.js'
import { LANGUAGES } from './i18n.js'

// Every page's URL ends in its language: /business-name/en, /business-name/cy,
// and /en or /cy for the home page. These paths are not pages, so they keep
// their URLs: the platform health check, static files and the sign-in plugin's
// pages (its OIDC callback URL is registered with Entra).
const EXEMPT_PATHS = new Set(['/health', '/favicon.ico'])
const EXEMPT_PREFIXES = ['/public/', `${config.get('assetPath')}/`, '/auth/']

export const isLanguageExempt = (path) =>
  EXEMPT_PATHS.has(path) || EXEMPT_PREFIXES.some((prefix) => path.startsWith(prefix))

// { path, lang } with the language taken off the end, or lang undefined if there isn't one.
export function splitLanguage(path) {
  const lang = LANGUAGES.find((code) => path.endsWith(`/${code}`))

  return lang ? { path: path.slice(0, -lang.length - 1) || '/', lang } : { path }
}

// True for a path ending in a two-letter code that isn't a language we have, e.g. /business-name/fr or /business-name/EN.
export const endsInUnknownLanguage = (path) => /\/[a-z]{2}$/i.test(path) && !splitLanguage(path).lang

const isLocalPath = (url) => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')

// The URL with `/<lang>` added to the end of its path, before any query or
// fragment. Other sites' URLs, exempt paths and URLs that already end in a
// language are returned as they are.
export function withLanguage(url, lang) {
  if (!lang || !isLocalPath(url)) {
    return url
  }

  const end = url.search(/[?#]/)
  const path = end === -1 ? url : url.slice(0, end)
  const rest = url.slice(path.length)

  if (isLanguageExempt(path) || splitLanguage(path).lang) {
    return url
  }

  return `${path === '/' ? '' : path}/${lang}${rest}`
}
