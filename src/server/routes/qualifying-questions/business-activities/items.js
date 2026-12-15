export const USING = 'using'
export const SELLING = 'selling'

// `text` is a key into the locale files (see common/helpers/i18n.js).
export const businessActivityItems = [
  { value: USING, text: 'qualifyingQuestions.businessActivities.items.using' },
  { value: SELLING, text: 'qualifyingQuestions.businessActivities.items.selling' }
]

export const businessActivityValues = businessActivityItems.map(
  (item) => item.value
)
