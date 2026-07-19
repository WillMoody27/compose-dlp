const path = require('path');
const { DatabaseSync } = require('node:sqlite');

// Real SQLite, not flat JSON files — the earlier device-mdm prototype used
// flat files behind one shared static key, fine for a single-user personal
// tool but not appropriate once this holds multiple companies' data behind
// per-account auth. Uses Node's built-in node:sqlite (Node 22.5+) rather
// than better-sqlite3 specifically to avoid a native-compilation
// dependency — one less thing that can fail to install on a deploy target.
// Still marked experimental by Node as of this writing; revisit if it
// causes problems, but the SQL surface used here is narrow and stable.
const DB_PATH = path.join(__dirname, 'compose-dlp.db');
const db = new DatabaseSync(DB_PATH);
// Not WAL: WAL needs mmap'd shared-memory locking that some filesystems
// (network mounts, some sandboxes/containers) don't support, and fails
// with an opaque "disk I/O error" there. Default rollback-journal mode
// works everywhere and is fine for this scale.
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    apiKey TEXT NOT NULL UNIQUE,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    companyId TEXT NOT NULL REFERENCES companies(id),
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    userId TEXT NOT NULL REFERENCES users(id),
    expiresAt TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  -- reporterId is a random per-browser-install identifier the extension
  -- generates itself (see extension/background.js) — not a real employee
  -- identity yet. companyId is never trusted from client input anywhere
  -- in index.js; it's always derived server-side from the authenticated
  -- API key or session, which is what actually keeps tenants isolated.
  CREATE TABLE IF NOT EXISTS alerts (
    id TEXT PRIMARY KEY,
    companyId TEXT NOT NULL REFERENCES companies(id),
    reporterId TEXT,
    patternLabel TEXT NOT NULL,
    maskedSnippet TEXT,
    contentLength INTEGER,
    site TEXT,
    detectedAt TEXT NOT NULL,
    receivedAt TEXT NOT NULL,
    acknowledged INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_alerts_company ON alerts(companyId);
  CREATE INDEX IF NOT EXISTS idx_users_company ON users(companyId);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(userId);
`);

module.exports = db;
