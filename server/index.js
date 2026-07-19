const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');
const {
  hashPassword,
  verifyPassword,
  generateApiKey,
  createSession,
  deleteSession,
  requireAuth,
  requireApiKey,
} = require('./auth');

const app = express();
const PORT = process.env.PORT || 5000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function setSessionCookie(res, token, expiresAt) {
  res.cookie('session', token, {
    httpOnly: true,
    secure: isProd, // requires HTTPS in production — set NODE_ENV=production behind TLS
    sameSite: 'lax',
    expires: new Date(expiresAt),
  });
}

// ---------- Auth (dashboard signup/login) ----------

app.post('/api/signup', (req, res) => {
  try {
    const { companyName, email, password } = req.body;
    if (!companyName || !email || !password) {
      return res.status(400).json({ ok: false, error: 'companyName, email, and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ ok: false, error: 'Password must be at least 8 characters' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return res.status(400).json({ ok: false, error: 'An account with that email already exists' });
    }

    const companyId = crypto.randomUUID();
    const apiKey = generateApiKey();
    const now = new Date().toISOString();
    db.prepare('INSERT INTO companies (id, name, apiKey, createdAt) VALUES (?, ?, ?, ?)').run(
      companyId,
      companyName,
      apiKey,
      now
    );

    const userId = crypto.randomUUID();
    db.prepare('INSERT INTO users (id, companyId, email, passwordHash, createdAt) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      companyId,
      normalizedEmail,
      hashPassword(password),
      now
    );

    const { token, expiresAt } = createSession(userId);
    setSessionCookie(res, token, expiresAt);

    res.json({ ok: true, company: { id: companyId, name: companyName, apiKey } });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ ok: false, error: 'email and password are required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ ok: false, error: 'Invalid email or password' });
    }

    const { token, expiresAt } = createSession(user.id);
    setSessionCookie(res, token, expiresAt);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/logout', (req, res) => {
  const token = req.cookies && req.cookies.session;
  if (token) deleteSession(token);
  res.clearCookie('session');
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, (req, res) => {
  res.json({
    ok: true,
    user: { id: req.user.id, email: req.user.email },
    company: { id: req.company.id, name: req.company.name, apiKey: req.company.apiKey },
  });
});

// Rotate the API key (e.g. if it leaked) — the old key stops working the
// instant this runs, since requireApiKey looks it up fresh on every
// request rather than caching anything.
app.post('/api/company/rotate-key', requireAuth, (req, res) => {
  const newKey = generateApiKey();
  db.prepare('UPDATE companies SET apiKey = ? WHERE id = ?').run(newKey, req.company.id);
  res.json({ ok: true, apiKey: newKey });
});

// ---------- Extension-facing (API key auth, no session/cookie involved) ----------

app.post('/api/alerts', requireApiKey, (req, res) => {
  try {
    const { reporterId, patternLabel, maskedSnippet, contentLength, site, detectedAt } = req.body;
    if (!patternLabel) return res.status(400).json({ ok: false, error: 'patternLabel is required' });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO alerts (id, companyId, reporterId, patternLabel, maskedSnippet, contentLength, site, detectedAt, receivedAt, acknowledged)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(
      id,
      req.company.id, // derived from the API key, never from the request body
      reporterId || null,
      patternLabel,
      maskedSnippet || null,
      contentLength ?? null,
      site || null,
      detectedAt || now,
      now
    );

    res.json({ ok: true, id });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ---------- Dashboard-facing (session auth, tenant-scoped) ----------

app.get('/api/alerts', requireAuth, (req, res) => {
  const alerts = db.prepare('SELECT * FROM alerts WHERE companyId = ? ORDER BY detectedAt DESC').all(req.company.id);
  res.json(alerts.map((a) => ({ ...a, acknowledged: !!a.acknowledged })));
});

app.post('/api/alerts/:id/acknowledge', requireAuth, (req, res) => {
  const alert = db.prepare('SELECT * FROM alerts WHERE id = ? AND companyId = ?').get(req.params.id, req.company.id);
  if (!alert) return res.status(404).json({ ok: false, error: 'Unknown alert' });

  db.prepare('UPDATE alerts SET acknowledged = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Compose DLP server listening on http://localhost:${PORT}`);
});
