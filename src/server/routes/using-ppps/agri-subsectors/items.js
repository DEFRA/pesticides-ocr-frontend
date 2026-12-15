// `text` holds keys into the locale files (see common/helpers/i18n.js).
export const agriSubsectorsItems = [
  { value: 'arable', text: 'usingPpps.agriSubsectors.items.arable' },
  { value: 'outdoor-vegetables', text: 'usingPpps.agriSubsectors.items.outdoorVegetables' },
  { value: 'grasslands-fodder', text: 'usingPpps.agriSubsectors.items.grasslandsFodder' },
  { value: 'potatoes', text: 'usingPpps.agriSubsectors.items.potatoes' }
]

export const agriSubsectorsValues = agriSubsectorsItems.map((item) => item.value)
