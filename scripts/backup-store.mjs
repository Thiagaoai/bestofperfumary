import { chmodSync, linkSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

function main() {
  const output = process.argv[2];
  if (!output || process.argv.length !== 3) throw new RangeError('Informe o caminho do arquivo de backup.');

  const source = process.env.BOP_STORE_DB_FILE ?? fileURLToPath(new URL('../data/store.sqlite', import.meta.url));
  const destination = resolve(output);
  const directory = mkdtempSync(join(dirname(destination), '.backup-store-'));
  try {
    const copy = join(directory, 'store.sqlite');
    const db = new DatabaseSync(source, { readOnly: true });
    try {
      db.exec('PRAGMA busy_timeout = 3000');
      db.prepare('VACUUM INTO ?').run(copy);
    } finally {
      db.close();
    }
    chmodSync(copy, 0o600);
    // Publica a cópia pronta sem sobrescrever um destino criado em paralelo.
    linkSync(copy, destination);
    console.log(`Backup criado em ${destination}.`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'O destino já existe.' : error.message);
  process.exitCode = 1;
}
