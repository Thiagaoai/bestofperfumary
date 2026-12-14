import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { AXES, DEFAULT_VARIANTS, FAMILY_TERMS, GROUPS, openStore } from '../data/store-db.mjs';
import { createAdminUser, loginAsAdmin, start } from './helpers.mjs';

const email = 'dono@example.com';
const password = 'uma senha longa o bastante';
const invalidPassword = 'errada errada errada';

function post(get, origin, path, body, headers) {
  return get(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
    body: JSON.stringify(body),
  });
}

test('admin login, session and logout', async t => {
  const { get, origin, storeFile } = await start(t, false);
  const login = (address, pass, headers) =>
    post(get, origin, '/admin/api/login', { email: address, password: pass }, headers);
  assert.equal((await login(email, password, { 'Sec-Fetch-Site': 'same-site' })).status, 403);
  assert.equal((await login(email, password, { Origin: 'http://example.org' })).status, 403);
  const unknown = await login('outro@example.com', password);
  assert.equal(unknown.status, 401);
  const denied = await unknown.json();
  assert.deepEqual(denied, { error: 'E-mail ou senha incorretos.' });

  assert.equal(await createAdminUser(storeFile, email, 'curta'), 1);
  assert.equal(await createAdminUser(storeFile, email, password), 0);
  const wrong = await login(email, invalidPassword);
  assert.equal(wrong.status, 401);
  assert.deepEqual(await wrong.json(), denied);

  const store = openStore(storeFile);
  t.after(() => store.close());
  const account = store.db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);
  assert.match(account.password_hash, /^scrypt\$131072\$8\$1\$[a-zA-Z0-9+/]+=*\$[a-zA-Z0-9+/]+=*$/);
  store.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run('expired', account.id, 0);

  const ok = await login('Dono@Example.com', password);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { id: account.id, email });
  const setCookie = ok.headers.get('set-cookie');
  assert.match(setCookie, /^bop_admin=[A-Za-z0-9_-]{43}; Path=\/admin; HttpOnly; SameSite=Strict; Max-Age=43200$/);
  const [cookie] = setCookie.split(';');
  const tokenHash = createHash('sha256').update(cookie.slice('bop_admin='.length)).digest('hex');
  const sessions = store.db.prepare('SELECT token_hash FROM sessions').all();
  assert.deepEqual(sessions.map(row => row.token_hash), [tokenHash]);

  const headers = { Cookie: cookie };
  assert.equal((await get('/admin/api/me')).status, 401);
  const me = await get('/admin/api/me', { headers });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { id: account.id, email });
  assert.equal((await get('/admin/api/logout', { method: 'POST', headers })).status, 403);
  const logout = await post(get, origin, '/admin/api/logout', {}, headers);
  assert.equal(logout.status, 200);
  assert.equal(logout.headers.get('set-cookie'), 'bop_admin=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0');
  assert.equal((await get('/admin/api/me', { headers })).status, 401);
  assert.equal(store.db.prepare('SELECT count(*) AS total FROM sessions').get().total, 0);

  const html = await readFile('public/admin/index.html', 'utf8');
  for (const path of ['/admin', '/admin/produtos/novo', '/admin/produtos/aventus']) {
    const page = await get(path);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(await page.text(), html);
  }
  for (const asset of ['admin.js', 'admin.css', 'money.js']) {
    assert.equal((await get('/admin/' + asset)).status, 200);
  }
});

test('resetting an admin password invalidates its sessions and writes audit', async t => {
  const { get, origin, storeFile } = await start(t, true);
  assert.equal(await createAdminUser(storeFile, email, password), 0);
  const login = pass => post(get, origin, '/admin/api/login', { email, password: pass });
  const original = await login(password);
  assert.equal(original.status, 200);
  const user = await original.json();
  const [Cookie] = original.headers.get('set-cookie').split(';');
  const newPassword = '  outra senha longa o bastante  ';
  assert.equal(await createAdminUser(storeFile, email.toUpperCase(), newPassword), 0);
  assert.equal((await get('/admin/api/me', { headers: { Cookie } })).status, 401);
  assert.equal((await login(password)).status, 401);
  const next = await login(newPassword);
  assert.equal(next.status, 200);
  assert.deepEqual(await next.json(), user);
  const store = openStore(storeFile);
  t.after(() => store.close());
  const audit = store.db.prepare('SELECT user_email FROM audit ORDER BY id').all();
  assert.deepEqual(audit.map(row => row.user_email), [email, email]);
});

test('login locks after five failures, including different emails at the same IP', async t => {
  const { get, origin, storeFile } = await start(t, false);
  assert.equal(await createAdminUser(storeFile, email, password), 0);
  const login = (address, pass) => post(get, origin, '/admin/api/login', { email: address, password: pass });
  for (let index = 0; index < 5; index++) {
    assert.equal((await login(email, invalidPassword)).status, 401);
  }
  for (const address of [email.toUpperCase(), 'outro@example.com']) {
    const limited = await login(address, password);
    assert.equal(limited.status, 429);
    assert.match(limited.headers.get('retry-after'), /^\d+$/);
    assert.ok(Number(limited.headers.get('retry-after')) > 0);
  }
});

test('admin edits reach the store', async t => {
  const { get, origin, storeFile } = await start(t, false);
  const Cookie = await loginAsAdmin(get, origin, storeFile);
  const authed = path => get(path, { headers: { Cookie } });
  const send = (method, path, body) => get(path, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: origin, Cookie },
    body: JSON.stringify(body),
  });
  const productsPath = '/admin/api/products';
  const aventusPath = productsPath + '/aventus';
  const variantPath = aventusPath + '/variants/5';

  assert.equal((await get(productsPath)).status, 401);
  const list = await authed(productsPath);
  assert.equal(list.status, 200);
  assert.equal((await list.json()).length, 162);
  assert.equal((await authed(productsPath + '/nao-existe')).status, 404);
  assert.equal((await get('/admin/api/meta')).status, 401);
  const meta = await authed('/admin/api/meta');
  assert.equal(meta.status, 200);
  assert.deepEqual(await meta.json(), {
    categories: ['decantes', 'dupes', 'nichos'], groups: GROUPS,
    familyTerms: FAMILY_TERMS, axes: AXES, defaultVariants: DEFAULT_VARIANTS,
  });

  const patched = await send('PATCH', variantPath, { priceCents: 8900 });
  assert.equal(patched.status, 200);
  assert.deepEqual(await patched.json(), {
    id: '5', label: '5 ml', priceCents: 8900, stock: null, active: true, weightG: null,
  });
  const { products } = await (await get('/api/catalog')).json();
  assert.equal(products.find(p => p.id === 'aventus').variants.find(v => v.id === '5').priceCents, 8900);
  const bad = await send('PATCH', variantPath, { priceCents: 1.5 });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).field, 'priceCents');

  const original = await (await authed(aventusPath)).json();
  const draft = { ...original, id: 'perfume-novo', name: 'Perfume novo' };
  const created = await send('POST', productsPath, draft);
  assert.equal(created.status, 201);
  const complete = await created.json();
  assert.ok(complete.updatedAt);
  assert.deepEqual(complete.profile, draft.profile);
  assert.deepEqual(complete, await (await authed(productsPath + '/' + draft.id)).json());

  const saved = await send('PUT', aventusPath, { ...original, published: false });
  assert.equal(saved.status, 200);
  const edited = await saved.json();
  assert.notEqual(edited.updatedAt, original.updatedAt);
  assert.equal(edited.published, false);
  assert.deepEqual(edited, await (await authed(aventusPath)).json());
  assert.equal((await get('/perfume/aventus')).status, 404);
  const stale = await send('PUT', aventusPath, { ...original, name: 'Edição antiga' });
  assert.equal(stale.status, 409);
  assert.deepEqual(await stale.json(), { error: 'Outra pessoa alterou este produto. Recarregue para ver a versão atual.' });
  const duplicate = await send('POST', productsPath, { ...original, name: 'Cópia' });
  assert.equal(duplicate.status, 409);
  assert.deepEqual(await duplicate.json(), { error: 'Já existe um produto com este identificador.' });

  const store = openStore(storeFile);
  t.after(() => store.close());
  const audit = store.db.prepare('SELECT action, user_email FROM audit WHERE product_id IS NOT NULL ORDER BY id').all();
  assert.deepEqual(audit.map(row => [row.action, row.user_email]), [
    ['variant', email], ['create', email], ['update', email],
  ]);
});

test('uploads check image headers and size, then serve the original bytes', async t => {
  const { get, origin, storeFile } = await start(t, false);
  const Cookie = await loginAsAdmin(get, origin, storeFile);
  const path = '/admin/api/uploads';
  const upload = (type, body) => get(path, {
    method: 'POST',
    headers: { 'Content-Type': type, Origin: origin, Cookie },
    body,
  });
  const webp = Buffer.concat([Buffer.from('RIFF0000WEBPVP8 '), Buffer.alloc(20)]);
  assert.equal((await get(path, { method: 'POST', headers: { Origin: origin } })).status, 401);
  assert.equal((await upload('image/webp', '<svg></svg>')).status, 400);
  assert.equal((await upload('image/gif', webp)).status, 415);
  assert.equal((await upload('image/webp', Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);

  for (const [type, extension, image] of [
    ['image/webp', 'webp', webp],
    ['image/png', 'png', Buffer.from('89504e470d0a1a0a', 'hex')],
    ['image/jpeg', 'jpg', Buffer.from('ffd8ff', 'hex')],
  ]) {
    const result = await upload(type, image);
    assert.equal(result.status, 201);
    const { path: imagePath } = await result.json();
    assert.match(imagePath, /^\/uploads\/[a-f0-9]{16}\.(webp|png|jpg)$/);
    assert.ok(imagePath.endsWith('.' + extension));
    const served = await get(imagePath);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), type);
    assert.equal(served.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), image);
  }
});
