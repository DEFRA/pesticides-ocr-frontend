import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

describe('#notEligibleController', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  describe('GET /not-eligible', () => {
    test('Should return view', async () => {
      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: '/not-eligible/en'
      })

      expect(result).toEqual(expect.stringContaining('You do not need to register |'))
      expect(statusCode).toBe(statusCodes.ok)
    })
  })

  test('Should tell the browser not to store the page', async () => {
    const { headers } = await server.inject({ method: 'GET', url: '/not-eligible/en' })

    expect(headers['cache-control']).toBe('no-store')
  })
})
