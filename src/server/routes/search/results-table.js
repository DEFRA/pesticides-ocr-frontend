import { dateText } from '#/server/common/helpers/date-text.js'

export const buildResultRows = (operators, t) =>
  operators.map((operator) => [
    { text: operator.reference },
    { text: operator.businessName },
    { text: operator.contact.name },
    { text: operator.address.postcode },
    { text: operator.registeredDate ? dateText(operator.registeredDate, t) : '' }
  ])
