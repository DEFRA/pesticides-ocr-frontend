import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import {
  flattenLocale as flatten,
  LANGUAGES,
  LOCALES_DIR,
  loadLocale,
  placeholdersIn as placeholders
} from '#/server/common/helpers/i18n.js'

const SRC_DIR = path.resolve(LOCALES_DIR, '../../..')

const sourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      return sourceFiles(entryPath)
    }
    return /\.(njk|js)$/.test(entry.name) && !entry.name.endsWith('.test.js') ? [entryPath] : []
  })

const english = new Map(flatten(loadLocale('en')))
// Each translation is compared with the English.
const TRANSLATIONS = LANGUAGES.filter((lang) => lang !== 'en')

describe('#locales', () => {
  test.each(TRANSLATIONS)('%s has the same files as en', (lang) => {
    expect(readdirSync(path.join(LOCALES_DIR, lang))).toEqual(readdirSync(path.join(LOCALES_DIR, 'en')))
  })

  test.each(TRANSLATIONS)('%s has exactly the same keys as en, all with text', (lang) => {
    const texts = new Map(flatten(loadLocale(lang)))

    expect([...texts.keys()].sort()).toEqual([...english.keys()].sort())
    for (const [key, text] of texts) {
      expect(typeof text, key).toBe('string')
    }
  })

  // A translation that drops or renames {count} would show the placeholder.
  test.each(TRANSLATIONS)('%s keeps the same {placeholders} as en', (lang) => {
    for (const [key, text] of flatten(loadLocale(lang))) {
      expect(placeholders(text), key).toEqual(placeholders(english.get(key)))
    }
  })

  // Catches a page that asks for text no one has added, which would show the key.
  test('every key used in the code is in en', () => {
    const areas = [...new Set([...english.keys()].map((key) => key.split('.')[0]))]
    // A quoted key starting with an area, not an object key (Joi message codes).
    const keyPattern = new RegExp(`["'\`]((?:${areas.join('|')})\\.[\\w.]*\\w)["'\`](?!\\s*:)`, 'g')
    const missing = []

    for (const file of sourceFiles(SRC_DIR)) {
      const source = readFileSync(file, 'utf8')
      for (const [, key] of source.matchAll(keyPattern)) {
        const isJoiCode = source.includes(`helpers.error('${key}'`)
        if (!english.has(key) && !isJoiCode) {
          missing.push(`${key} (${path.relative(SRC_DIR, file)})`)
        }
      }
    }

    expect(missing).toEqual([])
  })
})
