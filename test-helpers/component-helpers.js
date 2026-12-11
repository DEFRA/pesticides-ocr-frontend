import { fileURLToPath } from 'node:url'
import path from 'path'
import nunjucks from 'nunjucks'
import { load } from 'cheerio'
import { camelCase } from 'lodash'

import * as filters from '#/config/nunjucks/filters/filters.js'
import * as globals from '#/config/nunjucks/globals/globals.js'
import { english } from '#/server/common/helpers/i18n.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const nunjucksTestEnv = nunjucks.configure(
  [
    path.normalize(path.resolve(dirname, '../node_modules/govuk-frontend/dist/')),
    path.normalize(path.resolve(dirname, '../src/server/common/templates')),
    path.normalize(path.resolve(dirname, '../src/server/common/components'))
  ],
  {
    trimBlocks: true,
    lstripBlocks: true
  }
)

Object.entries(globals).forEach(([name, global]) => {
  nunjucksTestEnv.addGlobal(name, global)
})

Object.entries(filters).forEach(([name, filter]) => {
  nunjucksTestEnv.addFilter(name, filter)
})

export function renderComponent(componentName, params, callBlock) {
  const macroPath = `${componentName}/macro.njk`
  const macroName = `app${
    componentName.charAt(0).toUpperCase() + camelCase(componentName.slice(1))
  }`
  const macroParams = JSON.stringify(params, null, 2)
  // Imported with context, so components that show text get the page's t() (English here).
  let macroString = `{%- from "${macroPath}" import ${macroName} with context -%}`

  if (callBlock) {
    macroString += `{%- call ${macroName}(${macroParams}) -%}${callBlock}{%- endcall -%}`
  } else {
    macroString += `{{- ${macroName}(${macroParams}) -}}`
  }

  return load(nunjucksTestEnv.renderString(macroString, { t: english }))
}
