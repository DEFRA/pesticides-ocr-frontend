import { redactRequestSerializer, redactUrl } from './redact-url.js'

describe('#redactUrl', () => {
  test.each([
    ['/verify-email?token=abc.def', '/verify-email?token=[REDACTED]'],
    ['/verify-email?a=1&token=abc&b=2', '/verify-email?a=1&token=[REDACTED]&b=2'],
    ['/verify-email?TOKEN=abc', '/verify-email?TOKEN=[REDACTED]'],
    ['/business-name?change=true', '/business-name?change=true'],
    ['/verify-email', '/verify-email']
  ])('Should turn %s into %s', (url, expected) => {
    expect(redactUrl(url)).toBe(expected)
  })

  test('Should leave a missing url alone', () => {
    expect(redactUrl(undefined)).toBeUndefined()
  })
})

describe('#redactRequestSerializer', () => {
  test('Should redact the token from the url and the query, and keep the rest', () => {
    const req = {
      id: 'r1',
      method: 'get',
      url: '/verify-email?token=secret',
      query: { token: 'secret', change: 'true' },
      headers: { host: 'localhost' }
    }

    expect(redactRequestSerializer(req)).toEqual({
      ...req,
      url: '/verify-email?token=[REDACTED]',
      query: { token: '[REDACTED]', change: 'true' }
    })
  })

  test('Should not add a query when the request had none', () => {
    expect(redactRequestSerializer({ url: '/x' })).toEqual({ url: '/x' })
  })
})
