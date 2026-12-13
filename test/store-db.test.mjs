import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { products } from '../data/catalog.mjs';
import { openStore } from '../data/store-db.mjs';

function tempFile(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bop-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'store.sqlite');
}

test('seed is lossless', t => {
  const store = openStore(tempFile(t), { seed: products });
  try {
    assert.deepEqual(JSON.parse(JSON.stringify(store.catalog())), JSON.parse(JSON.stringify(products)));
  } finally {
    store.close();
  }
});

test('seed runs only on an empty database', t => {
  const file = tempFile(t);
  let store = openStore(file, { seed: products });
  try {
    store.db.prepare("UPDATE variants SET price_cents = 4900 WHERE product_id = 'aventus' AND id = '5'").run();
  } finally {
    store.close();
  }

  store = openStore(file, { seed: products });
  try {
    const catalog = store.catalog();
    assert.equal(catalog.find(p => p.id === 'aventus').variants.find(v => v.id === '5').priceCents, 4900);
    assert.equal(catalog.length, 162);
  } finally {
    store.close();
  }
});

test('opening without seed creates the schema and an empty catalog', t => {
  const store = openStore(tempFile(t), {});
  try {
    assert.deepEqual(store.catalog(), []);
  } finally {
    store.close();
  }
});
