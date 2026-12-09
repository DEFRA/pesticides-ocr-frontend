# Frontend Analysis — Magic Link (MLV-7/MLV-8) & RBAC

_Analysed on: 30 Nov 2026_

This doc captures the findings from investigating a set of untracked frontend
files that appeared in the `main` working tree, so this context isn't lost.
**The code described here has been reverted from `main`** (via `git clean`)
because it already exists, further along, on a separate feature branch that
is intentionally parked pending frontend design sign-off.

## TL;DR

- The files were a **working implementation of the magic-link email
  verification journey** (tickets MLV-7 "Check your email" page and MLV-8
  "Verify email" landing page), matching `magic-link-tickets.md` and
  `magic-link-api-design.md`.
- This is **not** the RBAC returning-applicant flow described in
  `external-user-rbac-frontend-changes.md` — that remains a design-only doc,
  not implemented anywhere yet.
- The real, authoritative version of this work already exists on commit
  `a1dc9b8` (`feat(FE-549): add verify-email journey with magic-link API
integration`) and follow-up commits `6f09678`, `f7d8624`, on a branch that
  was deliberately kept separate from `main` until frontend design is
  finalised.
- `main` has since moved on independently (e.g. `b74f61a` — "Update the
  frontend register journey to prototype version 1.4 (#64)"), so there will
  be some drift to reconcile whenever the FE-549 branch is merged in.

## Files involved (now reverted from `main`)

- `magic-link-api-design.md`
- `external-user-rbac-frontend-changes.md`
- `src/client/javascripts/verify-email/verify-email-page.js`
- `src/server/common/helpers/email-verification-client.js` (+ test)
- `src/server/common/helpers/email-verification.js` (+ test)
- `src/server/routes/qualifying-questions/check-your-email/*`
- `src/server/routes/qualifying-questions/verify-email/*`
- `src/server/routes/qualifying-questions/register-choice/*`
- `src/server/routes/qualifying-questions/update-registration/*`
- `test-helpers/email-verification-helpers.js`
- `src/server/routes/qualifying-questions/business-contact/controller.unit.test.js`

## What was implemented (on the FE-549 branch, not on `main`)

### MLV-7 — "Check your email" page

- Page shown after an applicant submits their email, telling them to check
  their inbox.
- Resend-link option, expiry messaging, and cross-device guidance (i.e. "if
  you open the link on a different device than you registered on").

### MLV-8 — "Verify email" landing page

- Page the applicant lands on when they click the magic link in their email.
- "Confirm email address" button (POST) — **critically, the GET of the page
  itself never verifies the token**; only an explicit click does (design
  constraint D5 in `magic-link-api-design.md` §5.2).
- `verify-email-page.js` is a **progressive enhancement** layer:
  - Intercepts the form submit, POSTs via `fetch`, and re-renders the outcome
    in place (no full page reload) when JS is available.
  - Falls back to a normal POST + server-rendered page when JS is
    unavailated/fails — so D5 holds regardless of JS.
  - Handles same-browser "auto-chaining": after verifying, it can silently
    advance to the next step (e.g. back to `/check-your-email` or on into the
    journey) without flashing an intermediate "Email confirmed" page.
  - Moves focus to the new heading on DOM swap for screen reader
    announcement (WCAG 2.2.1 compliance).
- Session helpers / route guards enforce that the email must be verified
  before the applicant can proceed further in the registration journey.

### Register-choice / update-registration

- `register-choice` page added, with a branch/option for "update an existing
  registration".
- **`update-registration` is only a stub** — it currently just points the
  applicant to a helpline. It is **not** the RBAC returning-applicant flow.

## What is NOT done (pending)

- **RBAC returning-applicant flow** (per `external-user-rbac-frontend-changes.md`):
  - Entirely unimplemented. The doc is design-only and explicitly defers
    this work.
  - `update-registration` stub is the natural integration point for this
    once it's built — currently it's a dead end to a helpline.
  - **Note:** `external-user-rbac-frontend-changes.md` itself was an
    untracked file that was deleted during the revert (`git clean`) and was
    never committed anywhere, so it is not recoverable via git. However, the
    related **backend** RBAC documentation still exists and likely covers
    the same underlying design, in `pesticides-ocr-backend`:
    - `docs/external-user-rbac-spec.html`
    - `docs/external-user-rbac-tester-guide.md`
    - `docs/external-user-rbac.postman_collection.json`
    - `src/routes/registration/external-user-rbac.integration.test.js`
      Use these as the reference if the frontend-specific doc needs to be
      reconstructed.
- **Merge of FE-549 branch into `main`**: not yet done, waiting on frontend
  design finalisation. Expect drift against the updated register journey
  (prototype v1.4, commit `b74f61a`) and other changes merged to `main` since
  the branch was parked.
- No verification yet of how much `main` has diverged from the FE-549 branch
  (commit count / overlapping files) — worth checking before attempting the
  merge, to size the effort and spot likely conflict points (e.g.
  `register-choice`, navigation/session helpers).

## Suggested next steps (when ready to merge FE-549)

1. Rebase (or merge `main` into) the FE-549 branch early to surface
   conflicts before the final merge, rather than all at once.
2. Re-run the full test suite after rebasing — `verify-email` tests may
   reference routes/helpers that have since changed shape on `main`.
3. Revisit the `register-choice` → `update-registration` stub once the RBAC
   design is finalised, since that's the seam where the RBAC flow will need
   to plug in.
4. Confirm the magic-link frontend work still matches the backend API
   contract in `magic-link-api-design.md` (backend MLV-1/MLV-3), in case the
   backend has evolved since the branch was parked.
