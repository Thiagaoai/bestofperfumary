import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { products } from '../data/catalog.mjs';
import { openStore, DEFAULT_VARIANTS, FAMILY_TERMS, ValidationError, ConflictError } from '../data/store-db.mjs';
import { translate } from '../public/i18n.js';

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

function seeded(t, file = tempFile(t)) {
  const store = openStore(file, { seed: products });
  t.after(() => store.close());
  return store;
}

const valid = {
  id: 'teste-novo',
  category: 'dupes',
  name: 'Perfume de teste',
  brand: 'Marca de teste',
  group: 'Árabes',
  family: 'Doce · amadeirado',
  image: null,
  imageContain: false,
  profile: {
    top: ['Bergamota'],
    heart: ['Rosa'],
    base: ['Cedro'],
    strengths: { woody: 70, amber: 50, floral: 45, spice: 0, fruit: 0, velvet: 0, citrus: 65, sweet: 80 },
  },
  variants: DEFAULT_VARIANTS.dupes,
};

test('create validates and publishes a new product', t => {
  const store = seeded(t);
  assert.throws(() => store.create({ ...valid, id: 'Bad Id' }, 'a@b.co'),
    error => error instanceof ValidationError && error.field === 'id');
  assert.throws(() => store.create({ ...valid, family: 'Gostoso' }, 'a@b.co'), { field: 'family' });
  const profile = { ...valid.profile, strengths: { ...valid.profile.strengths, woody: 101 } };
  assert.throws(() => store.create({ ...valid, profile }, 'a@b.co'), { field: 'profile.strengths.woody' });
  assert.throws(() => store.create({ ...valid, id: 'aventus' }, 'a@b.co'), ConflictError);
  assert.throws(() => store.create({ ...valid, counterpartId: 'sem-par' }, 'a@b.co'), { field: 'counterpartId' });
  const duplicateVariant = [...valid.variants, ...valid.variants];
  assert.throws(() => store.create({ ...valid, variants: duplicateVariant }, 'a@b.co'), { field: 'variants.1.id' });

  const version = store.version;
  const created = store.create({ ...valid, family: ' doce · AMADEIRADO ' }, 'a@b.co');
  assert.equal(store.version, version + 1);
  assert.equal(store.catalog().at(-1).id, valid.id);
  assert.equal(store.catalog().at(-1).family, valid.family);
  assert.deepEqual(store.list().at(-1), created);
  assert.deepEqual(created.variants, [
    { id: 'bottle', label: 'Frasco', priceCents: null, stock: null, active: true, weightG: null },
  ]);
  assert.equal(store.get('sem-produto'), undefined);
});

test('update rejects a stale updatedAt, even within the same millisecond', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 13) });
  const file = tempFile(t);
  const store = seeded(t, file);
  const otherStore = seeded(t, file);
  const p = store.get('aventus');
  const oldLocalMark = store.changeMark;
  const oldRemoteMark = otherStore.changeMark;

  assert.throws(() => store.update('aventus', { ...p, id: 'aventus-novo' }, 'a@b.co'), { field: 'id' });
  store.update('aventus', { ...p, name: 'Aventus A' }, 'a@b.co');
  assert.notEqual(store.changeMark, oldLocalMark);
  assert.notEqual(otherStore.changeMark, oldRemoteMark);
  assert.equal(otherStore.version, 1);
  assert.throws(() => otherStore.update('aventus', { ...p, name: 'Aventus B' }, 'b@b.co'), ConflictError);
  assert.equal(otherStore.get('aventus').name, 'Aventus A');
});

test('update keeps fields the form does not send', t => {
  const store = seeded(t);
  const p = store.get('yb-promise');
  assert.ok(p.video);
  store.update(p.id, { updatedAt: p.updatedAt, name: 'Promise' }, 'a@b.co');
  const updated = store.catalog().find(x => x.id === p.id);
  assert.equal(updated.name, 'Promise');
  assert.deepEqual(updated.video, p.video);
  assert.equal(updated.imageSource, p.imageSource);
});

test('update keeps an unassigned family from the seed', t => {
  const store = seeded(t);
  const p = store.get('thera-1');
  assert.equal(p.family, undefined);
  const updated = store.update(p.id, { updatedAt: p.updatedAt, name: 'Thera', family: null }, 'a@b.co');
  store.update(p.id, { updatedAt: updated.updatedAt, family: '' }, 'a@b.co');
  assert.equal(store.get(p.id).family, undefined);
  const aventus = store.get('aventus');
  for (const family of [null, '']) {
    assert.throws(() => store.update(aventus.id, { updatedAt: aventus.updatedAt, family }, 'a@b.co'), { field: 'family' });
  }
  assert.throws(() => store.create({ ...valid, family: null }, 'a@b.co'), { field: 'family' });
});

test('update removes optional fields set to null', t => {
  const store = seeded(t);
  const p = store.get('yb-sauvage');
  assert.ok(p.reference);
  const filled = store.update(p.id, {
    updatedAt: p.updatedAt, concentration: 'Parfum', counterpartId: 'aventus',
  }, 'a@b.co');
  store.update(p.id, {
    updatedAt: filled.updatedAt,
    reference: null, concentration: null, source: null, counterpartId: null, image: null,
    profile: { url: null, label: null },
  }, 'a@b.co');
  const saved = store.catalog().find(product => product.id === p.id);
  for (const key of ['reference', 'concentration', 'source', 'counterpartId', 'image']) {
    assert.equal(Object.hasOwn(saved, key), false, key);
  }
  assert.equal(Object.hasOwn(saved.profile, 'url'), false);
  assert.equal(Object.hasOwn(saved.profile, 'label'), false);
});

test('update preserves profile fields omitted from the form', t => {
  const store = seeded(t);
  const p = store.get('yb-sauvage');
  const { referenceName, ...profile } = p.profile;
  assert.ok(referenceName);
  store.update(p.id, { updatedAt: p.updatedAt, profile: { ...profile, top: ['Bergamota'] } }, 'a@b.co');
  const saved = store.catalog().find(product => product.id === p.id);
  assert.equal(saved.profile.referenceName, referenceName);
  assert.deepEqual(saved.profile.top, ['Bergamota']);
  assert.equal(saved.reference, p.reference);
});

test('setVariant changes price, stock and active, and writes audit', t => {
  const store = seeded(t);
  const p = store.get('aventus');
  const variant = () => store.catalog().find(item => item.id === p.id).variants.find(v => v.id === '5');
  const originalVersion = store.version;
  const saved = store.setVariant(p.id, '5', { priceCents: 8900, stock: null }, 'a@b.co');
  assert.equal(saved.priceCents, 8900);
  const row = store.db.prepare("SELECT detail FROM audit WHERE action = 'variant'").get();
  assert.deepEqual(JSON.parse(row.detail), { variant: '5', priceCents: [null, 8900] });
  assert.throws(() => store.update(p.id, { ...p, name: 'Aventus antigo' }, 'b@b.co'), ConflictError);
  store.setVariant(p.id, '5', { stock: 0, weightG: 40 }, 'a@b.co');
  assert.equal(variant().soldOut, true);
  store.setVariant(p.id, '5', { active: false }, 'a@b.co');
  assert.equal(variant(), undefined);
  assert.throws(() => store.setVariant(p.id, '5', { priceCents: 1.5 }, 'a@b.co'), { field: 'priceCents' });
  assert.throws(() => store.setVariant(p.id, '5', { priceCents: -1 }, 'a@b.co'), ValidationError);
  assert.equal(store.version, originalVersion + 3);
});

test('unpublishing one side of a pair drops the link on the other', t => {
  const store = seeded(t);
  const pair = store.catalog().find(p => p.counterpartId);
  const other = store.get(pair.counterpartId);
  store.update(other.id, { ...other, published: false }, 'a@b.co');
  assert.equal(store.catalog().find(p => p.id === pair.id).counterpartId, undefined);
  assert.equal(store.list().find(p => p.id === other.id).published, false);
});

test('a product without active variants is absent from the catalog', t => {
  const store = seeded(t);
  store.setVariant('yb-promise', 'bottle', { active: false }, 'a@b.co');
  assert.equal(store.catalog().some(p => p.id === 'yb-promise'), false);
  assert.equal(store.get('yb-promise').variants[0].active, false);
});

test('a failed audit rolls back the product and variant changes', t => {
  const store = seeded(t);
  const p = store.get('aventus');
  const version = store.version;
  assert.throws(() => store.update(p.id, {
    ...p, name: 'Aventus A', variants: [{ ...p.variants[0], stock: 30 }],
  }, null), /NOT NULL constraint failed: audit.user_email/);
  assert.deepEqual(store.get(p.id), p);
  assert.equal(store.version, version);
});

test('every family term translates to English', () => {
  assert.deepEqual(FAMILY_TERMS.map(term => translate('en', term)), [
    'Musky', 'Woody', 'Amber', 'Aquatic', 'Aromatic', 'Powdery', 'Velvety',
    'Citrus', 'Leather', 'Sweet', 'Spicy', 'Floral', 'Fruity',
  ]);
});
