import { splitLanguage, withLanguage } from './language-path.js'

describe('#language-path', () => {
  describe('splitLanguage', () => {
    test.each([
      ['/business-name/cy', { path: '/business-name', lang: 'cy' }],
      ['/business-name/en', { path: '/business-name', lang: 'en' }],
      ['/cy', { path: '/', lang: 'cy' }],
      ['/business-name', { path: '/business-name', lang: undefined }],
      ['/business-name/fr', { path: '/business-name/fr', lang: undefined }]
    ])('%s', (path, expected) => {
      expect(splitLanguage(path)).toEqual(expected)
    })
  })

  describe('withLanguage', () => {
    test.each([
      ['/business-name', 'cy', '/business-name/cy'],
      ['/business-name?change=true', 'cy', '/business-name/cy?change=true'],
      ['/', 'cy', '/cy'],
      ['/business-name/en', 'cy', '/business-name/en'],
      ['/health', 'cy', '/health'],
      ['/search/export?reference=1', 'cy', '/search/export/cy?reference=1'],
      ['/auth/callback', 'cy', '/auth/callback'],
      ['https://www.gov.uk/', 'cy', 'https://www.gov.uk/'],
      ['//example.com/page', 'cy', '//example.com/page'],
      ['/business-name', undefined, '/business-name']
    ])('%s in %s is %s', (url, lang, expected) => {
      expect(withLanguage(url, lang)).toBe(expected)
    })
  })
})
