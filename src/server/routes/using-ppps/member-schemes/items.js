// `text` and `hint.text` hold keys into the locale files (see common/helpers/i18n.js).
export const memberSchemesItems = [
  {
    value: 'red-tractor',
    text: 'usingPpps.memberSchemes.items.redTractor',
    hint: {
      text: 'usingPpps.memberSchemes.itemHints.redTractor'
    }
  },
  {
    value: 'leaf',
    text: 'usingPpps.memberSchemes.items.leaf',
    hint: {
      text: 'usingPpps.memberSchemes.itemHints.leaf'
    }
  },
  {
    value: 'soil-association-organic',
    text: 'usingPpps.memberSchemes.items.soilAssociationOrganic',
    hint: {
      text: 'usingPpps.memberSchemes.itemHints.soilAssociationOrganic'
    }
  },
  {
    value: 'sqc',
    text: 'usingPpps.memberSchemes.items.sqc',
    hint: {
      text: 'usingPpps.memberSchemes.itemHints.sqc'
    }
  }
]

export const memberSchemesValues = memberSchemesItems.map((item) => item.value)
