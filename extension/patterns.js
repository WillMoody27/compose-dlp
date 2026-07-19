// Local, on-device pattern matching for common sensitive-data shapes — not
// verified PII detection. Expect false positives (a random number that
// happens to look like an SSN) and false negatives (anything that doesn't
// match a known shape). Only ever produces a masked snippet + which
// pattern matched — the actual composed text never leaves this function.

const CDLP_PATTERNS = [
  {
    label: 'SSN-like',
    regex: /\b\d{3}-\d{2}-\d{4}\b/,
    mask: (m) => `***-**-${m.slice(-4)}`,
  },
  {
    label: 'Credit card-like',
    regex: /\b(?:\d[ -]?){13,19}\b/,
    validate: (m) => cdlpLuhnCheck(m.replace(/[ -]/g, '')),
    mask: (m) => `**** **** **** ${m.replace(/[ -]/g, '').slice(-4)}`,
  },
  {
    label: 'AWS access key',
    regex: /\bAKIA[0-9A-Z]{16}\b/,
    mask: (m) => `${m.slice(0, 4)}...${m.slice(-4)}`,
  },
  {
    label: 'GitHub token',
    regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
    mask: (m) => `${m.slice(0, 6)}...${m.slice(-4)}`,
  },
  {
    label: 'OpenAI-style API key',
    regex: /\bsk-[A-Za-z0-9]{20,}\b/,
    mask: (m) => `${m.slice(0, 5)}...${m.slice(-4)}`,
  },
  {
    label: 'Phone number-like',
    regex: /\b\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/,
    mask: (m) => `***-***-${m.slice(-4)}`,
  },
];

function cdlpLuhnCheck(digits) {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function cdlpScanText(text) {
  const hits = [];
  for (const p of CDLP_PATTERNS) {
    const match = text.match(p.regex);
    if (!match) continue;
    if (p.validate && !p.validate(match[0])) continue;
    hits.push({ label: p.label, masked: p.mask(match[0]) });
  }
  return hits;
}
