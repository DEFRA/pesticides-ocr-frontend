export const STORES_OWN = 'own'
export const STORES_THIRD_PARTY = 'third-party'
export const STORES_NOTHING = 'no'

// `text` holds keys into the locale files (see common/helpers/i18n.js).
export const storingItems = [
  {
    value: STORES_OWN,
    text: 'usingPpps.storing.items.own'
  },
  {
    value: STORES_THIRD_PARTY,
    text: 'usingPpps.storing.items.thirdParty'
  },
  {
    value: STORES_NOTHING,
    text: 'usingPpps.storing.items.no',
    behaviour: 'exclusive'
  }
]

export const storingValues = storingItems.map((item) => item.value)
