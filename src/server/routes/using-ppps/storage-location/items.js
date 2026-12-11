import { businessAddressLines } from '#/server/common/helpers/answer-lines.js'
import { english } from '#/server/common/helpers/i18n.js'

export const MAIN_ADDRESS = 'main-address'
export const ANOTHER_ADDRESS = 'another-address'

export const storageLocationValues = [MAIN_ADDRESS, ANOTHER_ADDRESS]

// The main address option names the business address saved earlier (its first
// line, in or outside Great Britain), so the items are built from the answers
// rather than fixed. The text comes from the locale files (see
// common/helpers/i18n.js); t gives the page's text.
export function storageLocationItemsFor(formSession = {}, t = english) {
  const [addressLine1] = businessAddressLines(formSession.address)

  return [
    {
      value: MAIN_ADDRESS,
      text: addressLine1
        ? t('usingPpps.storageLocation.items.mainAddressAt', { addressLine1 })
        : t('usingPpps.storageLocation.items.mainAddress')
    },
    {
      value: ANOTHER_ADDRESS,
      text: t('usingPpps.storageLocation.items.anotherAddress')
    }
  ]
}
