import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { load } from 'cheerio'
import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  ADDRESS_SEARCH_PAGE,
  ADDRESS_MANUAL_PAGE,
  INTERNATIONAL_ADDRESS_PAGE
} from '#/server/common/constants/address-pages.js'
import {
  CHECK_ANSWERS_PAGE,
  CHECK_YOUR_EMAIL_PAGE,
  JOURNEY,
  OWN_STORAGE_ADDRESS_MANUAL_PAGE,
  OWN_STORAGE_ADDRESS_PAGE,
  STORAGE_ADDRESSES_PAGE
} from '#/server/common/helpers/journey.js'
import { pppSectorsValues } from '#/server/routes/using-ppps/ppp-sectors/items.js'
import { agriSubsectorsValues } from '#/server/routes/using-ppps/agri-subsectors/items.js'
import { amenitySubsectorsValues } from '#/server/routes/using-ppps/amenity-subsectors/items.js'
import { hortiSubsectorsValues } from '#/server/routes/using-ppps/horti-subsectors/items.js'
import { memberSchemesValues } from '#/server/routes/using-ppps/member-schemes/items.js'
import { ADD_ANOTHER } from '#/server/routes/using-ppps/storage-addresses/items.js'
import { getSessionCookie } from '#/test-helpers/session-helpers.js'
import { DEFAULT_LANGUAGE } from '#/server/common/helpers/i18n.js'
import { splitLanguage, withLanguage } from '#/server/common/helpers/language-path.js'
import { mockEmailVerification, useJourneyTokenSecret } from '#/test-helpers/email-verification-helpers.js'

vi.mock(import('#/server/common/helpers/email-verification-client.js'))

// Example submissions that between them take every branch of the journey. The
// backend has an identical copy and checks POST /register accepts each one; see
// contract/register-examples/README.md.
const EXAMPLES_DIR = fileURLToPath(new URL('../../../../../contract/register-examples', import.meta.url))

const examples = readdirSync(EXAMPLES_DIR)
  .filter((file) => file.endsWith('.json'))
  .map((file) => [path.basename(file, '.json'), JSON.parse(readFileSync(path.join(EXAMPLES_DIR, file), 'utf8'))])

const FIRST_PAGE = '/business-contact'
const MAX_STEPS = 60

// The route each example covers. Deleting or renaming one fails the test, and
// a new route means adding it here (and to the backend's copy).
const EXPECTED_EXAMPLES = [
  '01-selling-only',
  '02-using-standard',
  '03-selling-and-using',
  '04-contractor-applies',
  '05-other-sector',
  '06-newer-sectors',
  '07-forestry-only',
  '08-amenity-only',
  '09-all-subsector-pages',
  '10-other-scheme',
  '11-storage-addresses-and-third-party',
  '12-international-address'
]

// A checkbox page's form: the ticked codes, and an applicant's own answer from
// its Other box. The submission holds both in one list.
function checkboxesWithOther(name, codes) {
  return (answers) => {
    if (!answers) {
      return undefined
    }
    const ticked = answers.filter((answer) => codes.includes(answer))
    const other = answers.find((answer) => !codes.includes(answer))

    return {
      ...(ticked.length && { [name]: ticked }),
      ...(other && { [`${name}Other`]: other })
    }
  }
}

const usingAnswer = (name) => (submission) => {
  const answer = submission.usingPPPs?.[name]
  return answer === undefined ? undefined : { [name]: answer }
}

const fromUsing = (name, toForm) => (submission) => toForm(submission.usingPPPs?.[name])

// What the applicant enters on each page of the journey, from an example's
// submission. undefined means the example has no answer for that page.
const PAGE_ANSWERS = {
  [FIRST_PAGE]: (submission) => submission.primaryContact,
  '/business-name': (submission) => ({ businessName: submission.businessName }),
  '/business-activities': (submission) => ({ businessActivities: submission.businessActivities }),
  '/using-ppps/who-applies': usingAnswer('whoApplies'),
  '/using-ppps/contractor-address': fromUsing(
    'contractor',
    (contractor) => contractor && { contractorName: contractor.contractorName, ...contractor.address }
  ),
  '/using-ppps/ppp-sectors': fromUsing('professionalSectors', checkboxesWithOther('professionalSectors', pppSectorsValues)),
  '/using-ppps/agri-subsectors': fromUsing('agriSubsectors', checkboxesWithOther('agriSubsectors', agriSubsectorsValues)),
  '/using-ppps/amenity-subsectors': fromUsing(
    'amenitySubsectors',
    checkboxesWithOther('amenitySubsectors', amenitySubsectorsValues)
  ),
  '/using-ppps/horti-subsectors': fromUsing('hortiSubsectors', checkboxesWithOther('hortiSubsectors', hortiSubsectorsValues)),
  '/using-ppps/member-schemes': fromUsing('memberSchemes', checkboxesWithOther('memberSchemes', memberSchemesValues)),
  '/using-ppps/storing': usingAnswer('storing'),
  '/using-ppps/storage-location': usingAnswer('storageLocation'),
  '/using-ppps/third-party-storage-contact': fromUsing('storageContact', (contact) => contact),
  '/using-ppps/quantity': usingAnswer('quantity')
}

// The page's path without the language its URL ends in (/en).
const pathOf = (location) => splitLanguage(new URL(location, 'http://localhost').pathname).path
const inEnglish = (url) => withLanguage(url, DEFAULT_LANGUAGE)

// Every page the journey can send an applicant to, so a page added to the
// journey fails the coverage test until an example walks through it. The
// address search pages are left out: no lookup service is connected, so the
// walks type the addresses in on the manual pages instead.
const PAGES_TO_VISIT = [
  ...Object.keys(JOURNEY).filter((page) => page !== ADDRESS_SEARCH_PAGE),
  CHECK_YOUR_EMAIL_PAGE,
  ADDRESS_MANUAL_PAGE,
  INTERNATIONAL_ADDRESS_PAGE,
  OWN_STORAGE_ADDRESS_MANUAL_PAGE,
  CHECK_ANSWERS_PAGE
]

// A page's answers as a browser sends them: a form, with a checkbox field
// repeated for each box ticked, and a textarea's line breaks as CRLF.
function asForm(answers) {
  const form = new URLSearchParams()
  for (const [name, value] of Object.entries(answers)) {
    for (const item of [value].flat()) {
      form.append(name, typeof item === 'string' ? item.replace(/\r?\n/g, '\r\n') : item)
    }
  }
  return form.toString()
}

// The examples hold line breaks as LF, so the submission sent is compared with
// them after its CRLF line breaks (as a browser sends them) are made LF.
const withLfLineBreaks = (submission) => JSON.parse(JSON.stringify(submission).replaceAll('\\r\\n', '\\n'))

// Walks the journey as an applicant would: from the first page, answer the page
// the journey sends you to, until check answers. Adds each page requested to
// `visitedPages`. Returns the submission sent to POST /register.
async function walkJourney(server, submission, sent, visitedPages = new Set()) {
  const cookie = await getSessionCookie(server, FIRST_PAGE)
  const get = (url) => {
    visitedPages.add(pathOf(url))
    return server.inject({ method: 'GET', url: inEnglish(url), headers: { cookie } })
  }
  const post = (url, answers) => {
    visitedPages.add(pathOf(url))
    return server.inject({
      method: 'POST',
      url: inEnglish(url),
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      payload: asForm(answers)
    })
  }
  const storageAddresses = [...(submission.usingPPPs?.ownStorageAddresses ?? [])]
  let addedStorageAddresses = 0

  // The page the journey redirects to, or an error saying why it didn't.
  const redirectedTo = (url, response) => {
    if (response.statusCode !== statusCodes.redirect) {
      const errors = load(response.result)('.govuk-error-summary').text().replace(/\s+/g, ' ').trim()
      throw new Error(`${url} did not accept the example's answer (${response.statusCode}): ${errors}`)
    }
    return pathOf(response.headers.location)
  }
  const answer = async (url, answers) => redirectedTo(url, await post(url, answers))

  // Each step answers a page and returns the path of the next page.
  const steps = {
    [CHECK_YOUR_EMAIL_PAGE]: () => answer(CHECK_YOUR_EMAIL_PAGE, {}),
    [ADDRESS_SEARCH_PAGE]: () =>
      submission.address.internationalAddress
        ? answer(INTERNATIONAL_ADDRESS_PAGE, submission.address)
        : answer(ADDRESS_MANUAL_PAGE, submission.address),
    [OWN_STORAGE_ADDRESS_PAGE]: () => {
      if (addedStorageAddresses === storageAddresses.length) {
        throw new Error('The journey asks for another storage address, but the example has no more')
      }
      return answer(OWN_STORAGE_ADDRESS_MANUAL_PAGE, storageAddresses[addedStorageAddresses++])
    },
    [STORAGE_ADDRESSES_PAGE]: async () => {
      const list = await get(STORAGE_ADDRESSES_PAGE)
      if (list.statusCode === statusCodes.redirect) {
        return pathOf(list.headers.location)
      }
      return answer(STORAGE_ADDRESSES_PAGE, {
        addAnother: addedStorageAddresses < storageAddresses.length ? ADD_ANOTHER : 'no'
      })
    }
  }
  const answerPage = (page) => {
    const answers = PAGE_ANSWERS[page]?.(submission)
    if (answers === undefined) {
      throw new Error(`The journey asks ${page}, but the example has no answer for it`)
    }
    return answer(page, answers)
  }

  let page = FIRST_PAGE
  for (let step = 0; step < MAX_STEPS; step++) {
    if (page === CHECK_ANSWERS_PAGE) {
      const response = await post(CHECK_ANSWERS_PAGE, {})
      expect(pathOf(response.headers.location), 'check answers should submit').toBe('/confirmation')
      return withLfLineBreaks(sent.body)
    }

    page = await (steps[page] ?? (() => answerPage(page)))()
  }

  throw new Error(`The journey did not reach check answers in ${MAX_STEPS} pages`)
}

describe('The journey builds each example submission for POST /register (contract)', () => {
  let server
  const sent = {}

  useJourneyTokenSecret()

  beforeEach(() => {
    mockEmailVerification()
  })

  beforeAll(async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, options) => {
        if (String(url).endsWith('/register')) {
          sent.body = JSON.parse(options.body)
          return Response.json({ reference: 'PPP-CON-001' }, { status: statusCodes.created })
        }
        return new Response(null, { status: statusCodes.noContent })
      })
    )
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
    vi.unstubAllGlobals()
  })

  test('has an example for each route', () => {
    expect(examples.map(([name]) => name)).toEqual(EXPECTED_EXAMPLES)
  })

  test.each(examples)('%s', async (_name, example) => {
    sent.body = undefined

    const submitted = await walkJourney(server, example.submission, sent)

    expect(submitted).toEqual(example.submission)
  })

  // Walks every example with one shared record of the pages requested, so it
  // doesn't depend on the other tests: a page added to the journey needs an
  // example that goes through it.
  test('the examples between them visit every page of the journey', async () => {
    const visitedPages = new Set()
    for (const [, example] of examples) {
      await walkJourney(server, example.submission, sent, visitedPages)
    }

    expect(PAGES_TO_VISIT.filter((page) => !visitedPages.has(page))).toEqual([])
  })
})
