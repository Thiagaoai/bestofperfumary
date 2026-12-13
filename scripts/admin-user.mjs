import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hashPassword, normalizeAdminEmail } from '../admin.mjs';
import { openStore } from '../data/store-db.mjs';

async function main() {
  const email = normalizeAdminEmail(process.argv[2]);
  if (!email || process.argv.length !== 3) throw new RangeError('Informe um e-mail válido para o usuário.');
  const password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
  const passwordHash = await hashPassword(password);
  const file = process.env.BOP_STORE_DB_FILE ?? fileURLToPath(new URL('../data/store.sqlite', import.meta.url));
  const store = openStore(file, {});
  const { db } = store;
  try {
    db.exec('BEGIN IMMEDIATE');
    try {
      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      const now = new Date().toISOString();
      if (user) {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, user.id);
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
      } else {
        db.prepare('INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)').run(email, passwordHash, now);
      }
      db.prepare('INSERT INTO audit (at, user_email, action) VALUES (?, ?, ?)')
        .run(now, email, user ? 'user_reset_password' : 'user_create');
      db.exec('COMMIT');
      console.log(user ? 'Senha atualizada.' : 'Usuário criado.');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } finally {
    store.close();
  }
}

process.umask(0o077);
try {
  await main();
} catch (error) {
  console.error(error instanceof RangeError ? error.message : 'Não foi possível salvar o usuário.');
  process.exitCode = 1;
}
