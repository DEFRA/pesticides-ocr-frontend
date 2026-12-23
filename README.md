# pesticides-ocr-frontend

[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_pesticides-ocr-frontend&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=DEFRA_pesticides-ocr-frontend)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_pesticides-ocr-frontend&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=DEFRA_pesticides-ocr-frontend)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_pesticides-ocr-frontend&metric=coverage)](https://sonarcloud.io/summary/new_code?id=DEFRA_pesticides-ocr-frontend)

Core delivery platform Node.js Frontend Template.

- [Requirements](#requirements)
  - [Node.js](#nodejs)
- [Server-side Caching](#server-side-caching)
- [Redis](#redis)
- [Local Development](#local-development)
  - [Setup](#setup)
  - [Development](#development)
  - [Production](#production)
  - [Project structure](#project-structure)
  - [Npm scripts](#npm-scripts)
  - [Update dependencies](#update-dependencies)
  - [Formatting](#formatting)
    - [Windows prettier issue](#windows-prettier-issue)
- [Docker](#docker)
  - [Development image](#development-image)
  - [Production image](#production-image)
  - [Docker Compose](#docker-compose)
  - [Dependabot](#dependabot)
  - [SonarCloud](#sonarcloud)
- [Licence](#licence)
  - [About the licence](#about-the-licence)

## Requirements

### Node.js

Please install Node Version Manager [nvm](https://github.com/creationix/nvm)

To use the correct version of Node.js for this application, via nvm:

```bash
cd pesticides-ocr-frontend
nvm use
```

## Server-side Caching

We use Catbox for server-side caching. By default the service will use CatboxRedis when deployed and CatboxMemory for
local development.
You can override the default behaviour by setting the `SESSION_CACHE_ENGINE` environment variable to either `redis` or
`memory`.

Please note: CatboxMemory (`memory`) is _not_ suitable for production use! The cache will not be shared between each
instance of the service and it will not persist between restarts.

## Redis

Redis is an in-memory key-value store. Every instance of a service has access to the same Redis key-value store similar
to how services might have a database (or MongoDB). All frontend services are given access to a namespaced prefixed that
matches the service name. e.g. `my-service` will have access to everything in Redis that is prefixed with `my-service`.

If your service does not require a session cache to be shared between instances or if you don't require Redis, you can
use an in-memory cache instead by setting `SESSION_CACHE_ENGINE=memory`, or by changing the default value in
`src/config/config.js`.

## Proxy

Use Node's global `fetch`. With `NODE_USE_ENV_PROXY=1` (set for CDP in
cdp-app-config) it routes through the forward proxy from `HTTP(S)_PROXY`,
and skips it for hosts in `NO_PROXY`, such as other `*.cdp-int.defra.cloud`
services. Don't import `fetch` from `undici`: it isn't a runtime dependency,
so the production image (`npm ci --omit=dev`) fails to start.

## Local Development

### Setup

Install application dependencies:

```bash
npm install
```

### Git hooks

Install git hooks (optional)

```bash
npm run git:hooks
```

### Development

To run the application in `development` mode run:

```bash
npm run dev
```

#### Case-officer search

The case-officer search (`/search`) reads from [pesticides-ocr-backend](https://github.com/DEFRA/pesticides-ocr-backend); there is no local sample data. To use it locally, run the backend (its auth defaults to mock mode locally) and point this service at it in `.env` (copy [.env.example](.env.example) to get started):

```bash
OCR_BACKEND_URL='http://localhost:3001'
REFERENCE_PREFIX='PPP'
```

`REFERENCE_PREFIX` must match the backend's, and defaults to `PPP`. In mock sign-in mode (the local default), the frontend forwards an unsigned token built from the mock identity, which only a backend in mock auth mode accepts.

#### Email verification

The applicant confirms their email address by magic link before the journey continues past `/business-contact`. Entering the address sends a link through the backend's `POST /email-verifications` and shows `/check-your-email`, where the applicant can request a new link. The applicant carries on in the browser where the link is opened, which must be the one that holds their answers (a new tab is fine). A link confirmed on another browser or device still confirms the address, but the applicant must return to the original browser and select Continue on `/check-your-email`; carrying on the journey on the other device is not supported yet. The link in the email is `/verify-email?token=...`, which only confirms when the applicant presses the button. Every call sends the signed per-session journey token in `x-journey-token`, so locally set the same `JOURNEY_TOKEN_SECRET` as the backend as well as `OCR_BACKEND_URL`:

```bash
JOURNEY_TOKEN_SECRET='any-local-only-value'
```

Without it, the journey shows the error page at the email address. The backend's `EMAIL_VERIFICATION_LINK_BASE_URL` must be this frontend's origin. The verification state is kept in the session under `emailVerification`, not in the answers sent to `/register`, and changing the address clears it.

#### Service metrics

`/dashboard/metrics` shows the journey metrics from the backend's `GET /metrics/journeys` (EQ-472): starts, registrations, not-eligible exits, finished, drop-outs, the completion rate, feedback started and feedback returned (EQ-706), all time and by month. It is in the case-officer area, so it needs the case-officer role, and like the other case-officer pages it sends nothing to Google Analytics. Locally it uses the same `OCR_BACKEND_URL` as the search.

#### Feedback survey metrics (EQ-706)

Configure `FEEDBACK_SURVEY_URL` with the environment's Qualtrics survey URL.
Applicant phase-banner and confirmation links open `/feedback` in a new tab.
The server records a feedback start, then redirects to that configured URL without
forwarding request query data. `/feedback/thank-you` records a return and
shows a thank-you page with a link to `/`; it does not require applicant answers.
When `FEEDBACK_SURVEY_URL` is unset, the default Qualtrics URL in
`src/config/config.js` is used; unsetting it does not disable feedback.

Both beacons are best-effort, independent of analytics consent and recorded once
per session using the existing signed journey token. Configure the same
`JOURNEY_TOKEN_SECRET` on both services and `OCR_BACKEND_URL` on the frontend.
Visitors without a session get a session and signed token; the backend's
missing/invalid-token rejection is unchanged. Clearing cookies or starting a new
session can count again. Direct thank-you visits also count, so this is not
proof that Qualtrics was completed. No survey scores or answers are collected.

Before enabling the return flow, the survey owner must set Qualtrics'
end-of-survey redirect to `https://<frontend-host>/feedback/thank-you`. Confirm
ownership and whether the survey is shared; do not change a shared survey's
redirect globally. Use a dedicated survey copy or service-specific flow, with
separate copies for dev/test. Do not pass applicant, session or journey values to
Qualtrics. Scores stay in Qualtrics reports.

The backend's case-officer `GET /metrics/journeys` response now exposes
`feedbackStarted` and `feedbackReturned` in totals, `byYear` and `byMonth`,
with the existing `from` / `to` filters. EQ-385 owns their dashboard presentation.
No feedback events are sent to GA4.

#### Feature flags

Flag values belong to [pesticides-ocr-backend](https://github.com/DEFRA/pesticides-ocr-backend#feature-flags), the single source of truth for both services. The backend sets each flag per tier with `FEATURE_FLAG_<NAME>`, and this service reads the values from the backend's `GET /feature-flags`. The frontend has no flag env vars of its own, so the two services can't disagree.

- [`src/server/common/constants/feature-flags.js`](./src/server/common/constants/feature-flags.js) mirrors the backend's flags. The list must match the backend's `src/feature-flags/definitions.js` exactly.
- [`src/server/plugins/feature-flags.js`](./src/server/plugins/feature-flags.js) loads the flags before start-up and caches them in memory. After `FEATURE_FLAGS_CACHE_TTL_SECONDS` (default 60) it refreshes them in the background, so a page never waits on the backend.
- If the backend is unreachable, the last known values are kept. Before the first successful load, and with no `OCR_BACKEND_URL`, every flag is off.
- A flag declared here that the backend doesn't return is treated as off, and a warning is logged.
- On the CDP `dev` tier (`ENVIRONMENT=dev`) and locally (`ENVIRONMENT` unset, so `local`, as with `npm run dev` and the tests), every feature is available; both are listed in `ALL_FEATURES_ON_ENVIRONMENTS`. The backend publishes every flag as on, and any flag the backend hasn't supplied (not loaded yet, unreachable, or not declared there) is treated as on instead of off. A value the backend does return is still used as-is.

Every feature is gated, and every flag is off by default (on `dev` and locally, all are on). The [backend README](https://github.com/DEFRA/pesticides-ocr-backend#feature-flags) lists each flag with its backend routes and frontend pages. Here:

| Flag                   | Pages and links                                                                                                     |
| :--------------------- | :------------------------------------------------------------------------------------------------------------------ |
| `addressService`       | the postcode search for the business and storage addresses; when off, it finds no addresses and offers manual entry |
| `adminDashboard`       | `/dashboard`; while off, sign-in lands on `/search` (or `/` if search is off too) via `/auth/landing`               |
| `emailVerification`    | `/verify-email`; when off, the contact step goes straight on to `/business-name`                                    |
| `feedback`             | `/feedback`, `/feedback/thank-you`, and the feedback links in the phase banner and on the confirmation              |
| `journeyMetricsEvents` | no pages; `/start` and `/not-eligible` skip their journey metrics beacons when off                                  |
| `registerExport`       | `/search/export`, and the Export link in search results                                                             |
| `registerSearch`       | `/search`, and its dashboard link                                                                                   |
| `registrationDelete`   | none yet (backend only)                                                                                             |
| `registrationHistory`  | none yet (backend only)                                                                                             |
| `registrationJourney`  | `/start` to `/check-answers`, `/confirmation`, `/not-eligible`, and the home page's Start button                    |
| `registrationUpdate`   | `/update`, and the start page's update option                                                                       |
| `serviceMetrics`       | `/dashboard/metrics`, and its dashboard link                                                                        |

Home, cookies and the case-officer dashboard landing page are always on, and hide their links to disabled features.

Gate a route plugin's pages where it's registered, in [`src/server/routes/routes.js`](./src/server/routes/routes.js). A disabled page returns the 404 page, before case-officer sign-in is attempted:

```js
withFeatureFlag(FEATURE_FLAGS.REGISTER_SEARCH, search)
```

A single route can require a further flag on top of its plugin's (both must be on), with `options: { plugins: { featureFlag: FEATURE_FLAGS.REGISTER_EXPORT } }`.

In handlers, use `request.featureFlags.isEnabled(FEATURE_FLAGS.REGISTER_SEARCH)`. In templates, use `{% if featureFlags.registerSearch %}`, for example to hide a link.

An unknown name fails loudly. `isEnabled` throws, and a route that references an undeclared flag stops the server from starting.

To add a flag:

1. Declare it in the backend first.
2. Add the same name to `constants/feature-flags.js`.
3. Gate the page, link or handler.
4. Turn it on in the backend's config for the tier.

Locally every feature is on, with or without the backend; a value the backend returns (for example `FEATURE_FLAG_<NAME>=false` on a local backend) still wins. The off state is tested in `src/server/routes/routes.feature-flags.test.js`.

#### Journey events in Google Analytics

To line GA up with the journey metrics (EQ-533), three GTM events are pushed at the same points and with the same once-per-session rule as the server-side counts:

| Event                   | When                                                 |
| ----------------------- | ---------------------------------------------------- |
| `journey_start`         | `/business-activities` is first shown in the session |
| `journey_not_eligible`  | `/not-eligible` is first shown in the session        |
| `registration_complete` | `/confirmation` is shown for a new registration      |

The server marks the page with the event (`data-event` on `#js-analytics-config`), and the browser pushes it only once analytics consent is given: on load if it already was, or as soon as the user accepts on that page. GA only sees sessions that had accepted cookies by the milestone page, and a milestone reached before consent isn't sent later, so GA's totals are lower than the journey metrics and its rates can differ. Compare like for like with a test user who accepts at the start. Run with `ANALYTICS_ENABLED=true` to see the events locally.

#### Contract test: every journey route builds the agreed submission

[`contract/register-examples/`](./contract/register-examples/README.md) holds example submissions that between them take every branch of the journey's routing in `src/server/common/helpers/journey.js` (selling only, using PPPs, a contractor, Other sector, sectors without sub-sectors, forestry, amenity, every sub-sector page, Other scheme, each way of storing, an address outside the UK). `src/server/routes/check-confirm/check-answers/register-contract.test.js` walks each route from `/business-contact` to check answers, answering only the pages the journey asks with the form a browser would send, and checks the submission sent to the backend's `POST /register` is the example's, exactly. A page the example has no answer for, or a different submission, fails the test.

The backend has an identical copy and checks `POST /register` returns `201 Created` for each one. When the journey or the backend schema changes, update the examples in the same pull request, copy them to the other repo, and run `npm run contract:check` to compare with the other repo's `main` (or `npm run contract:check -- <branch>` for a branch there). See the folder's README.

### Production

To mimic the application running in `production` mode locally run:

```bash
npm start
```

### Project structure

Pages live in `src/server/routes/<journey>/<page>/`, with `index.js` (route plugin) and
`index.njk` (view) as the entry points, alongside `controller.js` and `options.js`.
See [Folder structure and naming conventions](./AGENTS.md#folder-structure-and-naming-conventions)
before adding a new page.

### Page text (English and Welsh)

Every page is in English and Welsh. The language is the end of the URL, so a bookmark opens the page in the language it was saved in:

| URL                 | Language                         |
| ------------------- | -------------------------------- |
| `/business-name/en` | English                          |
| `/business-name/cy` | Welsh                            |
| `/business-name`    | redirects to `/business-name/en` |

The [GOV.UK language navigation](https://design-system.service.gov.uk/components/language-navigation/), below the phase banner on the right with the back link on the left (as in aqie-front-end), links to the same page in the other language, and `<html lang>` is set to `en` or `cy`. Links, form posts and redirects stay in the page's language, including Change on check answers and the way back to it. The health check, static files and the case-officer sign-in pages keep their URLs (see `language-path.js`). The sign-in pages come from `@defra/hapi-oidc-auth` and are in English only.

Until the Welsh text arrives, each page can show a temporary `en` or `cy` tag above its content. It is on locally and off in production by default; set `SHOW_LANGUAGE_LABEL=true` to show it elsewhere. Remove the tag from `src/server/common/templates/layouts/page.njk` (`data-testid="language-label"`) and the `showLanguageLabel` config key once the translations are in.

#### Where the text is

All page text, including error messages, is in `src/server/common/locales`, one file per area of the service:

```text
locales/en/qualifying-questions.json    locales/cy/qualifying-questions.json
locales/en/using-ppps.json              locales/cy/using-ppps.json
locales/en/common.json                  locales/cy/common.json
...
```

A key is the file name (in camelCase), then the page, then the text: `qualifyingQuestions.businessName.heading` is `businessName.heading` in `qualifying-questions.json`.

- In a view: `{{ t("qualifyingQuestions.businessName.heading") }}`, and `{{ langUrl("/business-name") }}` for a link.
- In `options.js`: page titles and Joi messages are keys, translated when the page is shown.
- In a controller: `getTranslator(request)` from `helpers/i18n.js` gives the page's `t`.
- `{name}` in the text is filled in: `t("search.resultCount.many", { count: 12 })`.
- Dates: `{{ dateText("2026-12-08") }}` gives "8 December 2026" (and `"2026-12"` gives "December 2026"), with the month name from `common.months`. It takes only `yyyy-mm-dd` or `yyyy-mm`; anything else is shown as it is.
- A sentence with a link in it is one text with a `{link}` placeholder, so the translator can put the link where Welsh word order needs it:

  ```njk
  {% set linkHtml %}<a class="govuk-link" href="{{ langUrl('/cookies') }}">{{ t("cookieBanner.changeSettingsLink") }}</a>{% endset %}
  {{ tHtml("cookieBanner.changeSettings", { link: linkHtml | safe }) }}
  ```

  `tHtml` escapes the text and anything not marked `| safe`.

- The layout and its partials use `appText` instead of `t`, because the sign-in plugin's pages extend the layout and pass their own `t`.

To add or change text, change both the `en` and `cy` file. Until it's translated, the Welsh file holds the English. The tests fail if a key used in the code is missing, if `cy` doesn't have exactly the same keys as `en`, or if a translation loses a `{placeholder}`. A new area needs a new file in both folders.

#### Getting the Welsh translated

The text is sent to a professional translator. Export it as a spreadsheet (CSV, opens in Excel) with a row for each text:

```bash
npm run translations:export                 # writes welsh-translations.csv
```

The translator fills in the **Welsh** column. **Status** shows which rows still need translating. Rows left empty keep their current Welsh.

When it comes back, import it into `locales/cy`:

```bash
npm run translations:import -- welsh-translations.csv
```

The import checks every row first and changes nothing if any row has an unknown key or doesn't keep the `{placeholders}` from the English. It lists the rows to fix.

The translation may come back as a **Word document** instead:

- **The spreadsheet as a table in Word:** copy the table into Excel, save it as **CSV UTF-8**, and import it as above.
- **Free text, page by page:** edit `locales/cy/*.json` by hand. Search `locales/en` for the English to find its key, and put the Welsh under the same key in the `cy` file.

Notes for the translator:

- Keep anything in `{braces}` as it is, e.g. `{count}`.
- A text with `{link}` in it is a whole sentence, with the link's own text in the key ending `Link`. Put `{link}` wherever it belongs in the Welsh.
- Month names in dates are in `common.json` (`months`), so they're translated like any other text.

### Npm scripts

All available Npm scripts can be seen in [package.json](./package.json)
To view them in your command line run:

```bash
npm run
```

### Update dependencies

To update dependencies use [npm-check-updates](https://github.com/raineorshine/npm-check-updates):

> The following script is a good start. Check out all the options on
> the [npm-check-updates](https://github.com/raineorshine/npm-check-updates)

```bash
ncu --interactive --format group
```

### Formatting

#### Windows prettier issue

If you are having issues with formatting of line breaks on Windows update your global git config by running:

```bash
git config --global core.autocrlf false
```

## Docker

### Development image

> [!TIP]
> For Apple Silicon users, you may need to add `--platform linux/amd64` to the `docker run` command to ensure
> compatibility fEx: `docker build --platform=linux/arm64 --no-cache --tag pesticides-ocr-frontend`

Build:

```bash
docker build --target development --no-cache --tag pesticides-ocr-frontend:development .
```

Run:

```bash
docker run -p 3000:3000 pesticides-ocr-frontend:development
```

### Production image

Build:

```bash
docker build --no-cache --tag pesticides-ocr-frontend .
```

Run:

```bash
docker run -p 3000:3000 pesticides-ocr-frontend
```

### Docker Compose

A local environment with:

- Floci (replacing Localstack) for AWS services (S3, SQS)
- Redis
- MongoDB
- This service.
- A commented out backend example.

```bash
docker compose up --build -d
```

### Dependabot

We have added an example dependabot configuration file to the repository. You can enable it by renaming
the [.github/example.dependabot.yml](.github/example.dependabot.yml) to `.github/dependabot.yml`

### SonarCloud

Instructions for setting up SonarCloud can be found in [sonar-project.properties](./sonar-project.properties).

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

The following attribution statement MUST be cited in your products and applications when using this information.

> Contains public sector information licensed under the Open Government license v3

### About the licence

The Open Government Licence (OGL) was developed by the Controller of Her Majesty's Stationery Office (HMSO) to enable
information providers in the public sector to license the use and re-use of their information under a common open
licence.

It is designed to encourage use and re-use of information freely and flexibly, with only a few conditions.
