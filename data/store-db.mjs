import { chmodSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const schema = `
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL CHECK (category IN ('decantes', 'dupes', 'nichos')),
    position INTEGER NOT NULL,
    published INTEGER NOT NULL DEFAULT 1,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS variants (
    product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
    id TEXT,
    label TEXT NOT NULL,
    position INTEGER NOT NULL,
    price_cents INTEGER,
    stock INTEGER,
    active INTEGER NOT NULL DEFAULT 1,
    weight_g INTEGER,
    PRIMARY KEY (product_id, id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    user_email TEXT NOT NULL,
    action TEXT NOT NULL,
    product_id TEXT,
    detail TEXT
  ) STRICT;
`;

function transaction(db, write) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function insertVariants(db, productId, variants) {
  const insert = db.prepare(`
    INSERT INTO variants (product_id, id, label, position, price_cents, stock, active, weight_g)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  variants.forEach(({ id, label, priceCents = null, stock = null, active = true, weightG = null }, index) => {
    insert.run(productId, id, label, index * 10, priceCents, stock, Number(active), weightG);
  });
}

function seedCatalog(db, seed) {
  transaction(db, () => {
    if (db.prepare('SELECT count(*) AS count FROM products').get().count !== 0) return;

    const insert = db.prepare(`
      INSERT INTO products (id, category, position, data, updated_at) VALUES (?, ?, ?, ?, ?)
    `);
    const updatedAt = new Date().toISOString();
    seed.forEach(({ id, category, variants, orderOnly, ...data }, index) => {
      insert.run(id, category, index * 10, JSON.stringify(data), updatedAt);
      insertVariants(db, id, variants.map(({ id, label, priceCents, soldOut }) => ({
        id, label, priceCents, stock: soldOut ? 0 : null,
      })));
    });
  });
}

export function openStore(path, { seed } = {}) {
  const db = new DatabaseSync(path);
  try {
    if (path !== ':memory:') chmodSync(path, 0o600);
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 3000;
      PRAGMA journal_mode = WAL;
      ${schema}
    `);
    if (path !== ':memory:') {
      for (const suffix of ['-wal', '-shm']) {
        try {
          chmodSync(path + suffix, 0o600);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    }
    if (seed?.length) seedCatalog(db, seed);
  } catch (error) {
    db.close();
    throw error;
  }

  let version = 1;
  const dataVersion = db.prepare('PRAGMA data_version');

  return {
    db,
    get version() {
      return version;
    },
    get changeMark() {
      return `${version}:${dataVersion.get().data_version}`;
    },
    catalog() {
      const rows = db.prepare(`
        SELECT p.id, p.category, p.data, v.id AS variant_id, v.label, v.price_cents, v.stock
        FROM products AS p
        JOIN variants AS v ON v.product_id = p.id
        WHERE p.published = 1 AND v.active = 1
        ORDER BY p.position, v.position
      `).all();

      const catalog = new Map();
      for (const row of rows) {
        if (!catalog.has(row.id)) {
          catalog.set(row.id, {
            id: row.id,
            category: row.category,
            ...(row.category === 'nichos' && { orderOnly: true }),
            ...JSON.parse(row.data),
            variants: [],
          });
        }
        catalog.get(row.id).variants.push({
          id: row.variant_id,
          label: row.label,
          priceCents: row.price_cents,
          ...(row.stock === 0 && { soldOut: true }),
        });
      }

      for (const product of catalog.values()) {
        if (!catalog.has(product.counterpartId)) delete product.counterpartId;
      }
      return [...catalog.values()];
    },
    close() {
      db.close();
    },
  };
}
