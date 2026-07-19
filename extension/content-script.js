// Fires only on Enter-to-send (Shift+Enter stays a newline, matching every
// major chat UI's convention) — a deliberate scope choice. This catches
// messages that were actually submitted, not every keystroke while
// drafting, and deliberately doesn't hook a specific "Send" button per
// site (fragile — these UIs change their DOM often). Clicking Send with
// the mouse instead of pressing Enter isn't caught by this version — a
// known gap, not an oversight.
//
// Generic by design: reads whatever element has focus at the moment of the
// qualifying Enter keypress, rather than hardcoding a selector for either
// site's specific composer. Works for a textarea, an <input>, or a
// contenteditable div — covers both sites without per-site code, and
// survives DOM redesigns that would break a hardcoded selector.
function getEditableText(el) {
  if (!el) return '';
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value || '';
  if (el.isContentEditable) return el.innerText || el.textContent || '';
  return '';
}

document.addEventListener(
  'keydown',
  (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;

    const text = getEditableText(document.activeElement);
    if (!text || !text.trim()) return;

    const hits = cdlpScanText(text);
    if (hits.length === 0) return;

    hits.forEach((hit) => {
      chrome.runtime.sendMessage({
        type: 'cdlp-compose-alert',
        patternLabel: hit.label,
        maskedSnippet: hit.masked,
        contentLength: text.length,
        site: window.location.hostname,
      });
    });
  },
  true // capture phase — runs before the page's own handler can stop it
);
