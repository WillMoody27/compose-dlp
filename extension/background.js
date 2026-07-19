// Forwards a compose-time alert to the configured Compose DLP API. Unlike
// the earlier device-mdm prototype, this doesn't depend on a companion
// desktop agent running on the same machine — it talks directly to a
// hosted backend, which is what makes "install via your existing MDM/
// browser management, nothing else to deploy" possible.
//
// Config resolution order:
//   1. chrome.storage.managed — set centrally by IT via Google Admin
//      console / Chrome Browser Cloud Management / Intune / Jamf, using
//      the schema in managed_schema.json. Zero end-user setup when this is
//      present — the whole point of supporting it.
//   2. chrome.storage.local — set once via the options page, for smaller
//      shops without central browser policy management.
//   3. Neither present: alerts are queued in memory and dropped (logged),
//      nothing is sent anywhere. No hardcoded default backend — this
//      extension should never phone home to an endpoint nobody configured.

// apiKey is what actually authenticates and identifies the tenant server-
// side (like a Stripe secret key) — it's the thing that must stay private.
// It's fine for it to live in chrome.storage.managed/local on end-user
// machines because those are per-install, not shipped in the extension's
// public source; it should never be hardcoded here.
async function getConfig() {
  const managed = await chrome.storage.managed.get(['apiUrl', 'apiKey']).catch(() => ({}));
  if (managed && managed.apiUrl && managed.apiKey) return { ...managed, source: 'managed' };

  const local = await chrome.storage.local.get(['apiUrl', 'apiKey']);
  if (local && local.apiUrl && local.apiKey) return { ...local, source: 'local' };

  return { apiUrl: null, apiKey: null, source: 'unconfigured' };
}

// A stable per-install identifier, since there's no device agent to supply
// one. Not tied to a real identity yet — just enough to tell "the same
// browser profile sent these two alerts" apart from "two different
// people." Swap for real SSO/user identity once the backend supports it.
async function getReporterId() {
  const stored = await chrome.storage.local.get(['reporterId']);
  if (stored.reporterId) return stored.reporterId;

  const reporterId = crypto.randomUUID();
  await chrome.storage.local.set({ reporterId });
  return reporterId;
}

chrome.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== 'cdlp-compose-alert') return;

  (async () => {
    const config = await getConfig();
    if (!config.apiUrl || !config.apiKey) {
      console.warn('Compose DLP: not configured (need both an API endpoint and an API key — managed policy or options page) — alert dropped.', message);
      return;
    }

    const reporterId = await getReporterId();

    try {
      await fetch(`${config.apiUrl.replace(/\/$/, '')}/api/alerts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': config.apiKey,
        },
        body: JSON.stringify({
          reporterId,
          patternLabel: message.patternLabel,
          maskedSnippet: message.maskedSnippet,
          contentLength: message.contentLength,
          site: message.site,
          detectedAt: new Date().toISOString(),
        }),
      });
    } catch (err) {
      console.warn('Compose DLP: failed to reach API endpoint:', err.message);
    }
  })();
});
