import { businessActivityItems } from '../../../qualifying-questions/business-activities/items.js'
import { memberSchemesItems } from '#/server/routes/using-ppps/member-schemes/items.js'
import { whoAppliesItems } from '#/server/routes/using-ppps/who-applies/items.js'
import { pppSectorsItems } from '#/server/routes/using-ppps/ppp-sectors/items.js'
import { agriSubsectorsItems } from '#/server/routes/using-ppps/agri-subsectors/items.js'
import { amenitySubsectorsItems } from '#/server/routes/using-ppps/amenity-subsectors/items.js'
import { hortiSubsectorsItems } from '#/server/routes/using-ppps/horti-subsectors/items.js'
import { storingItems } from '#/server/routes/using-ppps/storing/items.js'
import { MAIN_ADDRESS } from '#/server/routes/using-ppps/storage-location/items.js'
import { usingQuantityText } from '#/server/routes/using-ppps/quantity/items.js'
import { getUsingPPPsAnswers } from '#/server/common/helpers/using-ppps-answers.js'
import {
  addressLines,
  businessAddressLines,
  isInternationalAddress,
  labelsFor,
  toLines
} from '#/server/common/helpers/answer-lines.js'
import { INTERNATIONAL_ADDRESS_PAGE } from '#/server/common/constants/address-pages.js'
import { english } from '#/server/common/helpers/i18n.js'

function hasValue(value) {
  return Array.isArray(value) ? value.length > 0 : value !== undefined
}

function withValues(answers) {
  return Object.fromEntries(
    Object.entries(answers).filter(([, value]) => hasValue(value))
  )
}

function memberSchemeLines(memberSchemes, t) {
  if (memberSchemes === undefined) {
    return []
  }

  const labels = labelsFor(memberSchemesItems, memberSchemes, t)

  return labels.length > 0 ? labels : [t('checkConfirm.checkAnswers.noSchemes')]
}

// Each place PPPs are stored, in the order the pages ask about them: the main
// business address, each other address, then the third party storing them.
function storeLocations(usingPPPs, t) {
  const contact = usingPPPs.storageContact
  const mainAddress = [usingPPPs['storageLocation'] ?? []].flat().includes(MAIN_ADDRESS)
    ? [
        {
          lines: [t('checkConfirm.checkAnswers.atMainAddress')],
          href: '/using-ppps/storage-location?change=true'
        }
      ]
    : []
  const otherAddresses = (usingPPPs['ownStorageAddresses'] ?? []).map((address) => ({
    lines: addressLines(address, t),
    href: '/using-ppps/storage-addresses?change=true'
  }))
  const thirdParty = contact
    ? [
        {
          lines: toLines(
            contact['contactName'],
            contact['contactJobTitle'],
            contact['businessName'],
            contact['contactTelephone'],
            contact['contactEmail']
          ),
          href: '/using-ppps/third-party-storage-contact?change=true'
        }
      ]
    : []

  return [...mainAddress, ...otherAddresses, ...thirdParty]
}

// t gives the page's text for the answers' labels (items hold keys).
export function buildAnswers(formData = {}, t = english) {
  const contact = formData['primaryContact'] ?? {}
  const usingPPPs = getUsingPPPsAnswers(formData)

  return withValues({
    businessActivities: labelsFor(businessActivityItems, formData['businessActivities'], t),
    businessName: toLines(formData['businessName']),
    address: businessAddressLines(formData.address, t),
    // Change goes back to the page the address was given on.
    addressChangePage: isInternationalAddress(formData.address) ? INTERNATIONAL_ADDRESS_PAGE : undefined,
    contactName: toLines(contact['contactName']),
    contactJobTitle: toLines(contact['contactJobTitle']),
    contactTelephone: toLines(contact['contactTelephone']),
    contactEmail: toLines(contact['contactEmail']),
    whoApplies: labelsFor(whoAppliesItems, usingPPPs['whoApplies'], t),
    contractorName: toLines(usingPPPs.contractor?.['contractorName']),
    contractorAddress: addressLines(usingPPPs.contractor?.address, t),
    professionalSectors: labelsFor(pppSectorsItems, usingPPPs['professionalSectors'], t),
    agriSubsectors: labelsFor(agriSubsectorsItems, usingPPPs['agriSubsectors'], t),
    amenitySubsectors: labelsFor(amenitySubsectorsItems, usingPPPs['amenitySubsectors'], t),
    hortiSubsectors: labelsFor(hortiSubsectorsItems, usingPPPs['hortiSubsectors'], t),
    memberSchemes: memberSchemeLines(usingPPPs['memberSchemes'], t),
    storing: labelsFor(storingItems, usingPPPs['storing'], t),
    storeLocations: storeLocations(usingPPPs, t),
    usingQuantity: toLines(usingQuantityText(usingPPPs['quantity'], t))
  })
}
