import { chmodSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export const CATEGORIES = ['decantes', 'dupes', 'nichos'];
export const GROUPS = ['Designer', 'Nicho', 'Yusuf Bhai', 'Árabes', 'Importados', 'Brasil'];
export const FAMILY_TERMS = [
  'Almiscarado', 'Amadeirado', 'Ambarado', 'Aquático', 'Aromático', 'Atalcado', 'Aveludado',
  'Cítrico', 'Couro', 'Doce', 'Especiado', 'Floral', 'Frutado',
];
export const AXES = [
  ['woody', 'Amadeirado'], ['amber', 'Ambarado'], ['floral', 'Floral'], ['spice', 'Especiado'],
  ['fruit', 'Frutado'], ['velvet', 'Aveludado'], ['citrus', 'Cítrico'], ['sweet', 'Doce'],
];
export const DEFAULT_VARIANTS = {
  decantes: [
    { id: '1', label: '1 ml' }, { id: '2', label: '2 ml' }, { id: '5', label: '5 ml' },
    { id: '10', label: '10 ml' }, { id: 'travel', label: 'Travel size' },
  ],
  dupes: [{ id: 'bottle', label: 'Frasco' }],
  nichos: [{ id: 'bottle', label: 'Frasco' }],
};

export class ValidationError extends Error {
  constructor(field, message = 'Valor inválido.') {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export class ConflictError extends Error {
  constructor(message = 'Outra pessoa alterou este produto. Recarregue para ver a versão atual.') {
    super(message);
    this.name = 'ConflictError';
  }
}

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

const productIdPattern = /^[a-z0-9-]{2,80}$/;
const variantIdPattern = /^[a-z0-9]{1,12}$/;
const imagePattern = /^\/(assets\/[a-z0-9-]+\.(webp|png)|uploads\/[a-f0-9]{16}\.(webp|png|jpg))$/;
const variantRanges = { priceCents: [0, 10_000_000], stock: [0, 100_000], weightG: [1, 30_000] };

function object(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new ValidationError(field);
}

function matches(value, pattern, field) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new ValidationError(field);
}

function text(value, max, field, { optional = false } = {}) {
  if (optional && value == null) return null;
  if (typeof value !== 'string') throw new ValidationError(field);
  const trimmed = value.trim();
  if (trimmed.length > max || (!optional && !trimmed)) throw new ValidationError(field);
  return trimmed;
}

function httpsUrl(value, field) {
  const url = typeof value === 'string' && URL.parse(value);
  if (url?.protocol !== 'https:') throw new ValidationError(field);
  return value.trim();
}

function boolean(value, field) {
  if (typeof value !== 'boolean') throw new ValidationError(field);
}

function familyName(value) {
  if (typeof value !== 'string') throw new ValidationError('family');
  const terms = value.split('·');
  if (terms.length > 3) throw new ValidationError('family');
  return terms.map((term, index) => {
    const lower = term.trim().toLowerCase();
    const label = FAMILY_TERMS.find(candidate => candidate.toLowerCase() === lower);
    if (!label) throw new ValidationError('family');
    return index === 0 ? label : lower;
  }).join(' · ');
}

function validateProfile(input, previous, updating) {
  object(input, 'profile');
  const { top, heart, base, strengths } = { ...previous, ...input };
  const profile = { ...previous };
  for (const [layer, notes] of Object.entries({ top, heart, base })) {
    const field = `profile.${layer}`;
    if (!Array.isArray(notes) || notes.length < 1 || notes.length > 12) throw new ValidationError(field);
    profile[layer] = Array.from(notes, note => text(note, 60, field));
  }
  object(strengths, 'profile.strengths');
  profile.strengths = Object.fromEntries(AXES.map(([key]) => {
    const value = strengths[key];
    if (!Number.isInteger(value) || value < 0 || value > 100) throw new ValidationError(`profile.strengths.${key}`);
    return [key, value];
  }));
  if (updating && input.url === null) delete profile.url;
  else if (input.url !== undefined) {
    profile.url = input.url === null || input.url === '' ? null : httpsUrl(input.url, 'profile.url');
  }
  if (updating && input.label === null) delete profile.label;
  else if (input.label !== undefined) profile.label = text(input.label, 160, 'profile.label', { optional: true });
  return profile;
}

function variantFields(input, prefix = '') {
  const fields = {};
  for (const [key, [min, max]] of Object.entries(variantRanges)) {
    if (!Object.hasOwn(input, key)) continue;
    const value = input[key];
    if (value !== null && (!Number.isInteger(value) || value < min || value > max)) {
      throw new ValidationError(prefix + key);
    }
    fields[key] = value;
  }
  if (Object.hasOwn(input, 'active')) {
    boolean(input.active, prefix + 'active');
    fields.active = input.active;
  }
  return fields;
}

function validateVariants(variants) {
  if (!Array.isArray(variants) || variants.length < 1 || variants.length > 8) throw new ValidationError('variants');
  const ids = new Set();
  return Array.from(variants, (variant, index) => {
    const field = `variants.${index}`;
    object(variant, field);
    const { id, label } = variant;
    matches(id, variantIdPattern, `${field}.id`);
    if (ids.has(id)) throw new ValidationError(`${field}.id`, 'Identificador de formato repetido.');
    ids.add(id);
    return {
      id,
      label: text(label, 30, `${field}.label`),
      priceCents: null,
      stock: null,
      active: true,
      weightG: null,
      ...variantFields(variant, `${field}.`),
    };
  });
}

const optionalProductFields = {
  image(value) {
    matches(value, imagePattern, 'image');
    return value;
  },
  reference: value => text(value, 160, 'reference', { optional: true }),
  concentration: value => text(value, 60, 'concentration', { optional: true }),
  source(value) {
    object(value, 'source');
    return { name: text(value.name, 120, 'source.name'), url: httpsUrl(value.url, 'source.url') };
  },
  counterpartId(value) {
    if (value === '') return null;
    matches(value, productIdPattern, 'counterpartId');
    return value;
  },
};

function validateProduct(input, { summary, data: previousData = {} } = {}) {
  const {
    id = summary?.id, category = summary?.category, published = summary?.published ?? true,
    variants = summary?.variants, name, brand, group, family: familyInput,
  } = { ...previousData, ...input };

  matches(id, productIdPattern, 'id');
  if (!CATEGORIES.includes(category)) throw new ValidationError('category');
  if (!GROUPS.includes(group)) throw new ValidationError('group');
  boolean(published, 'published');

  // The seed includes products that have yet to be assigned a family.
  const updating = summary !== undefined;
  const family = typeof familyInput === 'string' && !familyInput.trim() ? null : familyInput;
  const hasUnassignedFamily = updating && previousData.family == null && family == null;
  const data = {
    ...previousData,
    name: text(name, 120, 'name'),
    brand: text(brand, 80, 'brand'),
    group,
  };
  if (hasUnassignedFamily) delete data.family;
  else data.family = familyName(family);
  if (!updating || Object.hasOwn(input, 'profile')) {
    data.profile = validateProfile(input.profile, previousData.profile, updating);
  }
  if (input.imageContain !== undefined) {
    boolean(input.imageContain, 'imageContain');
    data.imageContain = input.imageContain;
  }
  for (const [field, validate] of Object.entries(optionalProductFields)) {
    const value = input[field];
    if (value === undefined) continue;
    if (updating && value === null) delete data[field];
    else data[field] = value === null ? null : validate(value);
  }
  return { id, category, published, data, variants: validateVariants(variants) };
}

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

const adminSelect = `
  SELECT p.id, p.category, p.published, p.updated_at, p.data,
         v.id AS variant_id, v.label, v.price_cents, v.stock, v.active, v.weight_g
  FROM products AS p
  LEFT JOIN variants AS v ON v.product_id = p.id
`;

function adminVariant(row) {
  return {
    id: row.variant_id,
    label: row.label,
    priceCents: row.price_cents,
    stock: row.stock,
    active: row.active === 1,
    weightG: row.weight_g,
  };
}

function adminProducts(rows) {
  const products = new Map();
  for (const row of rows) {
    if (!products.has(row.id)) {
      const data = JSON.parse(row.data);
      products.set(row.id, {
        data,
        summary: {
          id: row.id,
          category: row.category,
          name: data.name,
          brand: data.brand,
          image: data.image ?? null,
          published: row.published === 1,
          updatedAt: row.updated_at,
          variants: [],
        },
      });
    }
    if (row.variant_id !== null) products.get(row.id).summary.variants.push(adminVariant(row));
  }
  return products;
}

function nextUpdatedAt(previous) {
  // Ensure separate writes get different revision tokens even in the same millisecond.
  return new Date(Math.max(Date.now(), Date.parse(previous) + 1)).toISOString();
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
  const productById = db.prepare(`${adminSelect} WHERE p.id = ? ORDER BY v.position`);
  const productExists = db.prepare('SELECT 1 FROM products WHERE id = ?');
  const audit = db.prepare('INSERT INTO audit (at, user_email, action, product_id, detail) VALUES (?, ?, ?, ?, ?)');

  function readProduct(id) {
    return adminProducts(productById.all(id)).get(id);
  }

  function checkCounterpart(id) {
    if (id && !productExists.get(id)) throw new ValidationError('counterpartId', 'Produto relacionado não encontrado.');
  }

  function write(change) {
    const result = transaction(db, change);
    version += 1;
    return result;
  }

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
    list() {
      const rows = db.prepare(`${adminSelect} ORDER BY p.position, v.position`).all();
      return Array.from(adminProducts(rows).values(), ({ summary }) => summary);
    },
    get(id) {
      if (typeof id !== 'string') return undefined;
      const product = readProduct(id);
      if (product) return { ...product.data, ...product.summary };
    },
    create(input, userEmail) {
      object(input, 'product');
      const { id, category, published, data, variants } = validateProduct(input);
      return write(() => {
        if (productExists.get(id)) throw new ConflictError('Já existe um produto com este identificador.');
        checkCounterpart(data.counterpartId);
        const updatedAt = new Date().toISOString();
        db.prepare(`
          INSERT INTO products (id, category, published, data, updated_at, position)
          VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), -10) + 10 FROM products))
        `).run(id, category, Number(published), JSON.stringify(data), updatedAt);
        insertVariants(db, id, variants);
        audit.run(updatedAt, userEmail, 'create', id, null);
        return readProduct(id).summary;
      });
    },
    update(id, input, userEmail) {
      object(input, 'product');
      matches(id, productIdPattern, 'id');
      return write(() => {
        const current = readProduct(id);
        if (!current) throw new ValidationError('id', 'Produto não encontrado.');
        if (input.updatedAt !== current.summary.updatedAt) throw new ConflictError();
        if (Object.hasOwn(input, 'id') && input.id !== id) throw new ValidationError('id');

        const { category, published, data, variants } = validateProduct(input, current);
        checkCounterpart(data.counterpartId);
        const updatedAt = nextUpdatedAt(current.summary.updatedAt);
        db.prepare('UPDATE products SET category = ?, published = ?, data = ?, updated_at = ? WHERE id = ?')
          .run(category, Number(published), JSON.stringify(data), updatedAt, id);
        db.prepare('DELETE FROM variants WHERE product_id = ?').run(id);
        insertVariants(db, id, variants);
        audit.run(updatedAt, userEmail, 'update', id, null);
        return readProduct(id).summary;
      });
    },
    setVariant(productId, variantId, patch, userEmail) {
      object(patch, 'variant');
      matches(productId, productIdPattern, 'productId');
      matches(variantId, variantIdPattern, 'variantId');
      const fields = variantFields(patch);
      return write(() => {
        const row = db.prepare(`
          SELECT p.updated_at, v.id AS variant_id, v.label, v.price_cents, v.stock, v.active, v.weight_g
          FROM variants AS v
          JOIN products AS p ON p.id = v.product_id
          WHERE v.product_id = ? AND v.id = ?
        `).get(productId, variantId);
        if (!row) throw new ValidationError('variantId', 'Formato não encontrado.');

        const previous = adminVariant(row);
        const variant = { ...previous, ...fields };
        const detail = { variant: variantId };
        for (const [key, value] of Object.entries(fields)) {
          if (value !== previous[key]) detail[key] = [previous[key], value];
        }
        db.prepare(`
          UPDATE variants SET price_cents = ?, stock = ?, active = ?, weight_g = ?
          WHERE product_id = ? AND id = ?
        `).run(variant.priceCents, variant.stock, Number(variant.active), variant.weightG, productId, variantId);
        const updatedAt = nextUpdatedAt(row.updated_at);
        db.prepare('UPDATE products SET updated_at = ? WHERE id = ?').run(updatedAt, productId);
        audit.run(updatedAt, userEmail, 'variant', productId, JSON.stringify(detail));
        return variant;
      });
    },
    close() {
      db.close();
    },
  };
}
