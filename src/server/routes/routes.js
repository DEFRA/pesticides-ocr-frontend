import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'
import { withFeatureFlag } from '#/server/plugins/feature-flags.js'
import { home } from './home/index.js'
import { cookies } from './cookies/index.js'
import { feedback } from './feedback/index.js'
import { dashboard } from './dashboard/index.js'
import { landing } from './landing/index.js'
import { search } from './search/index.js'
import { serviceMetrics } from './service-metrics/index.js'
import { start } from './qualifying-questions/start/index.js'
import { update } from './qualifying-questions/update/index.js'
import { businessActivities } from './qualifying-questions/business-activities/index.js'
import { businessName } from './qualifying-questions/business-name/index.js'
import { businessAddress } from './qualifying-questions/business-address/index.js'
import { businessAddressSelect } from './qualifying-questions/business-address/select/index.js'
import { businessAddressManual } from './qualifying-questions/business-address/manual/index.js'
import { businessAddressInternational } from './qualifying-questions/business-address/international/index.js'
import { businessContact } from './qualifying-questions/business-contact/index.js'
import { checkYourEmail } from './qualifying-questions/check-your-email/index.js'
import { verifyEmail } from './qualifying-questions/verify-email/index.js'
import { whoApplies } from './using-ppps/who-applies/index.js'
import { contractorAddress } from './using-ppps/contractor-address/index.js'
import { pppSectors } from './using-ppps/ppp-sectors/index.js'
import { agriSubsectors } from './using-ppps/agri-subsectors/index.js'
import { amenitySubsectors } from './using-ppps/amenity-subsectors/index.js'
import { hortiSubsectors } from './using-ppps/horti-subsectors/index.js'
import { memberSchemes } from './using-ppps/member-schemes/index.js'
import { storing } from './using-ppps/storing/index.js'
import { storageLocation } from './using-ppps/storage-location/index.js'
import { ownStorageAddress } from './using-ppps/own-storage-address/index.js'
import { ownStorageAddressSelect } from './using-ppps/own-storage-address/select/index.js'
import { ownStorageAddressManual } from './using-ppps/own-storage-address/manual/index.js'
import { storageAddresses } from './using-ppps/storage-addresses/index.js'
import { storageContact } from './using-ppps/third-party-storage-contact/index.js'
import { usingQuantity } from './using-ppps/quantity/index.js'
import { checkAnswers } from './check-confirm/check-answers/index.js'
import { confirmation } from './check-confirm/confirmation/index.js'
import { notEligible } from './qualifying-questions/not-eligible/index.js'

const { REGISTRATION_JOURNEY, EMAIL_VERIFICATION, REGISTRATION_UPDATE } = FEATURE_FLAGS

// Each feature's pages are gated by its flag (owned by the backend; see src/server/common/constants/feature-flags.js).
// A disabled page answers 404.
// Always on: home, cookies and the sign-in landing redirect, which hide their links to disabled features instead.
export const routes = [
  home,
  cookies,
  landing,
  withFeatureFlag(FEATURE_FLAGS.ADMIN_DASHBOARD, dashboard),
  withFeatureFlag(FEATURE_FLAGS.FEEDBACK, feedback),
  withFeatureFlag(FEATURE_FLAGS.REGISTER_SEARCH, search),
  withFeatureFlag(FEATURE_FLAGS.SERVICE_METRICS, serviceMetrics),
  withFeatureFlag(REGISTRATION_UPDATE, update),
  withFeatureFlag(EMAIL_VERIFICATION, checkYourEmail),
  withFeatureFlag(EMAIL_VERIFICATION, verifyEmail),
  ...[
    start,
    businessActivities,
    businessName,
    businessAddress,
    businessAddressSelect,
    businessAddressManual,
    businessAddressInternational,
    businessContact,
    whoApplies,
    contractorAddress,
    pppSectors,
    agriSubsectors,
    amenitySubsectors,
    hortiSubsectors,
    memberSchemes,
    storing,
    storageLocation,
    ownStorageAddress,
    ownStorageAddressSelect,
    ownStorageAddressManual,
    storageAddresses,
    storageContact,
    usingQuantity,
    checkAnswers,
    confirmation,
    notEligible
  ].map((routePlugin) => withFeatureFlag(REGISTRATION_JOURNEY, routePlugin))
]

export default routes
