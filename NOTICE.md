# Notice — read before this touches any real customer's employees

Compose DLP is a browser extension + hosted backend that flags likely PII
(SSN/credit card/API key/phone shapes) in messages employees send to
Claude or ChatGPT. It reports **metadata only** — which pattern matched
and a masked snippet like `***-**-6789` — never the actual message text.

This document covers where the project actually stands and what's still
missing before it should touch a paying customer's real employees.

## What's built and verified

- The extension (`extension/`): Chrome + Firefox, Enter-to-send detection,
  regex pattern matching, reports to a configured API endpoint.
- The backend (`server/`): multi-tenant — each company gets its own
  account and API key at signup, alerts are strictly isolated by company
  (verified live: two companies signed up, each posted an alert via its
  own key, each dashboard session sees only its own company's alerts, an
  invalid or rotated-out key is rejected).
- Password auth (bcrypt-hashed, session cookies), API key rotation.

## What's explicitly NOT built yet — do not sell against these until they exist

- **No privacy policy or terms of service.** Before anyone signs up for
  real, the signup flow needs to link to both, and the company needs an
  actual privacy policy describing what's collected (masked snippets,
  pattern labels, site, a random per-browser reporter ID — not real
  names/emails yet) and how long it's retained.
- **No data processing agreement (DPA) or GDPR/CCPA compliance review.**
  If any customer has employees in the EU/UK or California, this matters
  before they onboard, not after.
- **No email verification, password reset, or account recovery.** Signup
  currently trusts whatever email is typed in. Fine for testing, not for
  real accounts.
- **No billing.** There's no subscription/payment flow at all yet.
- **No admin notice-to-employees mechanism.** This product doesn't (and
  shouldn't) handle telling a customer's employees they're being monitored
  — that's the customer's legal obligation, not something this tool
  automates. But the signup/onboarding flow should eventually make that
  obligation impossible to miss (a required acknowledgment, links to
  guidance), not just assume the customer already knows.
- **HTTPS/production hardening not yet configured** — `secure: isProd`
  cookie flag exists in `server/index.js` but needs a real TLS-terminated
  deployment to matter; nothing here has been deployed publicly yet.

## The legal line that doesn't move

Depending on jurisdiction, an employer monitoring what employees paste
into AI chat tools — even in this masked-metadata form — can implicate
wiretapping statutes, computer-fraud statutes, and state or EU
employee-monitoring notice/consent requirements. **That obligation sits
with each customer deploying this to their own employees**, not with this
codebase — but as the vendor, get real legal counsel before writing a
terms of service, a privacy policy, or a DPA, and before actively selling
this to businesses. Nothing in this repository or its documentation is
legal advice.

## License

Proprietary — see `LICENSE`. Not open source; this is intended to be sold.
