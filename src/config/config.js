import convict from 'convict'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

import convictFormatWithValidator from 'convict-format-with-validator'

const devSessionCookiePassword = crypto.randomBytes(32).toString('hex')

const dirname = path.dirname(fileURLToPath(import.meta.url))

// The backend accepts references of at most 32 characters, so the prefix of a
// <prefix>-XXX-XXX reference can be at most 24 (matches its own validation).
const MAX_REFERENCE_PREFIX_LENGTH = 24
const REFERENCE_PREFIX_PATTERN = new RegExp(
  `^[A-Z0-9]{1,${MAX_REFERENCE_PREFIX_LENGTH}}$`
)

const fourHoursMs = 14400000
const oneWeekMs = 604800000

const isProduction = process.env.NODE_ENV === 'production'
const isTest = process.env.NODE_ENV === 'test'
const isDevelopment = process.env.NODE_ENV === 'development'

convict.addFormats(convictFormatWithValidator)

export const config = convict({
  serviceVersion: {
    doc: 'The service version, this variable is injected into your docker container in CDP environments',
    format: String,
    nullable: true,
    default: null,
    env: 'SERVICE_VERSION'
  },
  host: {
    doc: 'The IP address to bind',
    format: 'ipaddress',
    default: '0.0.0.0',
    env: 'HOST'
  },
  port: {
    doc: 'The port to bind.',
    format: 'port',
    default: 3000,
    env: 'PORT'
  },
  staticCacheTimeout: {
    doc: 'Static cache timeout in milliseconds',
    format: Number,
    default: oneWeekMs,
    env: 'STATIC_CACHE_TIMEOUT'
  },
  serviceName: {
    doc: 'Applications Service Name',
    format: String,
    default: 'OCR Register'
  },
  root: {
    doc: 'Project root',
    format: String,
    default: path.resolve(dirname, '../..')
  },
  assetPath: {
    doc: 'Asset path',
    format: String,
    default: '/public',
    env: 'ASSET_PATH'
  },
  isProduction: {
    doc: 'If this application running in the production environment',
    format: Boolean,
    default: isProduction
  },
  isDevelopment: {
    doc: 'If this application running in the development environment',
    format: Boolean,
    default: isDevelopment
  },
  isTest: {
    doc: 'If this application running in the test environment',
    format: Boolean,
    default: isTest
  },
  cdpEnvironment: {
    doc: 'The CDP environment the app is running in, injected by CDP. With the addition of "local" for local development',
    format: [
      'local',
      'infra-dev',
      'management',
      'dev',
      'test',
      'perf-test',
      'ext-test',
      'prod'
    ],
    default: 'local',
    env: 'ENVIRONMENT'
  },
  log: {
    enabled: {
      doc: 'Is logging enabled',
      format: Boolean,
      default: process.env.NODE_ENV !== 'test',
      env: 'LOG_ENABLED'
    },
    level: {
      doc: 'Logging level',
      format: ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'],
      default: 'info',
      env: 'LOG_LEVEL'
    },
    format: {
      doc: 'Format to output logs in.',
      format: ['ecs', 'pino-pretty'],
      default: isProduction ? 'ecs' : 'pino-pretty',
      env: 'LOG_FORMAT'
    },
    redact: {
      doc: 'Log paths to redact',
      format: Array,
      default: isProduction
        ? ['req.headers.authorization', 'req.headers.cookie', 'res.headers']
        : [],
      env: 'LOG_REDACT'
    },
    httpRequests: {
      doc: 'Log HTTP requests',
      format: Boolean,
      default: isProduction,
      env: 'LOG_HTTP_REQUESTS'
    }
  },
  httpProxy: {
    doc: 'HTTP Proxy',
    format: String,
    nullable: true,
    default: null,
    env: 'HTTP_PROXY'
  },
  isSecureContextEnabled: {
    doc: 'Enable Secure Context',
    format: Boolean,
    default: isProduction,
    env: 'ENABLE_SECURE_CONTEXT'
  },
  feedbackSurveyUrl: {
    doc: 'User satisfaction survey (Qualtrics), linked from the phase banner and the confirmation page. Use the live /jfe/form/ link: preview links do not record responses.',
    format: 'url',
    default: 'https://defragroup.eu.qualtrics.com/jfe/form/SV_5zNPlVmqjyQZxye',
    env: 'FEEDBACK_SURVEY_URL'
  },
  showLanguageLabel: {
    doc: 'Show the temporary en/cy tag that says which language a page is in, until the Welsh text arrives. Off in production by default; set SHOW_LANGUAGE_LABEL=true to show it.',
    format: Boolean,
    default: !isProduction,
    env: 'SHOW_LANGUAGE_LABEL'
  },
  analytics: {
    enabled: {
      doc: 'Load Google Tag Manager + show the cookie banner. Production only by default; set ANALYTICS_ENABLED=true to exercise it locally (EQ-388/EQ-363).',
      format: Boolean,
      default: isProduction,
      env: 'ANALYTICS_ENABLED'
    },
    gtmId: {
      doc: 'Google Tag Manager container id, overridable per environment.',
      format: String,
      default: 'GTM-WS6QGKZN',
      env: 'ANALYTICS_GTM_ID'
    }
  },
  session: {
    cache: {
      engine: {
        doc: 'backend cache is written to',
        format: ['redis', 'memory'],
        default: isProduction ? 'redis' : 'memory',
        env: 'SESSION_CACHE_ENGINE'
      },
      name: {
        doc: 'server side session cache name',
        format: String,
        default: 'session',
        env: 'SESSION_CACHE_NAME'
      },
      ttl: {
        doc: 'server side session cache ttl',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_CACHE_TTL'
      }
    },
    cookie: {
      ttl: {
        doc: 'Session cookie ttl',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_COOKIE_TTL'
      },
      password: {
        doc: 'session cookie password',
        format: (value) => {
          if (typeof value !== 'string' || value.length < 32) {
            throw new Error(
              'SESSION_COOKIE_PASSWORD must be at least 32 characters long'
            )
          }
        },
        default: isProduction ? '' : devSessionCookiePassword,
        env: 'SESSION_COOKIE_PASSWORD',
        sensitive: true
      },
      secure: {
        doc: 'set secure flag on cookie',
        format: Boolean,
        default: isProduction,
        env: 'SESSION_COOKIE_SECURE'
      }
    }
  },
  redis: {
    host: {
      doc: 'Redis cache host',
      format: String,
      default: '127.0.0.1',
      env: 'REDIS_HOST'
    },
    username: {
      doc: 'Redis cache username',
      format: String,
      default: '',
      env: 'REDIS_USERNAME'
    },
    password: {
      doc: 'Redis cache password',
      format: '*',
      default: '',
      sensitive: true,
      env: 'REDIS_PASSWORD'
    },
    keyPrefix: {
      doc: 'Redis cache key prefix name used to isolate the cached results across multiple clients',
      format: String,
      default: 'pesticides-ocr-frontend:',
      env: 'REDIS_KEY_PREFIX'
    },
    useSingleInstanceCache: {
      doc: 'Connect to a single instance of redis instead of a cluster.',
      format: Boolean,
      default: !isProduction,
      env: 'USE_SINGLE_INSTANCE_CACHE'
    },
    useTLS: {
      doc: 'Connect to redis using TLS',
      format: Boolean,
      default: isProduction,
      env: 'REDIS_TLS'
    }
  },
  nunjucks: {
    watch: {
      doc: 'Reload templates when they are changed.',
      format: Boolean,
      default: isDevelopment
    },
    noCache: {
      doc: 'Use a cache and recompile templates each time',
      format: Boolean,
      default: isDevelopment
    }
  },
  entra: {
    mode: {
      doc: 'Case-officer sign-in mode: mock (local demo identity) or live (Entra ID)',
      format: ['mock', 'live'],
      default: isProduction ? 'live' : 'mock',
      env: 'ENTRA_AUTH_MODE'
    },
    tenantId: {
      doc: 'Entra tenant (directory) id',
      format: String,
      default: '',
      env: 'ENTRA_TENANT_ID'
    },
    clientId: {
      doc: 'Entra application (client) id',
      format: String,
      default: '',
      env: 'ENTRA_CLIENT_ID'
    },
    clientSecret: {
      doc: 'Entra client secret (set via CDP Secrets, never committed)',
      format: String,
      default: '',
      env: 'ENTRA_CLIENT_SECRET',
      sensitive: true
    },
    publicBaseUrl: {
      doc: 'Public base URL for the OIDC redirect URI (required in live mode)',
      format: String,
      default: '',
      env: 'ENTRA_PUBLIC_BASE_URL'
    },
    redirectPath: {
      doc: 'OIDC callback path registered with Entra. Keep it under /auth: its URL carries the sign-in code, and pages under /auth never load analytics.',
      format: String,
      default: '/auth/entra/callback',
      env: 'ENTRA_REDIRECT_PATH'
    },
    signOutRedirectUrl: {
      doc: 'Post-logout redirect URL registered with Entra',
      format: String,
      default: '/',
      env: 'ENTRA_SIGN_OUT_REDIRECT_URL'
    },
    roleValues: {
      doc: 'Entra app-role value(s) allowed to sign in as staff, comma-separated. The backend decides what each role can do',
      format: String,
      default: 'case_officer,hse_user,dg_england,dg_scotland,dg_wales',
      env: 'ENTRA_CASE_OFFICER_ROLE_VALUES'
    },
    postLoginRedirect: {
      doc: 'Where a signed-in case officer lands after sign-in. The default picks the dashboard, search or the home page by which features are on',
      format: String,
      default: '/auth/landing',
      env: 'ENTRA_POST_LOGIN_REDIRECT'
    },
    postSignOutRedirect: {
      doc: 'Where a user lands after signing out locally',
      format: String,
      default: '/',
      env: 'ENTRA_POST_SIGN_OUT_REDIRECT'
    },
    mockDisplayName: {
      doc: 'Display name for the mock case-officer identity (mock mode only, local demo / UCD). Override per-machine via ENTRA_MOCK_DISPLAY_NAME in .env.',
      format: String,
      default: 'Case Officer',
      env: 'ENTRA_MOCK_DISPLAY_NAME'
    },
    apiScope: {
      doc: 'Custom Entra API scope to request — the FULL App-ID URI (e.g. api://<client-id>/access_as_user) — so the forwarded access token\'s aud is our own client id, which the backend validates. Empty = request only the OIDC defaults. Set per tier via cdp-app-config (EQ-442). Requires @defra/hapi-oidc-auth >= 0.4.0. Note: the backend does not yet enforce the scp claim (that is pending in pesticides-ocr-backend #15 / ENTRA_REQUIRED_SCOPE, held last in the EQ-442 rollout); when it does, that env must hold only the SHORT scope name (access_as_user), not this full URI.',
      format: String,
      default: '',
      env: 'ENTRA_API_SCOPE'
    }
  },
  ocrBackend: {
    url: {
      doc: 'Base URL of the pesticides-ocr-backend service. Set to the CDP internal service-to-service address on deployed tiers. Empty by default; locally, point it at a running backend (e.g. http://localhost:3001, the default backend port) to use the case-officer search — in mock sign-in mode too, which forwards a mock-identity token that a backend in mock auth mode accepts. This is the single shared key for all backend calls (case-officer search and export, registration submission, journey metrics) — do not add a second backend-URL config.',
      format: String,
      default: '',
      env: 'OCR_BACKEND_URL'
    }
  },
  featureFlags: {
    cacheTtlSeconds: {
      doc: 'How long (seconds) the feature flags read from the OCR backend GET /feature-flags are cached before a background refresh. The backend is the source of truth for flag values; set them there (FEATURE_FLAG_<NAME>).',
      format: 'nat',
      default: 60,
      env: 'FEATURE_FLAGS_CACHE_TTL_SECONDS'
    }
  },
  referencePrefix: {
    doc: 'Prefix of registration references (e.g. PPP gives PPP-XXX-XXX). Must match the backend REFERENCE_PREFIX: the search page uses it to tell a reference lookup from a free-text search, and in its hint. Upper-case letters and digits only, the alphabet the backend validates references against.',
    format: (value) => {
      if (!REFERENCE_PREFIX_PATTERN.test(value)) {
        throw new Error(
          `must be 1 to ${MAX_REFERENCE_PREFIX_LENGTH} upper-case letters or digits`
        )
      }
    },
    default: 'PPP',
    env: 'REFERENCE_PREFIX'
  },
  journeyToken: {
    secret: {
      doc: 'Shared HMAC secret for signing the per-session journey token sent with journey-tracking beacons (EQ-472) and email verification calls. Set via CDP Secrets — the SAME value as the backend JOURNEY_TOKEN_SECRET, per tier; never committed. Empty = beacons are sent unsigned, and email verification shows the error page, so the applicant journey cannot get past the email address.',
      format: String,
      default: '',
      env: 'JOURNEY_TOKEN_SECRET',
      sensitive: true
    }
  },
  tracing: {
    header: {
      doc: 'Which header to track',
      format: String,
      default: 'x-cdp-request-id',
      env: 'TRACING_HEADER'
    }
  }
})

config.validate({ allowed: 'strict' })
