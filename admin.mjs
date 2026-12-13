import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { AXES, CATEGORIES, ConflictError, DEFAULT_VARIANTS, FAMILY_TERMS, GROUPS, ValidationError } from './data/store-db.mjs';

const deriveKey = promisify(scrypt);
const scryptOptions = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const hashPrefix = 'scrypt$131072$8$1';
const keyLength = 64;
const unknownPasswordHash = hashPrefix +
  '$ZRK0l0ADNis4q/eRzqK+zg==$dT8hDdCm2wvZ9ORoI+6Q6nW1TviNJbOqNNYIYtFOYhernQAKBclXu6Pu8HSJ36gyS8nuQYtEgGPctpQqvekHDQ==';
const sessionSeconds = 12 * 60 * 60;
const attemptWindow = 15 * 60 * 1000;
const maxFailures = 5;
const productsPath = '/admin/api/products';
const maxUploadBytes = 5 * 1024 * 1024;
const productMeta = {
  categories: CATEGORIES, groups: GROUPS, familyTerms: FAMILY_TERMS,
  axes: AXES, defaultVariants: DEFAULT_VARIANTS,
};
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const jpegSignature = Buffer.from('ffd8ff', 'hex');
const riff = Buffer.from('RIFF');
const webp = Buffer.from('WEBP');
const uploadTypes = new Map([
  ['image/webp', { ext: 'webp', valid: bytes => bytes.subarray(0, 4).equals(riff) && bytes.subarray(8, 12).equals(webp) }],
  ['image/png', { ext: 'png', valid: bytes => bytes.subarray(0, pngSignature.length).equals(pngSignature) }],
  ['image/jpeg', { ext: 'jpg', valid: bytes => bytes.subarray(0, jpegSignature.length).equals(jpegSignature) }],
]);

export function normalizeAdminEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function validPassword(password) {
  if (typeof password !== 'string' || password.length > 256) return false;
  const length = [...password].length;
  return length >= 15 && length <= 128;
}

export async function hashPassword(password) {
  if (!validPassword(password)) throw new RangeError('Use uma senha de 15 a 128 caracteres.');
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, keyLength, scryptOptions);
  return `${hashPrefix}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  if (!validPassword(password) || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts.slice(0, 4).join('$') !== hashPrefix) return false;
  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (salt.length !== 16 || expected.length !== keyLength) return false;
  const key = await deriveKey(password, salt, keyLength, scryptOptions);
  return timingSafeEqual(key, expected);
}

function digest(token) {
  return createHash('sha256').update(token).digest('hex');
}

function sessionHash(req) {
  const token = /(?:^|;\s*)bop_admin=([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
  return token ? digest(token) : null;
}

function sessionCookie(token, seconds, secure) {
  return `bop_admin=${token}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure ? '; Secure' : ''}`;
}

export function createAdmin({ store, secure, json, readJsonBody, readBody, uploadDir }) {
  const findAccount = store.db.prepare('SELECT id, password_hash FROM users WHERE email = ?');
  const findSession = store.db.prepare(`
    SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE token_hash = ? AND expires_at > ?
  `);
  const addSession = store.db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    SELECT ?, id, ? FROM users WHERE id = ? AND password_hash = ?
  `);
  const deleteSession = store.db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const expireSessions = store.db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  // ponytail: o limite de tentativas se perde quando o processo reinicia.
  const attempts = new Map();
  let nextCleanup = 0;

  function recentFailures(entry, now) {
    entry.failures = entry.failures.filter(at => at > now - attemptWindow);
  }

  function user(req) {
    const hash = sessionHash(req);
    return hash ? findSession.get(hash, Date.now()) ?? null : null;
  }

  async function readInput(req, res, max) {
    const raw = await readJsonBody(req, res, max);
    if (!raw) return;
    try {
      return JSON.parse(raw);
    } catch {
      json(res, 400, { error: 'Dados da solicitação inválidos.' });
    }
  }

  async function login(req, res) {
    expireSessions.run(Date.now());
    const credentials = await readInput(req, res, 4096);
    if (credentials === undefined) return;
    const email = normalizeAdminEmail(credentials?.email);
    const forwarded = secure ? req.headers['x-forwarded-for']?.split(',').at(-1).trim() : '';
    const ipKey = 'ip:' + (forwarded || req.socket.remoteAddress);
    const keys = email ? [ipKey, 'email:' + email] : [ipKey];
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [key, entry] of attempts) {
        recentFailures(entry, now);
        if (!entry.pending && !entry.failures.length) attempts.delete(key);
      }
      nextCleanup = now + attemptWindow;
    }
    const entries = keys.map(key => attempts.get(key) ?? { pending: 0, failures: [] });
    let retryAfter = 0;
    for (const entry of entries) {
      recentFailures(entry, now);
      if (entry.failures.length + entry.pending >= maxFailures) {
        const wait = entry.failures.length ? Math.ceil((entry.failures[0] + attemptWindow - now) / 1000) : 1;
        retryAfter = Math.max(retryAfter, wait);
      }
    }
    if (retryAfter) {
      res.setHeader('Retry-After', retryAfter);
      return json(res, 429, { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' });
    }
    entries.forEach((entry, index) => {
      entry.pending += 1;
      attempts.set(keys[index], entry);
    });

    let sessionCreated = false;
    try {
      const account = findAccount.get(email);
      const verified = await verifyPassword(credentials?.password, account?.password_hash ?? unknownPasswordHash);
      if (verified && account) {
        const token = randomBytes(32).toString('base64url');
        sessionCreated = addSession.run(digest(token), Date.now() + sessionSeconds * 1000, account.id, account.password_hash).changes === 1;
        if (sessionCreated) {
          res.setHeader('Set-Cookie', sessionCookie(token, sessionSeconds, secure));
          return json(res, 200, { id: account.id, email });
        }
      }
      return json(res, 401, { error: 'E-mail ou senha incorretos.' });
    } finally {
      for (const entry of entries) {
        entry.pending -= 1;
        if (!sessionCreated) entry.failures.push(Date.now());
      }
    }
  }

  async function upload(req, res) {
    const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
    const image = uploadTypes.get(type);
    if (!image) {
      req.resume();
      return json(res, 415, { error: 'Use uma foto WebP, JPEG ou PNG.' });
    }
    const bytes = await readBody(req, res, maxUploadBytes);
    if (!bytes) return;
    if (!image.valid(bytes)) return json(res, 400, { error: 'O conteúdo da foto não corresponde ao formato informado.' });

    // ponytail: a foto é gravada sem decodificar ou redimensionar. Use sharp se as fotos ficarem pesadas.
    const file = randomBytes(8).toString('hex') + '.' + image.ext;
    await writeFile(join(uploadDir, file), bytes, { flag: 'wx' });
    return json(res, 201, { path: '/uploads/' + file });
  }

  function notFound(res) {
    return json(res, 404, { error: 'Página não encontrada.' });
  }

  async function productsApi(req, res, pathname, email) {
    const product = /^\/admin\/api\/products\/([^/]+)$/.exec(pathname);
    const variant = /^\/admin\/api\/products\/([^/]+)\/variants\/([^/]+)$/.exec(pathname);
    if (req.method === 'GET' && pathname === productsPath) return json(res, 200, store.list());
    if (req.method === 'GET' && product) {
      const found = store.get(product[1]);
      return found ? json(res, 200, found) : notFound(res);
    }

    let save, status = 200;
    if (req.method === 'POST' && pathname === productsPath) {
      status = 201;
      save = input => store.get(store.create(input, email).id);
    } else if (req.method === 'PUT' && product) {
      save = input => store.get(store.update(product[1], input, email).id);
    } else if (req.method === 'PATCH' && variant) {
      save = input => store.setVariant(variant[1], variant[2], input, email);
    }
    if (!save) return notFound(res);

    const input = await readInput(req, res, 64 * 1024);
    if (input === undefined) return;
    try {
      return json(res, status, save(input));
    } catch (error) {
      if (error instanceof ValidationError) return json(res, 400, { error: error.message, field: error.field });
      if (error instanceof ConflictError) {
        return json(res, 409, { error: 'Outra pessoa alterou este produto. Recarregue para ver a versão atual.' });
      }
      throw error;
    }
  }

  async function api(req, res, pathname, url) {
    const fetchSite = req.headers['sec-fetch-site'];
    if (req.method !== 'GET' &&
        (req.headers.origin !== (secure ? 'https://' : 'http://') + req.headers.host ||
         (fetchSite !== undefined && fetchSite !== 'same-origin'))) {
      return json(res, 403, { error: 'Origem do pedido não autorizada.' });
    }
    if (req.method === 'POST' && pathname === '/admin/api/login') return login(req, res);
    if (req.method === 'POST' && pathname === '/admin/api/logout') {
      const hash = sessionHash(req);
      if (hash) deleteSession.run(hash);
      res.setHeader('Set-Cookie', sessionCookie('', 0, secure));
      return json(res, 200, { ok: true });
    }
    const account = user(req);
    if (!account) return json(res, 401, { error: 'Entre para continuar.' });
    if (req.method === 'GET' && pathname === '/admin/api/me') return json(res, 200, account);
    if (req.method === 'GET' && pathname === '/admin/api/meta') return json(res, 200, productMeta);
    if (req.method === 'POST' && pathname === '/admin/api/uploads') return upload(req, res);
    return productsApi(req, res, pathname, account.email);
  }

  return { api, user };
}
