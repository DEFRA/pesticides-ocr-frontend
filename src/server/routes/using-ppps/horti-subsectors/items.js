// `text` holds keys into the locale files (see common/helpers/i18n.js).
export const hortiSubsectorsItems = [
  { value: 'edible-protected', text: 'usingPpps.hortiSubsectors.items.edibleProtected' },
  { value: 'orchards', text: 'usingPpps.hortiSubsectors.items.orchards' },
  { value: 'ornamentals', text: 'usingPpps.hortiSubsectors.items.ornamentals' },
  { value: 'soft-fruits', text: 'usingPpps.hortiSubsectors.items.softFruits' },
  { value: 'viticulture', text: 'usingPpps.hortiSubsectors.items.viticulture' }
]

export const hortiSubsectorsValues = hortiSubsectorsItems.map((item) => item.value)
