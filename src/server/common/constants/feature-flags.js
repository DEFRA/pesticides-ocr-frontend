// Feature flags the frontend reads. The VALUES come from pesticides-ocr-backend (GET /feature-flags),
// which is the single source of truth for both services;
// this list mirrors the backend's flags. The pages each one gates are mapped in src/server/routes/routes.js;
// registrationHistory and registrationDelete gate backend-only features (no page here yet),
// are listed to keep the two registries identical.
//
// CONTRACT: every name here must also be declared in pesticides-ocr-backend src/feature-flags/definitions.js, spelled identically.
// A name the backend doesn't return is treated as off and logged as a warning.
export const FEATURE_FLAGS = Object.freeze({
  ADDRESS_SERVICE: 'addressService',
  ADMIN_DASHBOARD: 'adminDashboard',
  EMAIL_VERIFICATION: 'emailVerification',
  FEEDBACK: 'feedback',
  JOURNEY_METRICS_EVENTS: 'journeyMetricsEvents',
  REGISTER_EXPORT: 'registerExport',
  REGISTER_SEARCH: 'registerSearch',
  REGISTRATION_DELETE: 'registrationDelete',
  REGISTRATION_HISTORY: 'registrationHistory',
  REGISTRATION_JOURNEY: 'registrationJourney',
  REGISTRATION_UPDATE: 'registrationUpdate',
  SERVICE_METRICS: 'serviceMetrics'
})

export const ALL_FEATURES_ON_ENVIRONMENTS = Object.freeze(['local', 'dev'])
