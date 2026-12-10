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
  OWN_STORAGE_ADDRESS_MANUAL_PAGE,
  OWN_STORAGE_ADDRESS_PAGE,
  STORAGE_ADDRESSES_PAGE,
  VERIFY_EMAIL_PAGE
} from '#/server/common/helpers/journey.js'
import { pppSectorsValues } from '#/server/routes/using-ppps/ppp-sectors/items.js'
import { agriSubsectorsValues } from '#/server/routes/using-ppps/agri-subsectors/items.js'
import { amenitySubsectorsValues } from '#/server/routes/using-ppps/amenity-subsectors/items.js'
import { hortiSubsectorsValues } from '#/server/routes/using-ppps/horti-subsectors/items.js'
import { memberSchemesValues } from '#/server/routes/using-ppps/member-schemes/items.js'
import { ADD_ANOTHER } from '#/server/routes/using-ppps/storage-addresses/items.js'
import { getSessionCookie } from '#/test-helpers/session-helpers.js'

// Example submissions that between them take every branch of the journey. The
// backend has an identical copy and checks POST /register accepts each one; see
// contract/register-examples/README.md.
const EXAMPLES_DIR = fileURLToPath(new URL('../../../../../contract/register-examples', import.meta.url))

const examples = readdirSync(EXAMPLES_DIR)
  .filter((file) => file.endsWith('.json'))
  .map((file) => [path.basename(file, '.json'), JSON.parse(readFileSync(path.join(EXAMPLES_DIR, file), 'utf8'))])

const FIRST_PAGE = '/business-contact'
const MAX_STEPS = 60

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

const pathOf = (location) => new URL(location, 'http://localhost').pathname

// A page's answers as a browser sends them: a form, with a checkbox field
// repeated for each box ticked.
function asForm(answers) {
  const form = new URLSearchParams()
  for (const [name, value] of Object.entries(answers)) {
    for (const item of [value].flat()) {
      form.append(name, item)
    }
  }
  return form.toString()
}

// Walks the journey as an applicant would: from the first page, answer the page
// the journey sends you to, until check answers. Returns the submission sent to
// POST /register.
async function walkJourney(server, submission, sent) {
  const cookie = await getSessionCookie(server, FIRST_PAGE)
  const get = (url) => server.inject({ method: 'GET', url, headers: { cookie } })
  const post = (url, answers) =>
    server.inject({
      method: 'POST',
      url,
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      payload: asForm(answers)
    })
  const storageAddresses = [...(submission.usingPPPs?.ownStorageAddresses ?? [])]
  let addedStorageAddresses = 0
  let page = FIRST_PAGE

  // Each step answers `page` and returns the next page the journey redirects to.
  const steps = {
    [VERIFY_EMAIL_PAGE]: async () => load((await get(page)).result)('a.govuk-button').attr('href'),
    [ADDRESS_SEARCH_PAGE]: () =>
      submission.address.internationalAddress
        ? post(INTERNATIONAL_ADDRESS_PAGE, submission.address)
        : post(ADDRESS_MANUAL_PAGE, submission.address),
    [OWN_STORAGE_ADDRESS_PAGE]: () => {
      if (addedStorageAddresses === storageAddresses.length) {
        throw new Error('The journey asks for another storage address, but the example has no more')
      }
      return post(OWN_STORAGE_ADDRESS_MANUAL_PAGE, storageAddresses[addedStorageAddresses++])
    },
    [STORAGE_ADDRESSES_PAGE]: async () => {
      const list = await get(page)
      if (list.statusCode === statusCodes.redirect) {
        return list
      }
      return post(page, { addAnother: addedStorageAddresses < storageAddresses.length ? ADD_ANOTHER : 'no' })
    }
  }

  for (let step = 0; step < MAX_STEPS; step++) {
    if (page === CHECK_ANSWERS_PAGE) {
      const response = await post(CHECK_ANSWERS_PAGE, {})
      expect(response.headers.location, 'check answers should submit').toBe('/confirmation')
      return sent.body
    }

    const answer = PAGE_ANSWERS[page]?.(submission)
    if (!steps[page] && answer === undefined) {
      throw new Error(`The journey asks ${page}, but the example has no answer for it`)
    }

    const response = steps[page] ? await steps[page]() : await post(page, answer)
    if (typeof response === 'string') {
      page = pathOf(response)
      continue
    }
    if (response.statusCode !== statusCodes.redirect) {
      const errors = load(response.result)('.govuk-error-summary').text().replace(/\s+/g, ' ').trim()
      throw new Error(`${page} did not accept the example's answer (${response.statusCode}): ${errors}`)
    }
    page = pathOf(response.headers.location)
  }

  throw new Error(`The journey did not reach check answers in ${MAX_STEPS} pages`)
}

describe('The journey builds each example submission for POST /register (contract)', () => {
  let server
  const sent = {}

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
    expect(examples.length).toBeGreaterThanOrEqual(12)
  })

  test.each(examples)('%s', async (_name, example) => {
    sent.body = undefined

    const submitted = await walkJourney(server, example.submission, sent)

    expect(submitted).toEqual(example.submission)
  })
})
