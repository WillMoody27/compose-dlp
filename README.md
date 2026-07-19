# Compose DLP

> Read [`NOTICE.md`](./NOTICE.md) before this touches any real customer's
> employees — covers what's built, verified, and explicitly still missing
> (privacy policy, ToS, GDPR review, billing).

Catches likely PII (SSN, credit card, API key, phone number shapes) in
messages sent to Claude or ChatGPT, at the moment they're sent. Reports
only a masked snippet and which pattern matched — never the actual message
text — to a hosted dashboard.

Two pieces:

- **`extension/`** — Manifest V3 browser extension, Chrome + Firefox. No
  companion desktop agent required — installs through whatever
  device/browser management a customer already has (Google Admin console,
  Intune, Jamf, or just manually for smaller shops). See
  `extension/README.md`.
- **`server/`** — multi-tenant backend + dashboard. Each company signs up,
  gets its own API key, and only ever sees its own alerts — verified live
  with two separate companies to confirm no cross-tenant data leakage. See
  below for setup.

This is the deliberately narrower, faster-to-ship follow-on to an earlier
prototype (`../device-mdm`) that tried to be a full custom Mac MDM. That
one hit exactly the walls you'd expect — no real Apple enrollment, root
elevation needed for anything system-level, single shared admin key, flat
JSON files. Compose DLP drops all of that: no agent, no device management,
just the one thing worth selling on its own — piggybacking on
infrastructure customers already have and trust, rather than asking them
to trust a new one.

## 1. Run the server

```
cd server
npm install
npm start
```

Requires **Node 22.5+** (uses the built-in `node:sqlite` module —
deliberately not a native-compiled dependency like `better-sqlite3`, so
there's nothing to fail to compile on a deploy target).

Opens at `http://localhost:5000`. Sign up (creates a company + your first
admin login + an API key), or log in if you already have an account.

Data lives in `server/compose-dlp.db` (SQLite, gitignored). If this ever
throws `disk I/O error` on startup, it's very likely running from a
network-mounted or cloud-synced folder (iCloud Drive, Dropbox, some VM
mounts) that doesn't support SQLite's file locking — run it from a normal
local path instead.

## 2. Configure the extension

Load `extension/` unpacked (see `extension/README.md`) or install it
however your target browsers are managed, then either:

- **Managed policy** (recommended, zero per-user setup) — push the JSON
  shown on the dashboard's **Setup** page via your organization's Chrome/
  Firefox enterprise policy.
- **Manual** — open the extension's options page and paste in the API
  endpoint + key from the same **Setup** page.

Test it: type something matching a pattern (e.g. `123-45-6789`) into
Claude or ChatGPT's composer and press Enter. Check the dashboard's
**Alerts** tab.

## 3. The multi-tenant model

Each company that signs up gets:
- Its own row in `companies`, with a unique API key (`cdlp_...`).
- One or more `users` (email + bcrypt-hashed password) who can log in to
  the dashboard.
- Alerts strictly scoped by `companyId`, which is **always** derived
  server-side from the authenticated API key (extension) or session
  (dashboard) — never trusted from request bodies. This is the property
  that keeps tenants isolated; see `server/index.js` and
  `server/auth.js`.

Rotate a company's API key from the Setup page if it ever leaks — the old
key is rejected immediately (looked up fresh on every request, nothing
cached).

## What this is / isn't, right now

- **Pattern-matching, not verified PII detection or real DLP.** Expect
  false positives and false negatives — see `extension/README.md`.
- **Enter-to-send only** — clicking a Send button with the mouse isn't
  caught yet.
- **No email verification, password reset, billing, ToS, or privacy
  policy** — see `NOTICE.md`. Not ready for real paying customers until
  those exist.
- **`reporterId` is a random per-browser-install UUID, not a real
  identity** — good enough to tell two browsers apart, not tied to an
  employee's name/email yet. Real identity (SSO, Google Workspace/Entra
  integration) is the natural next step once there's a reason to build it.
- **No published extension yet** — Chrome Web Store (Unlisted) and
  Firefox AMO signing are both required before any real force-install
  policy will work; that's a one-time step outside this codebase, done
  with your own developer accounts. See `extension/README.md`.
