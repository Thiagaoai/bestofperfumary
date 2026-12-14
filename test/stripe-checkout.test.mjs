import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import Stripe from 'stripe';
import { products } from '../data/catalog.mjs';
import { createStripeCheckout, stripeSandbox } from '../stripe-checkout.mjs';

const secret = 'whsec_fixture';
const origin = 'http://127.0.0.1:4173';
const item = {id:'decant-yb-promise', variant:'1', quantity:2};
// Prices come from the catalog database: 1 ml and 2 ml priced, 5 ml priced but sold out, the rest unpriced.
const catalog = products.map(p => p.id !== 'decant-yb-promise' ? p : {...p, variants:p.variants.map(v => (
  {...v, ...{'1':{priceCents:1900}, '2':{priceCents:2900}, '5':{priceCents:3900, soldOut:true}}[v.id]}))});

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(),'bop-stripe-test-'));
  const databasePath = join(directory,'checkout.sqlite');
  const sdk = new Stripe('sk_test_fixture');
  const sessions = new Map();
  const calls = new Map();
  const controls = { unavailable:false, changeResponse:null };
  const stripe = {
    webhooks:sdk.webhooks,
    checkout:{sessions:{
      async create(body, {idempotencyKey}) {
        const old = calls.get(idempotencyKey);
        if (old) {
          assert.deepEqual(old.body,body);
          return sessions.get(old.id);
        }
        const id = 'cs_test_fixture'+(calls.size+1);
        calls.set(idempotencyKey,{body,id});
        const amount = body.line_items.reduce((total,line)=>total+line.quantity*line.price_data.unit_amount,0);
        const session = {
          object:'checkout.session',id,livemode:false,mode:body.mode,client_reference_id:body.client_reference_id,
          amount_subtotal:amount,amount_total:amount,currency:body.currency,status:'open',payment_status:'unpaid',
          url:'https://checkout.stripe.com/g/pay/'+id,
        };
        sessions.set(id,session);
        return controls.changeResponse?.(session) ?? session;
      },
      async retrieve(id) {
        if (controls.unavailable) throw Error('fixture outage');
        return sessions.get(id);
      },
    }},
  };
  const app = createStripeCheckout({stripe,webhookSecret:secret,databasePath,catalog:()=>catalog});
  t.after(async()=>{app.close();await rm(directory,{recursive:true,force:true});});
  const invoke = async (handler, payload, headers) => {
    const response = {headers:{},setHeader(k,v){this.headers[k]=v;}};
    await app[handler]({headers},response,handler==='create'?origin:json,handler==='create'?json:readBody,readBody);
    return response;
    function json(res, status, data) { Object.assign(res,{status,data}); }
    function readBody() { return Buffer.from(payload); }
  };
  const create = (body, headers = {origin,'sec-fetch-site':'same-origin'}) => invoke('create',JSON.stringify(body),headers);
  const send = (session, type, {signature, mutate, timestamp, live = false}={}) => {
    const event = JSON.stringify({
      id:'evt_'+randomUUID(),type,livemode:live,data:{object:mutate?.(session)??session},
    });
    const signed = sdk.webhooks.generateTestHeaderString({payload:event,secret,timestamp});
    return invoke('webhook',event,{'stripe-signature':signature??signed});
  };
  return {app,create,send,sessions,calls,controls,databasePath};
}

test('Stripe sandbox validates basket, origin, session response, rate, and keeps prices server-owned',async t=>{
  const f = await fixture(t);
  const attempt = randomUUID();
  const input = {attempt,lang:'pt',items:[{...item,priceCents:1}]};
  assert.equal((await stat(f.databasePath)).mode & 0o777,0o600);
  assert.equal((await f.create(input,{})).status,403);
  assert.equal((await f.create(input,{origin,'sec-fetch-site':'same-site'})).status,403);
  for (const items of [
    [], [item,item], [{...item,quantity:0}],[{...item,quantity:11}],[{...item,quantity:'2'}],
    [{...item,variant:'5'}],[{...item,variant:'10'}],[{...item,id:'yb-promise',variant:'bottle'}],[{...item,id:'toString'}],
    [...Array(21).fill(item)],[{...item,id:products.find(p=>p.orderOnly).id,variant:'bottle'}],
  ]) assert.equal((await f.create({...input,items})).status,400);
  const [created, same] = await Promise.all([f.create(input),f.create(input)]);
  assert.equal(created.status,200);
  assert.deepEqual(same.data,created.data);
  assert.equal(f.calls.size,1);
  const [{body}] = [...f.calls.values()];
  assert.equal(body.locale,'pt-BR');
  assert.equal(body.currency,'brl');
  assert.equal(body.payment_method_types,undefined); // methods come from the Dashboard (card, Pix, boleto)
  assert.equal(body.line_items[0].price_data.unit_amount,1900);
  assert.equal(body.line_items[0].quantity,2);
  assert.equal(body.shipping_address_collection,undefined);
  assert.equal(body.success_url,origin+'/checkout/retorno?lang=pt&pedido='+body.client_reference_id);
  assert.equal(body.cancel_url,origin+'/checkout/cancelado?lang=pt');
  assert.equal(f.app.status(body.client_reference_id),'pending');
  assert.equal((await f.create({...input,lang:'en'})).status,200);
  assert.equal((await f.create({...input,items:[{...item,quantity:1}]})).status,409);
  f.controls.changeResponse = session => ({...session,url:'https://checkout.stripe.com.example.com/c/pay/'+session.id});
  assert.equal((await f.create({...input,attempt:randomUUID()})).status,502);
  f.controls.changeResponse = session => ({...session,url:'https://checkout.stripe.com/c/pay/cs_test_other'});
  assert.equal((await f.create({...input,attempt:randomUUID()})).status,502);
  for (let index=0;index<6;index++) await f.create({...input,items:[]});
  const limited = await f.create({...input,attempt:randomUUID()});
  assert.equal(limited.status,429);
  assert.equal(limited.headers['Retry-After'],'60');
});

test('Stripe confirmation checks raw signature, current session, amount, currency and idempotency',async t=>{
  const f = await fixture(t);
  const input = {attempt:randomUUID(),lang:'en',items:[item]};
  await f.create(input);
  const [session] = [...f.sessions.values()];
  const reference = session.client_reference_id;
  assert.equal((await f.send(session,'checkout.session.completed',{signature:'fake'})).status,400);
  assert.equal((await f.send(session,'checkout.session.completed',{timestamp:Math.floor(Date.now()/1000)-360})).status,400);
  assert.equal((await f.send(session,'checkout.session.completed',{live:true})).status,200);
  assert.equal((await f.send(session,'checkout.session.completed',{mutate:value=>({...value,id:'cs_test_other'})})).status,200);
  assert.equal((await f.send(session,'checkout.session.completed',{mutate:value=>({...value,payment_status:'paid',status:'complete'})})).status,503);
  assert.equal(f.app.status(reference),'pending');
  session.payment_status='paid';
  session.status='complete';
  session.amount_total++;
  assert.equal((await f.send(session,'checkout.session.completed')).status,503);
  session.amount_total--;
  session.currency='usd';
  assert.equal((await f.send(session,'checkout.session.completed')).status,503);
  session.currency='brl';
  session.livemode=true;
  assert.equal((await f.send(session,'checkout.session.completed')).status,503);
  session.livemode=false;
  f.controls.unavailable=true;
  assert.equal((await f.send(session,'checkout.session.completed')).status,503);
  assert.equal(f.app.status(reference),'pending');
  f.controls.unavailable=false;
  const responses = await Promise.all([
    f.send(session,'checkout.session.completed'),
    f.send(session,'checkout.session.completed'),
    f.send(session,'checkout.session.expired'),
  ]);
  assert.ok(responses.every(result=>result.status===200));
  assert.equal(f.app.status(reference),'paid');
  assert.equal((await f.create(input)).data.error,'settled');

  const another = {...input,attempt:randomUUID()};
  await f.create(another);
  const expired = [...f.sessions.values()].at(-1);
  expired.status='expired';
  assert.equal((await f.send(expired,'checkout.session.expired')).status,200);
  assert.equal(f.app.status(expired.client_reference_id),'expired');
  assert.equal((await f.create(another)).data.error,'expired');
});

test('Stripe refuses live configuration and defaults to off',()=>{
  assert.equal(stripeSandbox({},()=>products),null);
  assert.equal(stripeSandbox({BOP_STRIPE_MODE:'off'},()=>products),null);
  assert.throws(()=>stripeSandbox({BOP_STRIPE_MODE:'live'},()=>products),/ambiente de teste/);
  assert.throws(()=>stripeSandbox({BOP_STRIPE_MODE:'test',BOP_STRIPE_KEY:'sk_live_fixture',BOP_STRIPE_WEBHOOK_SECRET:'whsec_fixture'},()=>products),/ambiente de teste/);
});

test('Pix stays pending after checkout and settles on the async payment events',async t=>{
  const f = await fixture(t);
  for (const [type, outcome] of [['checkout.session.async_payment_succeeded','paid'],['checkout.session.async_payment_failed','failed']]) {
    await f.create({attempt:randomUUID(),lang:'pt',items:[item]});
    const session = [...f.sessions.values()].at(-1);
    const reference = session.client_reference_id;
    session.status='complete';
    assert.equal((await f.send(session,'checkout.session.completed')).status,200);
    assert.equal(f.app.status(reference),'pending');
    if (outcome==='paid') session.payment_status='paid';
    assert.equal((await f.send(session,type)).status,200);
    assert.equal(f.app.status(reference),outcome);
    assert.equal((await f.send(session,'checkout.session.async_payment_succeeded')).status,200);
    assert.equal(f.app.status(reference),outcome);
  }
});
