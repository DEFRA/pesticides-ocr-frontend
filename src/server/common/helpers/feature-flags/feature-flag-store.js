// In-memory cache of the backend's feature flags, scoped to the names the frontend declares (see constants/feature-flags.js).
export function createFeatureFlagStore({
  names,
  load,
  ttlMs,
  logger,
  fallback = false,
  now = Date.now
}) {
  let values = {}
  let loadedAt = null
  let inFlight = null

  function warnUndeclared(loaded) {
    const undeclared = names.filter((name) => !Object.hasOwn(loaded, name))
    if (undeclared.length > 0) {
      logger.warn(
        `Feature flags not declared by the OCR backend, treated as ${fallback ? 'on' : 'off'}: ${undeclared.join(', ')}`
      )
    }
  }

  function refresh() {
    inFlight ??= load()
      .then((loaded) => {
        if (loaded) {
          warnUndeclared(loaded)
        }
        values = loaded ?? {}
      })
      .catch((error) => {
        logger.warn(
          `Could not load feature flags from the OCR backend, keeping the last known values: ${error.message}`
        )
      })
      .finally(() => {
        loadedAt = now()
        inFlight = null
      })
    return inFlight
  }

  const isStale = () => loadedAt === null || now() - loadedAt >= ttlMs

  return {
    refresh,
    snapshot() {
      if (isStale()) {
        refresh()
      }
      return createFeatureFlagsView(names, values, fallback)
    }
  }
}

export function createFeatureFlagsView(names, values, fallback = false) {
  const flagValue = (name) => values[name] ?? fallback

  const assertKnown = (name) => {
    if (!names.includes(name)) {
      throw new Error(
        `Unknown feature flag "${name}" - declare it in src/server/common/constants/feature-flags.js`
      )
    }
  }

  return Object.freeze({
    assertKnown,
    isEnabled(name) {
      assertKnown(name)
      return flagValue(name)
    },
    all: () =>
      Object.fromEntries(names.map((name) => [name, flagValue(name)]))
  })
}
