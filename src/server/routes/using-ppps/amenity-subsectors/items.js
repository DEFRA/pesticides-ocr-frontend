// `text` holds keys into the locale files (see common/helpers/i18n.js).
export const amenitySubsectorsItems = [
  { value: 'gardens-lawncare', text: 'usingPpps.amenitySubsectors.items.gardensLawncare' },
  { value: 'infrastructure-transport', text: 'usingPpps.amenitySubsectors.items.infrastructureTransport' },
  { value: 'site-property-maintenance', text: 'usingPpps.amenitySubsectors.items.sitePropertyMaintenance' },
  { value: 'sports-public-amenity', text: 'usingPpps.amenitySubsectors.items.sportsPublicAmenity' }
]

export const amenitySubsectorsValues = amenitySubsectorsItems.map((item) => item.value)
