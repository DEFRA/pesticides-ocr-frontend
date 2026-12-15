import { getSession } from '#/server/common/helpers/get-session.js'
import { FEATURE_FLAGS } from '#/server/common/constants/feature-flags.js'
import { redirectToNextPage } from '#/server/common/helpers/journey-navigation.js'
import { CHECK_ANSWERS_PAGE, getNextPage } from '#/server/common/helpers/journey.js'
import { buildErrorSummary } from '#/server/common/helpers/build-error-summary.js'
import { requestEmailVerification } from '#/server/common/helpers/email-verification-client.js'
import {
  CHECK_YOUR_EMAIL_PAGE,
  EMAIL_NOT_VERIFIED_FLASH,
  EMAIL_NOT_VERIFIED_MESSAGE,
  clearEmailVerification,
  hasUnexpiredLink,
  isEmailVerified,
  isVerificationFor,
  startEmailVerification,
  verificationErrorMessage
} from '#/server/common/helpers/email-verification.js'

const VIEW = 'qualifying-questions/business-contact/index'

export const get = {
  handler(request, h) {
    request.yar.set('formSession', getSession(request, 'formSession'))

    return h.view(VIEW, {
      values: getSession(request, 'formSession')['primaryContact'],
      ...(request.yar.flash(EMAIL_NOT_VERIFIED_FLASH).length > 0 && {
        emailNotVerifiedMessage: EMAIL_NOT_VERIFIED_MESSAGE
      })
    })
  }
}

// Always on to check your email, even from check answers (?change=true), so a
// changed email address is verified too. Change mode goes with it, so it can
// return to check answers. A new link is only sent when the address changed or
// the last link has expired; coming back unchanged keeps the link already sent.
export const post = {
  async handler(request, h) {
    const payload = request.payload
    const formSession = getSession(request, 'formSession')

    formSession['primaryContact'] = payload
    request.yar.set('formSession', formSession)

    if (!request.featureFlags.isEnabled(FEATURE_FLAGS.EMAIL_VERIFICATION)) {
      return h.redirect(request.query?.change === 'true' ? CHECK_ANSWERS_PAGE : '/business-name')
    }

    if (!isVerificationFor(request, payload.contactEmail)) {
      clearEmailVerification(request)
    }

    // An address already confirmed on this journey has nothing more to verify.
    if (isEmailVerified(request)) {
      return redirectToNextPage(request, h, getNextPage('/business-contact', formSession))
    }

    if (!hasUnexpiredLink(request)) {
      const result = await requestEmailVerification(request, payload.contactEmail)

      if (result.error) {
        const message = verificationErrorMessage(result.error)
        return h.view(VIEW, {
          values: payload,
          ...buildErrorSummary([{ path: ['contactEmail'], message }])
        })
      }
      startEmailVerification(request, payload.contactEmail, result)
    }

    return h.redirect(`${CHECK_YOUR_EMAIL_PAGE}${request.url.search}`)
  }
}
