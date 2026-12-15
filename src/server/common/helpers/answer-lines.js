import { regionItems } from '#/server/common/constants/regions.js'
import { english } from './i18n.js'

export function toLines(...values) {
  return values.filter((value) => value !== undefined && value !== '')
}

// Items hold keys into the locale files; t gives the page's text for them.
export function labelsFor(items, values, t = english) {
  return toLines(...[values ?? []].flat()).map((value) => {
    const item = items.find((option) => option.value === value)

    return item ? t(item.text) : value
  })
}

export function addressLines(address = {}, t = english) {
  return toLines(
    address['addressLine1'],
    address['addressLine2'],
    address['addressTown'],
    address['addressCounty'],
    address['addressPostcode'],
    // The region is a code (england, scotland, wales); the view calls it the country.
    ...labelsFor(regionItems, address['addressRegion'], t)
  )
}

// A main business address outside Great Britain is kept as the text typed in
// (see business-address/international) rather than as address fields.
export const isInternationalAddress = (address) =>
  typeof address?.['internationalAddress'] === 'string'

// One line per line typed in, with blank lines dropped.
export const internationalAddressLines = (text = '') =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')

// The main business address's lines, whichever way it was given.
export const businessAddressLines = (address = {}, t = english) =>
  isInternationalAddress(address)
    ? internationalAddressLines(address['internationalAddress'])
    : addressLines(address, t)
