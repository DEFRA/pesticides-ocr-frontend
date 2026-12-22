import { vi } from 'vitest'

const mockReadFileSync = vi.fn()
const mockLoggerError = vi.fn()

vi.mock('node:fs', async () => {
  const nodeFs = await import('node:fs')

  return {
    ...nodeFs,
    readFileSync: () => mockReadFileSync()
  }
})
vi.mock('../../../server/common/helpers/logging/logger.js', () => ({
  createLogger: () => ({ error: (...args) => mockLoggerError(...args) })
}))
vi.mock(import('#/config/config.js'), async (importOriginal) => {
  const originalModule = await importOriginal()
  return {
    config: {
      get(key) {
        if (key === 'isProduction') return true
        return originalModule.config.get(key)
      }
    }
  }
})

describe('context and cache', () => {
  beforeEach(() => {
    mockReadFileSync.mockReset()
    mockLoggerError.mockReset()
    vi.resetModules()
  })

  describe('#context', () => {
    const mockRequest = { path: '/' }

    describe('When Vite manifest file read succeeds', () => {
      let contextImport
      let contextResult

      beforeAll(async () => {
        contextImport = await import('./context.js')
      })

      beforeEach(() => {
        // Return JSON string
        mockReadFileSync.mockReturnValue(`{
        "application.js": "javascripts/application.js",
        "stylesheets/application.scss": "stylesheets/application.css"
      }`)

        contextResult = contextImport.context(mockRequest)
      })

      test('Should provide expected context', () => {
        expect(contextResult).toEqual({
          showLanguageLabel: true,
          staffCan: {
            READ: false,
            UPDATE: false,
            DELETE: false,
            SEARCH: false,
            EXPORT: false,
            HISTORY: false,
            METRICS: false
          },
          assetPath: '/public/assets',
          account: null,
          analyticsEnabled: false,
          analyticsGtmId: 'GTM-WS6QGKZN',
          feedbackSurveyUrl:
            'https://defragroup.eu.qualtrics.com/jfe/form/SV_5zNPlVmqjyQZxye',
          breadcrumbs: [],
          featureFlags: {},
          getAssetPath: expect.any(Function),
          navigation: [
            {
              current: true,
              text: 'Home',
              href: '/'
            },
            {
              current: false,
              text: 'About',
              href: '/about'
            }
          ],
          items: undefined,
          pageTitle: undefined,
          serviceUrl: '/',
          // No /en or /cy on the request, so it's English with no language navigation.
          htmlLang: 'en',
          lang: undefined,
          languageNavigation: undefined,
          t: expect.any(Function),
          appText: expect.any(Function),
          tHtml: expect.any(Function),
          dateText: expect.any(Function),
          langUrl: expect.any(Function)
        })
      })

      describe('With valid asset path', () => {
        test('Should provide expected asset path', () => {
          expect(contextResult.getAssetPath('application.js')).toBe(
            '/public/application.js'
          )
        })
      })

      describe('With invalid asset path', () => {
        test('Should provide expected asset', () => {
          expect(contextResult.getAssetPath('an-image.png')).toBe(
            '/public/an-image.png'
          )
        })
      })
    })

    describe('When Vite manifest file read fails', () => {
      let contextImport

      beforeAll(async () => {
        contextImport = await import('./context.js')
      })

      beforeEach(() => {
        mockReadFileSync.mockReturnValue(new Error('File not found'))

        contextImport.context(mockRequest)
      })

      test('Should log that the Vite Manifest file is not available', () => {
        expect(mockLoggerError).toHaveBeenCalledWith(
          'Vite manifest.json not found'
        )
      })
    })
  })

  describe('#context cache', () => {
    const mockRequest = { path: '/' }
    let contextResult

    describe('Vite manifest file cache', () => {
      let contextImport

      beforeAll(async () => {
        contextImport = await import('./context.js')
      })

      beforeEach(() => {
        // Return JSON string
        mockReadFileSync.mockReturnValue(`{
        "application.js": "javascripts/application.js",
        "stylesheets/application.scss": "stylesheets/application.css"
      }`)

        contextResult = contextImport.context(mockRequest)
      })

      test('Should read file', () => {
        expect(mockReadFileSync).toHaveBeenCalled()
      })

      test('Should use cache', () => {
        expect(mockReadFileSync).not.toHaveBeenCalled()
      })

      test('Should provide expected context', () => {
        expect(contextResult).toEqual({
          showLanguageLabel: true,
          staffCan: {
            READ: false,
            UPDATE: false,
            DELETE: false,
            SEARCH: false,
            EXPORT: false,
            HISTORY: false,
            METRICS: false
          },
          assetPath: '/public/assets',
          account: null,
          analyticsEnabled: false,
          analyticsGtmId: 'GTM-WS6QGKZN',
          feedbackSurveyUrl:
            'https://defragroup.eu.qualtrics.com/jfe/form/SV_5zNPlVmqjyQZxye',
          breadcrumbs: [],
          featureFlags: {},
          getAssetPath: expect.any(Function),
          navigation: [
            {
              current: true,
              text: 'Home',
              href: '/'
            },
            {
              current: false,
              text: 'About',
              href: '/about'
            }
          ],
          items: undefined,
          pageTitle: undefined,
          serviceUrl: '/',
          // No /en or /cy on the request, so it's English with no language navigation.
          htmlLang: 'en',
          lang: undefined,
          languageNavigation: undefined,
          t: expect.any(Function),
          appText: expect.any(Function),
          tHtml: expect.any(Function),
          dateText: expect.any(Function),
          langUrl: expect.any(Function)
        })
      })
    })
  })
})
