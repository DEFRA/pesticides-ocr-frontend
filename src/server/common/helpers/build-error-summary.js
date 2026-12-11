import { english } from './i18n.js'

// Validation messages are keys into the locale files; t gives the page's text.
export function buildErrorSummary(error, t = english) {
  if (!error) { return {} }
  const details = error.details ?? error
  const errors = {}
  const errorList = []
  for (const { path, message, context } of details) {
    const key = path.join('.')
    if (errors[key]) { continue }
    // Joi's context (e.g. limit) fills in placeholders such as {limit}.
    const text = t(message, context)
    // The field's message, read out after "Error:" in the page's language.
    errors[key] = { text, visuallyHiddenText: t('common.errorVisuallyHidden') }
    errorList.push({ text, href: `#${key}` })
  }
  return { errors, errorList }
}
