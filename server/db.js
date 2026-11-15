import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const file = resolve(process.env.DB_FILE || 'data/vt-task.db');
mkdirSync(dirname(file), { recursive: true });

export const db = new DatabaseSync(file);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY,
    name           TEXT NOT NULL,
    email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash  TEXT NOT NULL,
    phone          TEXT,
    callmebot_key  TEXT,
    notify_enabled INTEGER NOT NULL DEFAULT 1,
    notify_lead    INTEGER NOT NULL DEFAULT 15,
    allday_time    TEXT DEFAULT '08:00',
    created_at     INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS areas (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    color      TEXT NOT NULL,
    icon       TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS goals (
    id           INTEGER PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    area_id      INTEGER REFERENCES areas(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    target       INTEGER NOT NULL,
    deadline     TEXT,
    bonus_xp     INTEGER NOT NULL,
    completed_at INTEGER,
    created_at   INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id           INTEGER PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    area_id      INTEGER REFERENCES areas(id) ON DELETE SET NULL,
    goal_id      INTEGER REFERENCES goals(id) ON DELETE SET NULL,
    series_id    TEXT,
    title        TEXT NOT NULL,
    notes        TEXT,
    due_date     TEXT NOT NULL,
    due_time     TEXT,
    effort       INTEGER NOT NULL DEFAULT 2,
    completed_at INTEGER,
    missed_at    INTEGER,
    xp_awarded   INTEGER NOT NULL DEFAULT 0,
    notified_at  INTEGER,
    created_at   INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS tasks_user_due ON tasks(user_id, due_date);
  CREATE INDEX IF NOT EXISTS tasks_pending_due ON tasks(due_date) WHERE completed_at IS NULL;
`);

// Columns added after the first release: CREATE TABLE IF NOT EXISTS leaves older files without them.
const taskColumns = new Set(db.prepare('PRAGMA table_info(tasks)').all().map((column) => column.name));
if (!taskColumns.has('missed_at')) db.exec('ALTER TABLE tasks ADD COLUMN missed_at INTEGER');

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
