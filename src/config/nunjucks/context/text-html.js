import nunjucks from 'nunjucks'

const { SafeString } = nunjucks.runtime
const escape = (value) => String(nunjucks.lib.escape(String(value ?? '')))

// A sentence with markup in it, such as a link, as one translatable string:
// "You can {link} at any time." The text is escaped, then each {name} becomes
// params.name: escaped too, unless marked safe (the template's own link HTML,
// passed as `linkHtml | safe`).
export function textHtml(t) {
  return function tHtml(key, params = {}) {
    const fillIn = (placeholder, name) => {
      if (!(name in params)) {
        return placeholder
      }
      return params[name] instanceof SafeString ? String(params[name]) : escape(params[name])
    }

    return new SafeString(escape(t(key)).replace(/\{(\w+)\}/g, fillIn))
  }
}
