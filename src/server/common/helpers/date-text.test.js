import { dateText } from './date-text.js'

describe('#dateText', () => {
  test('shows a date with its month name from the locale files', () => {
    expect(dateText('2026-12-08')).toBe('8 December 2026')
    expect(dateText('2028-02-29')).toBe('29 February 2028')
  })

  test('shows a month on its own', () => {
    expect(dateText('2026-01')).toBe('January 2026')
  })

  test("uses the page's translator for the month name", () => {
    expect(dateText('2026-12-08', (key) => `[${key}]`)).toBe('8 [common.months.december] 2026')
  })

  test('returns anything that is not a date as it is', () => {
    expect(dateText('2026-13-01')).toBe('2026-13-01')
    expect(dateText('2026-12-00')).toBe('2026-12-00')
    expect(dateText('2026-02-29')).toBe('2026-02-29')
    expect(dateText('2026-12-081')).toBe('2026-12-081')
    expect(dateText('2026-03-01T09:30:00.000Z')).toBe('2026-03-01T09:30:00.000Z')
    expect(dateText('soon')).toBe('soon')
    expect(dateText(undefined)).toBeUndefined()
  })
})
