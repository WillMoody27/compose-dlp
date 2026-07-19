async function init() {
  const managed = await chrome.storage.managed.get(['apiUrl']).catch(() => ({}));
  if (managed && managed.apiUrl) {
    document.getElementById('managed-notice').classList.add('visible');
    document.getElementById('manual-config').style.display = 'none';
    return;
  }

  const local = await chrome.storage.local.get(['apiUrl', 'apiKey']);
  if (local.apiUrl) document.getElementById('api-url').value = local.apiUrl;
  if (local.apiKey) document.getElementById('api-key').value = local.apiKey;
}

document.getElementById('save').addEventListener('click', async () => {
  const apiUrl = document.getElementById('api-url').value.trim();
  const apiKey = document.getElementById('api-key').value.trim();

  if (!apiUrl || !apiKey) {
    document.getElementById('status').textContent = 'Both API endpoint and API key are required.';
    document.getElementById('status').style.color = '#a02222';
    return;
  }

  await chrome.storage.local.set({ apiUrl, apiKey });
  document.getElementById('status').textContent = 'Saved.';
  document.getElementById('status').style.color = '#1a7a34';
});

init();
