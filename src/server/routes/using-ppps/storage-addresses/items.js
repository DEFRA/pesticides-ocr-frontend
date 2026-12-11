export const ADD_ANOTHER = 'yes'

// `text` is a key into the locale files (see common/helpers/i18n.js).
export const addAnotherItems = [
  { value: ADD_ANOTHER, text: 'usingPpps.storageAddresses.items.yes' },
  { value: 'no', text: 'usingPpps.storageAddresses.items.no' }
]

export const addAnotherValues = addAnotherItems.map((item) => item.value)
