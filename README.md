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

The case-officer search (`/search`) reads from [pesticides-ocr-backend](https://github.com/DEFRA/pesticides-ocr-backend); there is no local sample data. To use it locally, run the backend (its auth defaults to mock mode locally) and point this service at it in `.env`:

```bash
OCR_BACKEND_URL='http://localhost:3001'
REFERENCE_PREFIX='PPP'
```

`REFERENCE_PREFIX` must match the backend's, and defaults to `PPP`. In mock sign-in mode (the local default), the frontend forwards an unsigned token built from the mock identity, which only a backend in mock auth mode accepts.

#### Email verification

The applicant confirms their email address by magic link before the journey continues past `/business-contact`. Entering the address sends a link through the backend's `POST /email-verifications` and shows `/check-your-email`, where the applicant can request a new link. The applicant carries on in the browser where the link is opened, which must be the one that holds their answers (a new tab is fine). Continuing on another device is not supported yet. The link in the email is `/verify-email?token=...`, which only confirms when the applicant presses the button. Every call sends the signed per-session journey token in `x-journey-token`, so locally set the same `JOURNEY_TOKEN_SECRET` as the backend as well as `OCR_BACKEND_URL`:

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

#### Journey events in Google Analytics

To line GA up with the journey metrics (EQ-533), three GTM events are pushed at the same points and with the same once-per-session rule as the server-side counts:

| Event                   | When                                                 |
| ----------------------- | ---------------------------------------------------- |
| `journey_start`         | `/business-activities` is first shown in the session |
| `journey_not_eligible`  | `/not-eligible` is first shown in the session        |
| `registration_complete` | `/confirmation` is shown for a new registration      |

The server marks the page with the event (`data-event` on `#js-analytics-config`), and the browser pushes it only once analytics consent is given: on load if it already was, or as soon as the user accepts on that page. GA only sees sessions that had accepted cookies by the milestone page, and a milestone reached before consent isn't sent later, so GA's totals are lower than the journey metrics and its rates can differ. Compare like for like with a test user who accepts at the start. Run with `ANALYTICS_ENABLED=true` to see the events locally.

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
