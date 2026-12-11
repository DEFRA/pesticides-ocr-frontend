import { english } from './i18n.js'

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december'
]

// 'yyyy-mm-dd' or 'yyyy-mm', as stored.
const ISO_DATE = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/

const daysIn = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate()

// '2026-12-08' as "8 December 2026", and '2026-12' as "December 2026", with the
// month name from the locale files (common.months) so it can be translated.
// Anything else, including a day the month doesn't have, is returned as it is.
export function dateText(value, t = english) {
  const match = ISO_DATE.exec(String(value ?? ''))
  const month = match && MONTHS[Number(match[2]) - 1]
  const [, year, monthNumber, day] = match ?? []
  const validDay = day === undefined || (Number(day) >= 1 && Number(day) <= daysIn(year, monthNumber))

  if (!month || !validDay) {
    return value
  }

  const monthName = t(`common.months.${month}`)

  return day ? `${Number(day)} ${monthName} ${year}` : `${monthName} ${year}`
}
