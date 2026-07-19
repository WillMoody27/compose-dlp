const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('./db');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

// Prefixed like a Stripe/GitHub token (cdlp_...) so a leaked key is
// recognizable at a glance (in logs, in a git diff, in a support ticket)
// as this specific kind of credential.
function generateApiKey() {
  return 'cdlp_' + crypto.randomBytes(24).toString('hex');
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO sessions (token, userId, expiresAt, createdAt) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expiresAt,
    new Date().toISOString()
  );
  return { token, expiresAt };
}

function getSession(token) {
  if (!token) return null;
  const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!session) return null;
  if (new Date(session.expiresAt) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return session;
}

function deleteSession(token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

// Express middleware: requires a valid session cookie, attaches req.user
// and req.company — this is the dashboard's auth path (a real logged-in
// person), tenant-scoped to whatever company that user belongs to.
function requireAuth(req, res, next) {
  const token = req.cookies && req.cookies.session;
  const session = getSession(token);
  if (!session) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.userId);
  if (!user) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  req.user = user;
  req.company = db.prepare('SELECT * FROM companies WHERE id = ?').get(user.companyId);
  next();
}

// Express middleware: requires a valid X-Api-Key header, attaches
// req.company. This is what the browser extension authenticates with —
// no user session involved, and it's the only thing that determines which
// tenant an incoming alert belongs to (never trusted from the request
// body itself).
function requireApiKey(req, res, next) {
  const apiKey = req.get('X-Api-Key');
  if (!apiKey) return res.status(401).json({ ok: false, error: 'Missing X-Api-Key' });

  const company = db.prepare('SELECT * FROM companies WHERE apiKey = ?').get(apiKey);
  if (!company) return res.status(401).json({ ok: false, error: 'Invalid API key' });

  req.company = company;
  next();
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateApiKey,
  createSession,
  getSession,
  deleteSession,
  requireAuth,
  requireApiKey,
};
