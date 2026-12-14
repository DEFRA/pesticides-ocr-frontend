// `text` and `hint.text` hold keys into the locale files (see common/helpers/i18n.js).
export const pppSectorsItems = [
  {
    value: 'agriculture',
    text: 'usingPpps.pppSectors.items.agriculture',
    hint: {
      text: 'usingPpps.pppSectors.itemHints.agriculture'
    }
  },
  {
    value: 'amenity',
    text: 'usingPpps.pppSectors.items.amenity',
    hint: {
      text: 'usingPpps.pppSectors.itemHints.amenity'
    }
  },
  {
    value: 'business-premises',
    text: 'usingPpps.pppSectors.items.businessPremises',
    hint: {
      text: 'usingPpps.pppSectors.itemHints.businessPremises'
    }
  },
  {
    value: 'forestry',
    text: 'usingPpps.pppSectors.items.forestry',
    hint: {
      text: 'usingPpps.pppSectors.itemHints.forestry'
    }
  },
  {
    value: 'horticulture',
    text: 'usingPpps.pppSectors.items.horticulture',
    hint: {
      text: 'usingPpps.pppSectors.itemHints.horticulture'
    }
  },
  {
    value: 'public-services',
    text: 'usingPpps.pppSectors.items.publicServices'
  },
  {
    value: 'schools-universities',
    text: 'usingPpps.pppSectors.items.schoolsUniversities'
  },
  {
    value: 'sports-clubs',
    text: 'usingPpps.pppSectors.items.sportsClubs'
  }
]

export const pppSectorsValues = pppSectorsItems.map((item) => item.value)
