// Welsh translation files for the translator: export the text as a CSV
// spreadsheet, and import the Welsh back into src/server/common/locales/cy.
//
//   npm run translations:export [-- welsh-translations.csv]
//   npm run translations:import -- welsh-translations.csv
//
// See the README's "Page text (English and Welsh)" section.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  flattenLocale as flatten,
  LOCALES_DIR,
  loadLocale,
  placeholdersIn as placeholders
} from '#/server/common/helpers/i18n.js'

export const COLUMNS = ['Key', 'File', 'English', 'Welsh', 'Status']
export const NEEDS_TRANSLATION = 'Needs translation'
export const DEFAULT_FILE = 'welsh-translations.csv'

// Excel needs the byte order mark to read Welsh letters such as ŵ and ŷ.
const BYTE_ORDER_MARK = '\uFEFF'

const kebabCase = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

const fileFor = (key) => `${kebabCase(key.split('.')[0])}.json`

// Welsh text that is English on purpose until it's translated, but isn't the
// same as the English file's: the Welsh link says "…to Welsh", not "…to English".
const ENGLISH_IN_WELSH_FILE = {
  'languageNavigation.changeLanguage': 'Change the language to Welsh'
}

const isTranslated = (key, english, welsh) =>
  welsh !== '' && welsh !== english && welsh !== ENGLISH_IN_WELSH_FILE[key]

// One row per English text, with the Welsh beside it. Welsh that is still
// English is marked, so the translator can see what's left.
export function exportRows(en, cy) {
  const welsh = new Map(flatten(cy))

  return flatten(en).map(([key, english]) => {
    const text = welsh.get(key) ?? ''
    return [key, fileFor(key), english, text, isTranslated(key, english, text) ? '' : NEEDS_TRANSLATION]
  })
}

const csvCell = (value) => {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export const toCsv = (rows) =>
  BYTE_ORDER_MARK + [COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'

// A cell, a comma, a line break (\r\n, \n or \r) or the end. A quoted cell may
// hold commas, line breaks and quotes written twice (""), as in RFC 4180.
const CSV_TOKEN = /"((?:[^"]|"")*)"|([^",\r\n]*)/y
const CSV_SEPARATOR = /,|\r\n|\n|\r|$/y

const readToken = (pattern, input, position) => {
  pattern.lastIndex = position
  const match = pattern.exec(input)
  return { match, next: pattern.lastIndex }
}

export function parseCsv(text) {
  const input = text.replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let position = 0

  while (position < input.length) {
    const cell = readToken(CSV_TOKEN, input, position)
    const [, quoted, plain] = cell.match
    row.push(quoted === undefined ? plain : quoted.replaceAll('""', '"'))

    const separator = readToken(CSV_SEPARATOR, input, cell.next)
    if (!separator.match) {
      throw new Error(`The file isn't valid CSV near character ${cell.next + 1}`)
    }
    position = separator.next
    if (separator.match[0] !== ',') {
      rows.push(row)
      row = []
    }
  }
  // A comma at the very end leaves an empty last cell.
  if (row.length) {
    rows.push([...row, ''])
  }

  return rows.filter((cells) => cells.some((value) => value.trim() !== ''))
}

const setText = (locale, key, text) => {
  const parts = key.split('.')
  const last = parts.pop()
  parts.reduce((node, part) => node[part], locale)[last] = text
}

// The Welsh locale with the spreadsheet's Welsh in it, or the problems found.
// Nothing is changed if there's a problem, so a file is never half imported.
// An empty Welsh cell leaves that text as it is.
export function applyCsv(csvText, en, cy) {
  let parsed
  try {
    parsed = parseCsv(csvText)
  } catch (error) {
    return { errors: [error.message] }
  }

  const [header = [], ...rows] = parsed
  const column = Object.fromEntries(COLUMNS.map((name) => [name, header.indexOf(name)]))

  if (column.Key === -1 || column.Welsh === -1) {
    return { errors: [`The first row must have the columns ${COLUMNS.join(', ')}`] }
  }

  const english = new Map(flatten(en))
  const updated = structuredClone(cy)
  const errors = []
  let changed = 0

  rows.forEach((cells, index) => {
    const line = index + 2
    const key = cells[column.Key]?.trim()
    const welsh = cells[column.Welsh] ?? ''

    if (!english.has(key)) {
      errors.push(`Row ${line}: "${key}" is not a key in the English text`)
    } else if (welsh.trim() === '') {
      // Not translated yet.
    } else if (placeholders(welsh) !== placeholders(english.get(key))) {
      errors.push(`Row ${line} (${key}): the Welsh must keep the placeholders in {braces} from the English`)
    } else {
      setText(updated, key, welsh)
      changed++
    }
  })

  return errors.length ? { errors } : { cy: updated, changed }
}

export function writeLocale(lang, locale) {
  for (const [area, texts] of Object.entries(locale)) {
    writeFileSync(path.join(LOCALES_DIR, lang, fileFor(area)), `${JSON.stringify(texts, null, 2)}\n`)
  }
}

function main([command, file = DEFAULT_FILE]) {
  const en = loadLocale('en')
  const cy = loadLocale('cy')

  if (command === 'export') {
    const rows = exportRows(en, cy)
    writeFileSync(file, toCsv(rows))
    const left = rows.filter((row) => row[4] === NEEDS_TRANSLATION).length
    console.log(`Wrote ${rows.length} texts to ${file} (${left} need translating)`)
    return 0
  }

  if (command === 'import') {
    const result = applyCsv(readFileSync(file, 'utf8'), en, cy)
    if (result.errors) {
      console.error(`Nothing imported. Fix these in ${file} and run it again:\n${result.errors.join('\n')}`)
      return 1
    }
    writeLocale('cy', result.cy)
    console.log(`Imported ${result.changed} Welsh texts from ${file}`)
    return 0
  }

  console.error('Use: translations.js export [file.csv] | import <file.csv>')
  return 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
