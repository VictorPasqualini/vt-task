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
    position   INTEGER NOT NULL DEFAULT 0,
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
    due_date     TEXT,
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

const areaColumns = new Set(db.prepare('PRAGMA table_info(areas)').all().map((column) => column.name));
if (!areaColumns.has('position')) {
  db.exec('ALTER TABLE areas ADD COLUMN position INTEGER NOT NULL DEFAULT 0');
  // Keep the order people already see: oldest first.
  db.exec('UPDATE areas SET position = (SELECT COUNT(*) FROM areas b WHERE b.user_id = areas.user_id AND (b.created_at < areas.created_at OR (b.created_at = areas.created_at AND b.id < areas.id)))');
}

// Tasks used to require a date. SQLite cannot drop NOT NULL in place, so rebuild the table once.
if (db.prepare('PRAGMA table_info(tasks)').all().find((column) => column.name === 'due_date')?.notnull) {
  db.exec(`
    BEGIN;
    CREATE TABLE tasks_new (
      id           INTEGER PRIMARY KEY,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      area_id      INTEGER REFERENCES areas(id) ON DELETE SET NULL,
      goal_id      INTEGER REFERENCES goals(id) ON DELETE SET NULL,
      series_id    TEXT,
      title        TEXT NOT NULL,
      notes        TEXT,
      due_date     TEXT,
      due_time     TEXT,
      effort       INTEGER NOT NULL DEFAULT 2,
      completed_at INTEGER,
      missed_at    INTEGER,
      xp_awarded   INTEGER NOT NULL DEFAULT 0,
      notified_at  INTEGER,
      created_at   INTEGER NOT NULL
    );
    INSERT INTO tasks_new SELECT id, user_id, area_id, goal_id, series_id, title, notes, due_date, due_time, effort,
      completed_at, missed_at, xp_awarded, notified_at, created_at FROM tasks;
    DROP TABLE tasks;
    ALTER TABLE tasks_new RENAME TO tasks;
    CREATE INDEX tasks_user_due ON tasks(user_id, due_date);
    CREATE INDEX tasks_pending_due ON tasks(due_date) WHERE completed_at IS NULL;
    COMMIT;
  `);
}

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
