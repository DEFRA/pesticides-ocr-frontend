import { english } from '#/server/common/helpers/i18n.js'

// `text` and the unit hold keys into the locale files (see common/helpers/i18n.js).
const QUANTITY_UNIT = 'usingPpps.quantity.unit'

export const usingQuantityItems = [
  {
    value: '1-29',
    text: 'usingPpps.quantity.items.from1To29'
  },
  {
    value: '30-59',
    text: 'usingPpps.quantity.items.from30To59'
  },
  {
    value: '60-149',
    text: 'usingPpps.quantity.items.from60To149'
  },
  {
    value: '150-399',
    text: 'usingPpps.quantity.items.from150To399'
  },
  {
    value: '400-plus',
    text: 'usingPpps.quantity.items.from400Plus'
  }
]

export const usingQuantityValues = usingQuantityItems.map((item) => item.value)

// The band label with its unit, e.g. "60 to 149 litres or kilograms", or
// undefined for a value that isn't a band. t gives the page's text.
export function usingQuantityText(value, t = english) {
  const band = usingQuantityItems.find((item) => item.value === value)

  return band ? `${t(band.text)} ${t(QUANTITY_UNIT)}` : undefined
}
