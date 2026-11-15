// Writes a consistent copy of the database into one file. Safe to run while the server is up.
// usage: npm run backup [-- <target.db>]
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const source = resolve(process.env.DB_FILE || 'data/vt-task.db');
if (!existsSync(source)) {
  console.error(`Banco não encontrado: ${source}`);
  process.exit(1);
}

// sv-SE prints local time as "2026-10-19 11:46:00", which sorts and reads well once digits only.
const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(/\D/g, '');
const target = resolve(process.argv[2] || `data/backups/vt-task-${stamp}.db`);
if (existsSync(target)) {
  console.error(`Já existe: ${target}`);
  process.exit(1);
}
mkdirSync(dirname(target), { recursive: true });

// VACUUM INTO reads one snapshot, so pending WAL pages are included and nothing is half-written.
new DatabaseSync(source, { readOnly: true }).prepare('VACUUM INTO ?').run(target);
console.log(`Backup salvo em ${target}`);
