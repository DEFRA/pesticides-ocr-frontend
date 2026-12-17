// Query parameters that carry a secret. The email verification link puts its
// token in the address, so it must never reach the request logs.
const SECRET_QUERY_PARAMS = ['token']
const REDACTED = '[REDACTED]'

const secretParam = new RegExp(`([?&](?:${SECRET_QUERY_PARAMS.join('|')})=)[^&#]*`, 'gi')

export const redactUrl = (url) => (typeof url === 'string' ? url.replace(secretParam, `$1${REDACTED}`) : url)

// Wraps the request serializer, which has already built the logged `req` object.
export const redactRequestSerializer = (req) => ({
  ...req,
  url: redactUrl(req.url),
  ...(req.query && {
    query: Object.fromEntries(
      Object.entries(req.query).map(([key, value]) => [
        key,
        SECRET_QUERY_PARAMS.includes(key.toLowerCase()) ? REDACTED : value
      ])
    )
  })
})
