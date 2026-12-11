// English and Welsh text. Every user-facing string lives in
// src/server/common/locales/<lang>/<area>.json. The file name is the key's
// first part, then page, then text: `qualifyingQuestions.businessName.heading`
// is in qualifying-questions.json. See the README's "Page text (English and
// Welsh)" section.

import { readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// require() reads JSON through Node itself, so a test that mocks node:fs
// (e.g. for the Vite manifest) still gets the real text.
const require = createRequire(import.meta.url)

export const DEFAULT_LANGUAGE = 'en'

export const LOCALES_DIR = fileURLToPath(new URL('../locales', import.meta.url))

const camelCase = (name) => name.replace(/-([a-z])/g, (dashAndLetter) => dashAndLetter[1].toUpperCase())

// { qualifyingQuestions: {...}, common: {...} } from locales/<lang>/*.json.
export function loadLocale(lang) {
  const dir = path.join(LOCALES_DIR, lang)

  return Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .map((file) => [camelCase(path.basename(file, '.json')), require(path.join(dir, file))])
  )
}

const LOCALES = { en: loadLocale('en'), cy: loadLocale('cy') }

// [['common.continue', 'Continue'], ...] for every text in a locale, in file order.
export const flattenLocale = (node, prefix = '') =>
  Object.entries(node).flatMap(([name, value]) =>
    value && typeof value === 'object' ? flattenLocale(value, `${prefix}${name}.`) : [[`${prefix}${name}`, value]]
  )

// The {placeholder} names in a text, sorted, e.g. 'count,limit'.
export const placeholdersIn = (text) =>
  [...String(text).matchAll(/\{(\w+)\}/g)]
    .map(([, name]) => name)
    .sort((first, second) => first.localeCompare(second))
    .join(',')

export const LANGUAGES = Object.keys(LOCALES)

const lookUp = (locale, key) =>
  String(key)
    .split('.')
    .reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), locale)

// `{name}` in the text is replaced with params.name.
const fillIn = (text, params = {}) =>
  text.replace(/\{(\w+)\}/g, (placeholder, name) => (name in params ? String(params[name]) : placeholder))

// The text for `key` in `lang`, falling back to English. A key that's in neither
// file is returned as it is, so text that isn't a key (a Joi default message,
// a value typed by the user) passes through unchanged.
export function translate(lang, key, params) {
  if (typeof key !== 'string') {
    return key
  }

  const text = lookUp(LOCALES[lang], key) ?? lookUp(LOCALES[DEFAULT_LANGUAGE], key)

  return typeof text === 'string' ? fillIn(text, params) : key
}

// English text, for code that runs without a page (and as a default).
export const english = (key, params) => translate(DEFAULT_LANGUAGE, key, params)

// The page's language, from the /en or /cy at the end of its URL (see
// plugins/language.js). Pages without one, such as the sign-in pages, are English.
export const getLanguage = (request) => request?.app?.lang ?? DEFAULT_LANGUAGE

export const getTranslator = (request) => {
  const lang = getLanguage(request)

  return (key, params) => translate(lang, key, params)
}

// Radio and checkbox items (items.js) hold keys rather than text in `text`,
// `hint.text` and `divider`. This swaps them for the page's text.
export function translateItems(items, t) {
  return items?.map((item) => ({
    ...item,
    ...(item.text !== undefined && { text: t(item.text) }),
    ...(item.divider !== undefined && { divider: t(item.divider) }),
    ...(item.hint?.text !== undefined && { hint: { ...item.hint, text: t(item.hint.text) } })
  }))
}
