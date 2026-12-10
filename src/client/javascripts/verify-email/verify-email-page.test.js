import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'

import { initVerifyEmailPage } from './verify-email-page.js'

function makeElement(tag = 'div') {
  const attrs = new Map()
  const el = {
    tag,
    className: '',
    textContent: '',
    dataset: {},
    children: [],
    removed: false,
    focused: false,
    setAttribute: (k, v) => attrs.set(k, v),
    getAttribute: (k) => attrs.get(k) ?? null,
    focus() {
      el.focused = true
    },
    remove() {
      el.removed = true
    },
    after(next) {
      el.next = next
    },
    appendChild(child) {
      el.children.push(child)
    }
  }
  return el
}

// The page as the script sees it: a form with a button, a heading and the
// grid column that holds the paragraphs and the form.
function setupDom({ withHeading = true, withMain = true } = {}) {
  const button = makeElement('button')
  const heading = makeElement('h1')
  const paragraph = makeElement('p')
  const pageForm = makeElement('form')
  const main = makeElement('main')
  main.querySelectorAll = () => [paragraph]
  main.querySelector = (selector) => (selector === 'form' ? pageForm : null)

  const form = makeElement('form')
  form.action = 'http://localhost:3000/verify-email'
  form.querySelector = () => button
  const listeners = {}
  form.addEventListener = (type, fn) => {
    listeners[type] = fn
  }

  const created = []
  const documentStub = {
    title: 'Confirm your email address | OCR Register',
    querySelector: (selector) => {
      if (selector === 'form[data-verify-email-ajax]') return form
      if (selector === 'h1') return withHeading ? heading : null
      if (selector === 'main .govuk-grid-column-two-thirds') return withMain ? main : null
      return null
    },
    createElement: (tag) => {
      const el = makeElement(tag)
      created.push(el)
      return el
    }
  }
  const windowStub = { location: { reload: vi.fn(), assign: vi.fn() } }

  vi.stubGlobal('document', documentStub)
  vi.stubGlobal('window', windowStub)

  const submit = async () => {
    const event = { preventDefault: vi.fn() }
    await listeners.submit(event)
    return event
  }

  return { form, button, heading, paragraph, pageForm, main, created, documentStub, windowStub, listeners, submit }
}

const jsonResponse = (body, ok = true) => ({ ok, json: async () => body })

describe('#initVerifyEmailPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('Should do nothing when the page has no confirm form', () => {
    vi.stubGlobal('document', { querySelector: () => null })

    expect(() => initVerifyEmailPage()).not.toThrow()
  })

  test('Should not act until the form is submitted', () => {
    const dom = setupDom()

    initVerifyEmailPage()

    expect(dom.listeners.submit).toBeTypeOf('function')
    expect(fetch).not.toHaveBeenCalled()
  })

  test('Should post to the form action for JSON and disable the button', async () => {
    const dom = setupDom()
    fetch.mockResolvedValueOnce(jsonResponse({ redirectTo: '/business-name' }))
    initVerifyEmailPage()

    const event = await dom.submit()

    expect(event.preventDefault).toHaveBeenCalled()
    expect(dom.button.getAttribute('disabled')).toBe('disabled')
    expect(fetch).toHaveBeenCalledWith('http://localhost:3000/verify-email', {
      method: 'POST',
      headers: { Accept: 'application/json' }
    })
  })

  test('Should follow a plain redirect as a real navigation', async () => {
    const dom = setupDom()
    fetch.mockResolvedValueOnce(jsonResponse({ redirectTo: '/business-name' }))
    initVerifyEmailPage()

    await dom.submit()

    expect(dom.windowStub.location.assign).toHaveBeenCalledWith('/business-name')
  })

  test('Should reload the page when the response is not OK', async () => {
    const dom = setupDom()
    fetch.mockResolvedValueOnce(jsonResponse({}, false))
    initVerifyEmailPage()

    await dom.submit()

    expect(dom.windowStub.location.reload).toHaveBeenCalled()
  })

  test('Should reload the page when the request fails', async () => {
    const dom = setupDom()
    fetch.mockRejectedValueOnce(new Error('network'))
    initVerifyEmailPage()

    await dom.submit()

    expect(dom.windowStub.location.reload).toHaveBeenCalled()
  })

  describe('When the next step is chained automatically', () => {
    const chained = { heading: 'Your email address has been verified', paragraphs: ['Done.'], action: { auto: true, action: '/check-your-email' } }

    test('Should go straight to where the next step says', async () => {
      const dom = setupDom()
      fetch.mockResolvedValueOnce(jsonResponse(chained)).mockResolvedValueOnce(jsonResponse({ redirectTo: '/business-name' }))
      initVerifyEmailPage()

      await dom.submit()

      expect(fetch).toHaveBeenLastCalledWith('/check-your-email', expect.objectContaining({ method: 'POST' }))
      expect(dom.windowStub.location.assign).toHaveBeenCalledWith('/business-name')
    })

    test('Should show the next step page when it has no redirect', async () => {
      const dom = setupDom()
      fetch
        .mockResolvedValueOnce(jsonResponse(chained))
        .mockResolvedValueOnce(jsonResponse({ heading: 'There is a problem', paragraphs: ['Try again.'] }))
      initVerifyEmailPage()

      await dom.submit()

      expect(dom.heading.textContent).toBe('There is a problem')
    })

    test('Should fall back to the first outcome when the next step is not OK', async () => {
      const dom = setupDom()
      fetch.mockResolvedValueOnce(jsonResponse(chained)).mockResolvedValueOnce(jsonResponse({}, false))
      initVerifyEmailPage()

      await dom.submit()

      expect(dom.heading.textContent).toBe('Your email address has been verified')
    })

    test('Should fall back to the first outcome when the next step fails', async () => {
      const dom = setupDom()
      fetch.mockResolvedValueOnce(jsonResponse(chained)).mockRejectedValueOnce(new Error('network'))
      initVerifyEmailPage()

      await dom.submit()

      expect(dom.heading.textContent).toBe('Your email address has been verified')
    })
  })

  describe('When the outcome is shown on the page', () => {
    test('Should replace the heading, title and paragraphs and move focus', async () => {
      const dom = setupDom()
      fetch.mockResolvedValueOnce(jsonResponse({ heading: 'The verification link has expired', paragraphs: ['Verification links expire 15 minutes after we send them and you can only use them once.', 'Go back.'] }))
      initVerifyEmailPage()

      await dom.submit()

      expect(dom.heading.textContent).toBe('The verification link has expired')
      expect(dom.documentStub.title).toBe('The verification link has expired | OCR Register')
      expect(dom.paragraph.removed).toBe(true)
      expect(dom.pageForm.removed).toBe(true)
      expect(dom.created.map((el) => el.textContent)).toEqual(['Verification links expire 15 minutes after we send them and you can only use them once.', 'Go back.'])
      expect(dom.created[0].className).toBe('govuk-body')
      expect(dom.heading.getAttribute('tabindex')).toBe('-1')
      expect(dom.heading.focused).toBe(true)
    })

    test('Should add a button for an action the applicant has to take', async () => {
      const dom = setupDom()
      fetch.mockResolvedValueOnce(
        jsonResponse({ heading: 'The verification link has expired', paragraphs: [], action: { text: 'Request a new verification link', action: '/check-your-email/resend' } })
      )
      initVerifyEmailPage()

      await dom.submit()

      const form = dom.created.find((el) => el.tag === 'form')
      const button = dom.created.find((el) => el.tag === 'button')
      expect(form.method).toBe('post')
      expect(form.action).toBe('/check-your-email/resend')
      expect(button.textContent).toBe('Request a new verification link')
      expect(button.className).toBe('govuk-button')
      expect(dom.main.children).toContain(form)
    })

    test('Should cope with a page that has no paragraphs', async () => {
      const dom = setupDom()
      fetch.mockResolvedValueOnce(jsonResponse({ heading: 'The verification link has expired' }))
      initVerifyEmailPage()

      await dom.submit()

      expect(dom.heading.textContent).toBe('The verification link has expired')
      expect(dom.created).toHaveLength(0)
    })

    test('Should reload when the heading is missing', async () => {
      const dom = setupDom({ withHeading: false })
      fetch.mockResolvedValueOnce(jsonResponse({ heading: 'The verification link has expired' }))
      initVerifyEmailPage()

      await dom.submit()

      expect(dom.windowStub.location.reload).toHaveBeenCalled()
    })

    test('Should reload when the content column is missing', async () => {
      const dom = setupDom({ withMain: false })
      fetch.mockResolvedValueOnce(jsonResponse({ heading: 'The verification link has expired' }))
      initVerifyEmailPage()

      await dom.submit()

      expect(dom.windowStub.location.reload).toHaveBeenCalled()
    })
  })
})
