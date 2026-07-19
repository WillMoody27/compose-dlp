# Compose DLP — browser extension

Manifest V3 extension for Chrome and Firefox. Flags likely PII (SSN,
credit card, API key, phone number shapes) in messages sent to Claude or
ChatGPT, at the moment Enter is pressed to send. Reports only a masked
snippet and which pattern matched — never the actual message text — to a
configured API endpoint.

## Files

- `manifest.json` — MV3 manifest, works in both Chrome and Firefox (the
  `browser_specific_settings.gecko.id` key is required for Firefox;
  Chrome ignores it).
- `patterns.js` — the detection logic. Regex pattern-matching, not
  verified PII detection — expect false positives and false negatives.
- `content-script.js` — hooks Enter-to-send on claude.ai/chatgpt.com,
  generic to whatever element has focus (not hardcoded to either site's
  specific composer, so it survives their DOM changing).
- `background.js` — resolves where to report (see Configuration below)
  and forwards flagged alerts there.
- `options.html` / `options.js` — manual configuration UI for
  organizations without central browser policy management.
- `managed_schema.json` — schema for IT-pushed configuration via Chrome
  Enterprise policy / Firefox enterprise policy, so a company can deploy
  this with zero per-user setup.

## Configuration

The extension needs both an **API endpoint** and an **API key** (the key
authenticates and identifies the account server-side, like a Stripe secret
key — get it from your account's Setup page after signing up). Two ways it
learns these:

1. **Managed policy** (recommended for real deployments) — IT pushes
   `apiUrl` and `apiKey` via Google Admin console (Chrome Browser Cloud
   Management), Microsoft Intune, or any MDM that supports Chrome/Firefox
   enterprise policies, using `managed_schema.json`. The options page
   detects this and shows a "centrally managed" notice instead of input
   fields. Zero per-user setup — install and configuration both happen
   centrally.
2. **Options page** — for smaller organizations without central policy
   management, an admin opens the extension's options page once and types
   both values in.

If either is missing, alerts are logged to the console and dropped — this
extension never has a hardcoded default backend or key to phone home to.

## Local testing

- Chrome: `chrome://extensions` → Developer mode → **Load unpacked** →
  select this folder.
- Firefox: `about:debugging#/runtime/this-firefox` → **Load Temporary
  Add-on** → select `manifest.json`.

Then open the extension's options page and point it at a running backend
(see `../server/`, once that exists) before testing — with no `apiUrl`
configured, everything gets logged and dropped by design.

## Publishing (the real "smooth" path)

See the main project README for the Chrome Web Store (Unlisted) and
Firefox AMO signing steps — required by both browsers before any
force-install policy will work. This is a one-time setup per extension
version, done outside this codebase (needs your own developer accounts).
