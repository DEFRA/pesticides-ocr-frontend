import { translate } from '#/server/common/helpers/i18n.js'
import { context } from './context.js'

describe('#context dateText', () => {
  test("gives dates with the month name in the page's language", () => {
    const { dateText } = context({ path: '/search', app: { lang: 'cy' } })

    expect(dateText('2026-12-08')).toBe(`8 ${translate('cy', 'common.months.december')} 2026`)
  })

  test("uses the page's translator, not English", async () => {
    vi.resetModules()
    vi.doMock('#/server/common/helpers/i18n.js', async (importOriginal) => ({
      ...(await importOriginal()),
      getTranslator: () => (key) => `[${key}]`
    }))
    const { context: contextWithTranslator } = await import('./context.js')

    expect(contextWithTranslator({ path: '/search' }).dateText('2026-12-08')).toBe('8 [common.months.december] 2026')

    vi.doUnmock('#/server/common/helpers/i18n.js')
  })
})
