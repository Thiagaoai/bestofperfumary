import { randomUUID } from 'node:crypto';
import { chmodSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import Stripe from 'stripe';

const currency = 'brl';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sessionId = /^cs_test_[a-zA-Z0-9]+$/;
const acceptedEvents = new Set(['checkout.session.completed', 'checkout.session.expired',
  'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed']);
const defaultDatabase = fileURLToPath(new URL('./data/stripe-test.sqlite', import.meta.url));

export function stripeSandbox(env, catalog) {
  if (env.BOP_STRIPE_MODE === undefined || env.BOP_STRIPE_MODE === 'off') return null;
  if (env.BOP_STRIPE_MODE !== 'test' || !/^(?:sk|rk)_test_[a-zA-Z0-9]+$/.test(env.BOP_STRIPE_KEY ?? '') ||
      !/^whsec_[a-zA-Z0-9]+$/.test(env.BOP_STRIPE_WEBHOOK_SECRET ?? '')) {
    throw Error('Stripe: configure uma chave e um webhook do ambiente de teste.');
  }
  return createStripeCheckout({
    stripe: new Stripe(env.BOP_STRIPE_KEY, { timeout: 8000, maxNetworkRetries: 1, telemetry: false }),
    webhookSecret: env.BOP_STRIPE_WEBHOOK_SECRET,
    databasePath: env.BOP_STRIPE_DB_FILE ?? defaultDatabase,
    catalog,
  });
}

// catalog() returns the store's current products, so the prices charged are the ones set in /admin.
export function createStripeCheckout({stripe, webhookSecret, databasePath, catalog}) {
  const db = new DatabaseSync(databasePath);
  chmodSync(databasePath, 0o600);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS stripe_test_orders (
      id TEXT PRIMARY KEY,
      attempt TEXT NOT NULL UNIQUE,
      cart TEXT NOT NULL,
      locale TEXT NOT NULL,
      total INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      session_id TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','expired','failed'))
    ) STRICT;
  `);
  const insert = db.prepare(`INSERT INTO stripe_test_orders
    (id,attempt,cart,locale,total,expires_at) VALUES (?,?,?,?,?,?) ON CONFLICT(attempt) DO NOTHING`);
  const findAttempt = db.prepare('SELECT * FROM stripe_test_orders WHERE attempt = ?');
  const findOrder = db.prepare('SELECT status FROM stripe_test_orders WHERE id = ?');
  const findSession = db.prepare('SELECT * FROM stripe_test_orders WHERE session_id = ?');
  const attach = db.prepare('UPDATE stripe_test_orders SET session_id = ? WHERE id = ? AND session_id IS NULL');
  const transition = db.prepare("UPDATE stripe_test_orders SET status = ? WHERE id = ? AND status = 'pending'");
  const logFailure = code => console.error('Stripe test checkout:',code);
  let windowEnd = 0;
  let attempts = 0;

  async function create(req, res, origin, json, readBody) {
    const fetchSite = req.headers['sec-fetch-site'];
    if (req.headers.origin !== origin || (fetchSite && fetchSite !== 'same-origin')) {
      return json(res, 403, {error:'origin'});
    }
    const now = Math.floor(Date.now()/1000);
    if (now >= windowEnd) {
      windowEnd = now + 60;
      attempts = 0;
    }
    if (++attempts > 20) {
      res.setHeader('Retry-After', '60');
      return json(res, 429, {error:'rate'});
    }
    const raw = await readBody(req, res, 4096);
    if (!raw) return;
    let input;
    try { input = JSON.parse(raw); } catch { return json(res, 400, {error:'cart'}); }
    if (typeof input?.attempt !== 'string' || !uuid.test(input.attempt) || !['pt','en'].includes(input.lang) ||
        !Array.isArray(input.items) || !input.items.length || input.items.length > 20) {
      return json(res, 400, {error:'cart'});
    }
    const byId = new Map(catalog().map(p => [p.id, p]));
    const seen = new Set();
    const lines = [];
    for (const row of input.items) {
      const product = typeof row?.id === 'string' ? byId.get(row.id) : undefined;
      const variant = product?.variants.find(v => v.id === row.variant);
      const cents = variant && !product.orderOnly && !variant.soldOut && variant.priceCents;
      const sku = `${product?.id}:${variant?.id}`;
      if (!Number.isSafeInteger(cents) || cents < 100 || seen.has(sku) ||
          !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 10) {
        return json(res, 400, {error:'cart'});
      }
      seen.add(sku);
      lines.push({sku, name:`${product.name} · ${variant.label}`, cents, quantity:row.quantity});
    }
    lines.sort((a,b) => a.sku.localeCompare(b.sku));
    const cart = JSON.stringify({origin, lines});
    const total = lines.reduce((sum,line) => sum + line.cents * line.quantity, 0);
    insert.run(randomUUID(), input.attempt, cart, input.lang, total, now + 3600);
    const order = findAttempt.get(input.attempt);
    if (order.cart !== cart) return json(res, 409, {error:'changed'});
    if (order.status === 'paid') return json(res, 409, {error:'settled', order:order.id});
    if (order.status === 'expired' || (!order.session_id && order.expires_at <= now)) {
      return json(res, 409, {error:'expired'});
    }
    if (!order.session_id && order.expires_at - now < 1805) {
      return json(res, 503, {error:'unavailable'});
    }
    let session;
    try {
      session = order.session_id ? await stripe.checkout.sessions.retrieve(order.session_id) :
        await stripe.checkout.sessions.create({
          mode:'payment',
          locale:order.locale === 'pt' ? 'pt-BR' : 'en',
          currency,
          adaptive_pricing:{enabled:false},
          expires_at:order.expires_at,
          client_reference_id:order.id,
          success_url:`${origin}/checkout/retorno?lang=${order.locale}&pedido=${order.id}`,
          cancel_url:`${origin}/checkout/cancelado?lang=${order.locale}`,
          line_items:lines.map(({name,cents,quantity}) => ({
            quantity,
            price_data:{currency,unit_amount:cents,product_data:{name}},
          })),
        }, {idempotencyKey:`bop-stripe-test-${order.id}`});
    } catch {
      logFailure('session unavailable');
      return json(res, 502, {error:'unavailable'});
    }
    if (!matchesOrder(session, order) || !validCheckoutUrl(session.url, session.id)) {
      if (matchesOrder(session, order) && session.status === 'complete') return json(res, 409, {error:'settled', order:order.id});
      if (matchesOrder(session, order) && session.status === 'expired') return json(res, 409, {error:'expired'});
      logFailure('unexpected session');
      return json(res, 502, {error:'unavailable'});
    }
    if (session.status !== 'open' || session.payment_status !== 'unpaid') return json(res, 409, {error:'settled', order:order.id});
    attach.run(session.id, order.id);
    if (findAttempt.get(input.attempt).session_id !== session.id) return json(res, 502, {error:'unavailable'});
    return json(res, 200, {url:session.url});
  }

  async function webhook(req, res, json, readBody) {
    const signature = req.headers['stripe-signature'];
    if (typeof signature !== 'string' || signature.length > 2048) return json(res, 400, {error:'signature'});
    const raw = await readBody(req, res, 131_072);
    if (!raw) return;
    let event;
    try { event = stripe.webhooks.constructEvent(raw, signature, webhookSecret); }
    catch { return json(res, 400, {error:'signature'}); }
    if (event.livemode !== false || !acceptedEvents.has(event.type)) return json(res, 200, {received:true});

    const sessionFromEvent = event.data?.object;
    if (sessionFromEvent?.object !== 'checkout.session' || !sessionId.test(sessionFromEvent.id)) {
      return json(res, 400, {error:'event'});
    }
    const order = findSession.get(sessionFromEvent.id);
    if (!order || order.status !== 'pending') return json(res, 200, {received:true});
    let session;
    try { session = await stripe.checkout.sessions.retrieve(order.session_id); }
    catch {
      logFailure('webhook verification unavailable');
      return json(res, 503, {error:'unavailable'});
    }
    if (!matchesOrder(session, order)) {
      logFailure('order reconciliation mismatch');
      return json(res, 503, {error:'reconciliation'});
    }
    if (session.payment_status === 'paid' && session.status === 'complete') {
      transition.run('paid', order.id);
    } else if (session.payment_status === 'unpaid' && session.status === 'expired') {
      transition.run('expired', order.id);
    } else if (session.payment_status === 'unpaid' && session.status === 'complete') {
      // Pix: the customer finished Checkout but the bank transfer is still to come, or it failed.
      if (event.type === 'checkout.session.async_payment_failed') transition.run('failed', order.id);
    } else {
      return json(res, 503, {error:'pending'});
    }
    return json(res, 200, {received:true});
  }

  return {
    create, webhook,
    status(id) {
      return uuid.test(id) ? findOrder.get(id)?.status : undefined;
    },
    close() { db.close(); },
  };
}

function matchesOrder(session, order) {
  return session?.livemode === false && sessionId.test(session.id) &&
    (!order.session_id || session.id === order.session_id) && session.mode === 'payment' &&
    session.client_reference_id === order.id && session.currency === currency &&
    session.amount_subtotal === order.total && session.amount_total === order.total;
}

function validCheckoutUrl(value, id) {
  try {
    const url = new URL(value);
    return url.origin === 'https://checkout.stripe.com' && !url.username && !url.password &&
      /^\/[a-z]\/pay\/[^/]+$/.test(url.pathname) && url.pathname.endsWith('/' + id); // Stripe uses /c/pay/ and /g/pay/
  } catch {
    return false;
  }
}
