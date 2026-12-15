import nunjucks from 'nunjucks'

import { textHtml } from './text-html.js'

const texts = {
  sentence: 'You can {link} at <b>any</b> time.',
  signedIn: 'You are signed in as {name}.'
}
const tHtml = textHtml((key) => texts[key] ?? key)
const safe = (html) => new nunjucks.runtime.SafeString(html)

describe('#textHtml', () => {
  test("escapes the translator's text and keeps the template's link", () => {
    const html = tHtml('sentence', { link: safe('<a href="/cookies">change your settings</a>') })

    expect(String(html)).toBe('You can <a href="/cookies">change your settings</a> at &lt;b&gt;any&lt;/b&gt; time.')
  })

  test('escapes a value that is not marked safe', () => {
    expect(String(tHtml('signedIn', { name: '<script>' }))).toBe('You are signed in as &lt;script&gt;.')
  })

  test('does not fill in placeholders inside a value', () => {
    expect(String(tHtml('signedIn', { name: safe('{name}') }))).toBe('You are signed in as {name}.')
  })

  test('leaves a placeholder with no value as it is', () => {
    expect(String(tHtml('signedIn'))).toBe('You are signed in as {name}.')
  })

  test('is safe HTML, so Nunjucks does not escape it again', () => {
    expect(tHtml('signedIn', { name: 'Jo' })).toBeInstanceOf(nunjucks.runtime.SafeString)
  })
})
