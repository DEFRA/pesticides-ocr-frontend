import {
  applyCsv,
  exportRows,
  NEEDS_TRANSLATION,
  parseCsv,
  toCsv
} from './translations.js'

const en = {
  common: { continue: 'Continue', back: 'Back' },
  search: { resultCount: '{count} results', hint: 'Use a reference, like "PPP-1", or a name' }
}

const cy = structuredClone(en)
cy.common.back = 'Yn ôl'

const csvFor = (rows) => toCsv(rows)

describe('#translations', () => {
  test('exports each English text with its Welsh, marking what is untranslated', () => {
    expect(exportRows(en, cy)).toEqual([
      ['common.continue', 'common.json', 'Continue', 'Continue', NEEDS_TRANSLATION],
      ['common.back', 'common.json', 'Back', 'Yn ôl', ''],
      ['search.resultCount', 'search.json', '{count} results', '{count} results', NEEDS_TRANSLATION],
      ['search.hint', 'search.json', 'Use a reference, like "PPP-1", or a name', 'Use a reference, like "PPP-1", or a name', NEEDS_TRANSLATION]
    ])
  })

  test('marks the Welsh language link description as untranslated until it is', () => {
    const description = (welsh) =>
      exportRows(
        { languageNavigation: { changeLanguage: 'Change the language to English' } },
        { languageNavigation: { changeLanguage: welsh } }
      )[0][4]

    expect(description('Change the language to Welsh')).toBe(NEEDS_TRANSLATION)
    expect(description("Newid yr iaith i'r Gymraeg")).toBe('')
  })

  // As Excel saves it: a byte order mark, quoted cells, a line break in a cell.
  test('reads back what it writes, including commas, quotes and line breaks', () => {
    const rows = [['search.hint', 'search.json', 'a, "b"', 'llinell 1\nllinell 2', '']]

    expect(parseCsv(toCsv(rows))).toEqual([['Key', 'File', 'English', 'Welsh', 'Status'], ...rows])
  })

  test('imports the Welsh, leaving empty cells as they were', () => {
    const csv = csvFor([
      ['common.continue', 'common.json', 'Continue', 'Parhau', ''],
      ['common.back', 'common.json', 'Back', '', ''],
      ['search.resultCount', 'search.json', '{count} results', '{count} canlyniad', '']
    ])

    const result = applyCsv(csv, en, cy)

    expect(result.changed).toBe(2)
    expect(result.cy.common).toEqual({ continue: 'Parhau', back: 'Yn ôl' })
    expect(result.cy.search.resultCount).toBe('{count} canlyniad')
    expect(cy.common.continue).toBe('Continue')
  })

  test('imports nothing when a row has a problem', () => {
    const csv = csvFor([
      ['common.continue', 'common.json', 'Continue', 'Parhau', ''],
      ['search.resultCount', 'search.json', '{count} results', '{nifer} canlyniad', ''],
      ['common.missing', 'common.json', '', 'Rhywbeth', '']
    ])

    expect(applyCsv(csv, en, cy)).toEqual({
      errors: [
        'Row 3 (search.resultCount): the Welsh must keep the placeholders in {braces} from the English',
        'Row 4: "common.missing" is not a key in the English text'
      ]
    })
  })

  test('reports a file that is not valid CSV rather than importing it', () => {
    expect(applyCsv('Key,Welsh\r\ncommon.back,"Yn ôl"x\r\n', en, cy).errors).toEqual([
      "The file isn't valid CSV near character 31"
    ])
  })

  test('reads Excel files with \\n line endings and a final row without one', () => {
    expect(parseCsv('Key,Welsh\ncommon.back,Yn ôl\ncommon.continue,')).toEqual([
      ['Key', 'Welsh'],
      ['common.back', 'Yn ôl'],
      ['common.continue', '']
    ])
  })

  test('needs the Key and Welsh columns', () => {
    expect(applyCsv('Name,Text\r\na,b\r\n', en, cy).errors).toEqual([
      'The first row must have the columns Key, File, English, Welsh, Status'
    ])
  })
})
