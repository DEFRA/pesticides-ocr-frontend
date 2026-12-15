// Where in Great Britain an address is. The views call it the country.
// `text` is a key into the locale files (see helpers/i18n.js).
export const regionItems = [
  { value: 'england', text: 'regions.england' },
  { value: 'scotland', text: 'regions.scotland' },
  { value: 'wales', text: 'regions.wales' }
]

export const regionValues = regionItems.map((item) => item.value)
