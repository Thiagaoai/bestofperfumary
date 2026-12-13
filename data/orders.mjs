import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { chmodSync } from 'node:fs';

const databasePath = process.env.BOP_DB_FILE ?? fileURLToPath(new URL('./orders.sqlite', import.meta.url));
process.umask(0o077);
export const db = new DatabaseSync(databasePath);
chmodSync(databasePath,0o600);
db.exec(`
  PRAGMA busy_timeout = 3000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    request_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    payload TEXT NOT NULL
  );
`);
for (const suffix of ['-wal', '-shm']) {
  try {
    chmodSync(databasePath + suffix, 0o600);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = db.prepare('SELECT id, created_at, payload FROM requests ORDER BY created_at DESC').all();
  console.log(JSON.stringify(rows.map(({ payload, ...row }) => ({ ...row, ...JSON.parse(payload) })), null, 2));
}
