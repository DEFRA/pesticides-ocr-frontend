// Maps stored registration documents onto the Operator contract the search
// results render (EQ-227, EQ-385).
//
// This used to live in the backend. It moved here when the backend's /operators
// API was folded into /search (EQ-366): search returns registrations as stored,
// and turning them into display text — labels, defaults, formatting — is a
// presentation concern, so it belongs on this side of the seam. That also keeps
// display strings out of an API other consumers share.

import { businessActivityItems } from '#/server/routes/qualifying-questions/business-activities/items.js'
import { usingQuantityText } from '#/server/routes/using-ppps/quantity/items.js'
import { regionItems } from '#/server/common/constants/regions.js'
import { english } from '#/server/common/helpers/i18n.js'
import {
  internationalAddressLines,
  isInternationalAddress
} from '#/server/common/helpers/answer-lines.js'

// --- POC mapping defaults --------------------------------------------------
// Fields the Operator contract needs but the register journey does not (yet)
// persist. These are the EQ-385 "data-model mapping" open decisions — confirm
// with HSE/Yankui before production. Isolated here so a decision changes one
// place.
//   - status:       no approval/status workflow exists; treated as Registered.
//   - region:       registrations made before the journey captured a region
//                   (England, Scotland or Wales) have none; left blank.
const DEFAULT_STATUS = 'Registered'

// The backend's status values, shown in the page's language. A value not listed
// here is shown as it is.
const STATUS_LABELS = {
  Registered: 'search.status.registered',
  Pending: 'search.status.pending',
  Suspended: 'search.status.suspended'
}
const DEFAULT_REGION = ''

const ISO_DATE_LENGTH = 10

// Coded value -> display label, taken from the journey's own option lists so the
// results show exactly what the applicant was asked and can't drift from it.
// Stored values are the register-form codes; unknown codes fall back to the raw
// value. The labels are keys into the locale files, so t gives the page's text.
const labelsByValue = (items) =>
  Object.fromEntries(items.map(({ value, text }) => [value, text]))

const BUSINESS_ACTIVITY_LABELS = labelsByValue(businessActivityItems)
// The journey no longer asks what happens at the address, but older
// registrations still carry these codes.
const REGION_LABELS = labelsByValue(regionItems)

const labelFor = (map, t) => (code) => (map[code] ? t(map[code]) : code)

// The quantity used in a typical year is stored as a band code; show its label
// with the unit, as check answers does. An unknown code falls back to the raw
// value, like the other labels.
function formatQuantity(quantity, t) {
  return usingQuantityText(quantity, t) ?? quantity ?? ''
}

// `submittedAt` (a Date, or its JSON string over the wire) -> yyyy-mm-dd,
// matching the contract's registeredDate.
function toIsoDate(value) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime())
    ? date.toISOString().slice(0, ISO_DATE_LENGTH)
    : ''
}

// The Operator contract carries only line1/town/postcode/region; the stored
// address.line2/county are intentionally dropped (not shown in the results).
// An address outside Great Britain is free text, so it all goes in line1.
function mapAddress(address = {}, t = english) {
  if (isInternationalAddress(address)) {
    return {
      line1: internationalAddressLines(address.internationalAddress).join(', '),
      town: '',
      postcode: '',
      region: DEFAULT_REGION
    }
  }

  return {
    line1: address.addressLine1 ?? '',
    town: address.addressTown ?? '',
    postcode: address.addressPostcode ?? '',
    region: labelFor(REGION_LABELS, t)(address.addressRegion ?? DEFAULT_REGION)
  }
}

function mapContact(contact = {}) {
  return {
    name: contact.contactName ?? '',
    email: contact.contactEmail ?? '',
    telephone: contact.contactTelephone ?? ''
  }
}

/**
 * Map a stored registration onto the Operator contract.
 *
 * Stored fields with no place in the contract are intentionally omitted:
 * address.line2/county (see mapAddress), and additionalAddresses /
 * professionalSectors / memberSchemes — see the EQ-385 data-model decision.
 *
 * @param {object} doc stored registration, as returned by the backend /search
 * @param {Function} [t] the page's translator (English by default)
 * @returns {import('./search-data.js').Operator}
 */
export function toOperatorView(doc = {}, t = english) {
  return {
    reference: doc.reference ?? '',
    businessName: doc.businessName ?? '',
    activities: (doc.businessActivities ?? []).map(
      labelFor(BUSINESS_ACTIVITY_LABELS, t)
    ),
    address: mapAddress(doc.address, t),
    contact: mapContact(doc.primaryContact),
    quantity: formatQuantity(doc.usingPPPs?.quantity, t),
    registeredDate: toIsoDate(doc.submittedAt),
    status: labelFor(STATUS_LABELS, t)(doc.status ?? DEFAULT_STATUS)
  }
}
