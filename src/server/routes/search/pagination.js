import nunjucks from 'nunjucks'

import { english } from '#/server/common/helpers/i18n.js'
import { withLanguage } from '#/server/common/helpers/language-path.js'
import { SEARCH_FIELD } from './options.js'

export const pageHref = (search, page, lang) =>
  withLanguage(
    `/search?${new URLSearchParams({ [SEARCH_FIELD]: search, page })}`,
    lang
  )

const escapeHtml = (text) => String(nunjucks.lib.escape(text))

// "Previous" or "Next", with "page" for screen readers (as GOV.UK's default).
const arrowLink = (t, direction, href) => {
  const label = escapeHtml(t('search.pagination.' + direction))
  const hidden = escapeHtml(t('search.pagination.pageVisuallyHidden'))

  return {
    href,
    html: `${label}<span class="govuk-visually-hidden"> ${hidden}</span>`
  }
}

export function buildPagination(
  search,
  { page, totalPages },
  { t = english, lang } = {}
) {
  if (totalPages <= 1) {
    return null
  }

  const shownPage = Math.min(page, totalPages)
  const pageNumbers = [
    ...new Set([1, shownPage - 1, shownPage, shownPage + 1, totalPages])
  ]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((first, second) => first - second)

  const pageItem = (number) => ({
    number,
    href: pageHref(search, number, lang),
    current: number === page,
    visuallyHiddenText: t('search.pagination.pageNumber', { number })
  })

  const items = pageNumbers.flatMap((number, index) => {
    const gap = index > 0 ? number - pageNumbers[index - 1] : 1
    if (gap === 2) {
      return [pageItem(number - 1), pageItem(number)]
    }
    if (gap > 2) {
      return [{ ellipsis: true }, pageItem(number)]
    }
    return [pageItem(number)]
  })

  return {
    landmarkLabel: t('search.pagination.landmark'),
    ...(page > 1 && {
      previous: arrowLink(
        t,
        'previous',
        pageHref(search, Math.min(page - 1, totalPages), lang)
      )
    }),
    ...(page < totalPages && {
      next: arrowLink(t, 'next', pageHref(search, page + 1, lang))
    }),
    items
  }
}
