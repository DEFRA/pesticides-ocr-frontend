import { getLanguage, getTranslator, translate, translateItems } from './i18n.js'

describe('#i18n', () => {
  test("a Welsh page's text comes from the Welsh files", () => {
    expect(getTranslator({ app: { lang: 'cy' } })('languageNavigation.languageName')).toBe('Cymraeg')
    expect(getTranslator({ app: { lang: 'en' } })('languageNavigation.languageName')).toBe('English')
  })

  test('a page without a language is English', () => {
    expect(getLanguage({ app: {} })).toBe('en')
    expect(getTranslator(undefined)('languageNavigation.languageName')).toBe('English')
  })

  test('text missing in a language falls back to English', () => {
    expect(translate('fr', 'common.continue')).toBe('Continue')
  })

  test('something that is not a key is shown as it is', () => {
    expect(translate('cy', 'Enter a value')).toBe('Enter a value')
    expect(translate('cy', 'common')).toBe('common')
    expect(translate('cy', undefined)).toBeUndefined()
  })

  test('fills in {placeholders}, leaving any without a value', () => {
    expect(translate('en', 'search.resultCount.many', { count: 12 })).toBe('12 results')
    expect(translate('en', 'search.resultCount.many')).toBe('{count} results')
  })

  test('translates the text, hints and dividers of radio and checkbox items', () => {
    const t = (key) => `[${key}]`

    expect(
      translateItems(
        [{ value: 'a', text: 'items.a', hint: { text: 'items.aHint' } }, { divider: 'common.or' }, { value: 'b', html: '<b>b</b>' }],
        t
      )
    ).toEqual([
      { value: 'a', text: '[items.a]', hint: { text: '[items.aHint]' } },
      { divider: '[common.or]' },
      { value: 'b', html: '<b>b</b>' }
    ])
    expect(translateItems(undefined, t)).toBeUndefined()
  })
})
