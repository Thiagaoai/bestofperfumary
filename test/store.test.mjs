import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { openStore } from '../data/store-db.mjs';
import { translate, translateFamily } from '../public/i18n.js';
import { fragranceImpressions } from '../public/fragrance-impressions.js';
import { start } from './helpers.mjs';

test('catalog, every product route, media, translations and preview separation', async t=>{
  const {get,database}=await start(t,true,'test');
  const response=await get('/api/catalog',{headers:{'Accept-Encoding':'br'}});
  assert.equal(response.headers.get('content-encoding'),'br');
  const compressedSize=Number(response.headers.get('content-length'));
  assert.ok(compressedSize<14_000);
  const {products,preview,stripeTest}=await response.json();
  assert.equal(preview,true);
  assert.equal(stripeTest,undefined);
  assert.equal(products.length,162);
  assert.equal(new Set(products.map(p=>p.id)).size,products.length);
  const ids=products.filter(p=>p.category==='decantes');
  assert.equal(ids.length,80);
  const added=ids.filter(p=>p.source.name==='Ficha oficial da marca'&&p.group!=='Nicho');
  assert.equal(added.length,40);
  for(const [brand,group] of Object.entries({Dior:'Designer',Chanel:'Designer',Armani:'Designer',Lattafa:'Árabes',Afnan:'Árabes',Armaf:'Árabes',Orientica:'Árabes',Mykonos:'Importados'})){
    const range=added.filter(p=>p.brand===brand);
    assert.equal(range.length,5,brand);
    for(const p of range){
      assert.equal(p.group,group,p.id);
      assert.match(p.image,/^\/assets\/[^/]+\.webp$/,p.id);
      assert.ok(p.profile.top.length&&p.profile.heart.length&&p.profile.base.length,p.id);
    }
  }
  assert.equal(products.filter(p=>p.brand==='Yusuf Bhai'&&p.category==='dupes').length,21);
  assert.equal(products.filter(p=>p.brand==='Yusuf Bhai'&&p.category==='decantes').length,10);
  const arabBottles=products.filter(p=>p.category==='dupes'&&p.group==='Árabes');
  assert.equal(arabBottles.length,31);
  assert.ok(arabBottles.every(p=>p.image && !p.orderOnly && p.variants.length===1 && p.variants[0].id==='bottle'));
  for (const id of ['rasasi-hawas-for-him','french-avenue-spectre-ghost']) {
    assert.equal(arabBottles.find(p=>p.id===id)?.concentration,'Eau de Parfum');
  }
  for (const decant of added.filter(p=>p.group==='Árabes')) {
    const bottle=arabBottles.find(p=>p.id===decant.counterpartId);
    assert.equal(bottle?.counterpartId,decant.id);
    assert.equal(bottle.image,decant.image);
    assert.deepEqual(bottle.profile,decant.profile);
  }
  const collector = arabBottles.find(p=>p.id==='afnan-supremacy-collectors-edition');
  assert.equal(collector?.brand,'Afnan');
  assert.equal(collector.comparison.name,'Absolu Aventus · Creed');
  assert.equal(collector.reference,undefined);
  assert.equal(collector.profile.referenceName,undefined);
  assert.deepEqual(collector.profile.top,['Abacaxi','Bergamota','Maçã','Flores brancas']);
  const maisonAsrar = arabBottles.filter(p=>p.brand==='Maison Asrar');
  assert.deepEqual(maisonAsrar.map(p=>p.name),['Regent','Belgravia','Vanguard','Legacy','Vanilla Voyage']);
  assert.equal(arabBottles.filter(p=>p.brand==='Arabiyat Prestige').length,3);
  const niche=products.filter(p=>p.category==='nichos');
  assert.equal(niche.length,20);
  assert.ok(niche.every(p=>p.orderOnly&&p.variants.length===1&&p.variants[0].id==='bottle'));
  const paired=niche.filter(p=>p.counterpartId);
  for(const brand of ['Maison Crivelli','Amouage','Boadicea the Victorious','Matière Première','Frédéric Malle']){
    const bottles=paired.filter(p=>p.brand===brand);
    assert.equal(bottles.length,2,brand);
    for(const bottle of bottles){
      const decant=ids.find(p=>p.id===bottle.counterpartId);
      assert.equal(decant?.counterpartId,bottle.id);
      assert.equal(decant.image,bottle.image);
      assert.deepEqual(decant.profile,bottle.profile);
      assert.equal(decant.orderOnly,undefined);
    }
  }
  for(const p of ids)assert.deepEqual(p.variants.map(v=>v.id),['1','2','5','10','travel']);
  for(const p of products.filter(p=>p.brand==='Yusuf Bhai'&&p.reference))assert.equal(p.image,'/assets/yb.png');
  for(const p of products){
    const route=await get('/perfume/'+p.id,{method:'HEAD'});
    assert.equal(route.status,200,p.id);
    if(p.image)assert.equal((await get(p.image,{method:'HEAD'})).status,200,p.id);
    if(p.video)assert.equal((await get(p.video.poster,{method:'HEAD'})).status,200,p.id);
    if(p.family)assert.doesNotMatch(translateFamily('en',p.family),/amadeirado|adocicado|aromático|ambarado|especiado|aveludado|cítrico|doce|frutado/i,p.family);
    assert.match(p.profile?.url??'',/^https:\/\//,p.id);
    for(const layer of ['top','heart','base']){
      assert.ok(p.profile[layer].length,`${p.id}: empty ${layer}`);
      for(const note of p.profile[layer])assert.ok(translate('en',note),note);
    }
    for(const axis of ['woody','amber','floral','spice','fruit','velvet','citrus','sweet']){
      const score=p.profile.strengths[axis];
      assert.ok(Number.isFinite(score)&&score>=0&&score<=100,`${p.id}: invalid ${axis}`);
    }
    if(p.brand==='Yusuf Bhai'&&p.reference&&!p.video)assert.ok(p.profile.referenceName,p.id);
    for(const lang of ['pt','en']){
      const observations=fragranceImpressions(p.profile,(pt,en)=>lang==='pt'?pt:en,note=>translate(lang,note));
      const points=[...observations.strengths,...observations.cautions];
      assert.equal(observations.strengths.length,5,p.id);
      assert.equal(observations.cautions.length,5,p.id);
      assert.equal(new Set(points.map(([key])=>key)).size,10,p.id);
      assert.ok(points.every(([,text])=>text.length>20&&!/undefined|null/.test(text)),p.id);
    }
  }
  for(const route of ['/','/decantes','/dupes','/nichos','/perfil-olfativo','/perfil-olfativo/yb-promise','/faq','/privacidade','/termos','/scent-guide.js','/fragrance-impressions.js','/store-policies.js','/favicon.ico','/preferences.js','/i18n.js','/fonts.css','/assets/promise-en.vtt','/assets/promise-pt.vtt']){
    assert.equal((await get(route,{method:'HEAD'})).status,200,route);
  }
  const initial=await get('/assets/hero.webp',{method:'HEAD'});
  const cached=await get('/assets/hero.webp',{method:'HEAD',headers:{'If-None-Match':initial.headers.get('etag')}});
  assert.equal(cached.status,304);
  const range=await get('/assets/promise-web.mp4',{headers:{Range:'bytes=0-1023'}});
  assert.equal(range.status,206);
  assert.equal((await range.arrayBuffer()).byteLength,1024);
  assert.match(range.headers.get('content-range'),/^bytes 0-1023\//);
  const filmSize=Number(range.headers.get('content-range').split('/').at(-1));
  assert.ok(filmSize<6_100_000);
  assert.equal((await get('/assets/promise-web.mp4',{headers:{Range:`bytes=${filmSize}-`}})).status,416);
  assert.equal((await get('/assets/promise-web.mp4',{method:'HEAD',headers:{Range:'bytes=-100'}})).headers.get('content-length'),'100');
  assert.equal((await get('/assets/promise-web.mp4',{method:'HEAD',headers:{Range:'bytes=0-100','If-Range':'"outdated"'}})).status,200);
  for(const route of ['/server.mjs','/data/orders.sqlite','/data/catalog.mjs','/.env','/README.md','/COMPLIANCE.md','/assets/missing.webp']){
    assert.equal((await get(route)).status,404,route);
  }
  const root=await get('/',{method:'HEAD'});
  assert.match(root.headers.get('x-robots-tag'),/noindex/);
  assert.equal(root.headers.get('x-frame-options'),'DENY');
  assert.equal(root.headers.get('referrer-policy'),'no-referrer');
  assert.equal(root.headers.get('cross-origin-opener-policy'),'same-origin');
  assert.equal(root.headers.get('strict-transport-security'),null);
  assert.match(await (await get('/privacidade')).text(),/data-preview="true"/);
  const promise=await (await get('/perfume/yb-promise')).text();
  assert.match(promise,/<title>YB Promise · Yusuf Bhai · Best of Perfumary<\/title>/);
  assert.match(promise,/<meta name="description" content="YB Promise, Yusuf Bhai\. Inspirado em Promise · Frédéric Malle\./);
  assert.match(promise,/<meta property="og:image" content="https:\/\/preview\.example\.test\/assets\/yb\.png">/);
  assert.match(promise,/<link rel="canonical" href="https:\/\/preview\.example\.test\/perfume\/yb-promise">/);
  assert.equal(promise.match(/<title>/g).length,1);
  assert.match(promise,/<\/header>\s*<div class="preview-banner" data-mode="preview">Prévia da loja/);
  const promiseEn=await (await get('/perfume/decant-yb-promise?lang=en')).text();
  assert.match(promiseEn,/<html lang="en" data-preview="true">/);
  assert.match(promiseEn,/<title>YB Promise decant · Yusuf Bhai · Best of Perfumary<\/title>/);
  assert.match(promiseEn,/href="https:\/\/preview\.example\.test\/perfume\/decant-yb-promise\?lang=en"/);
  assert.match(await (await get('/decantes')).text(),/<title>Decantes · Best of Perfumary<\/title>/);
  for(const route of ['/perfume/nao-existe','/perfil-olfativo/nao-existe']){
    const missing=await get(route);
    assert.equal(missing.status,404,route);
    assert.doesNotMatch(await missing.text(),/rel="canonical"/,route);
  }
  const robotsTxt=await get('/robots.txt');
  assert.equal(robotsTxt.status,200);
  assert.match(await robotsTxt.text(),/User-agent: \*/);
  assert.match(root.headers.get('permissions-policy'),/microphone=\(\)/);
  assert.match(root.headers.get('content-security-policy'),/object-src 'none'/);
  assert.match(root.headers.get('content-security-policy'),/form-action 'none'/);
  assert.match(await (await get('/')).text(),/hero-mobile\.webp/);
  assert.doesNotMatch(await (await get('/decantes')).text(),/hero-mobile\.webp/);
  assert.doesNotMatch(root.headers.get('content-security-policy'),/unsafe-inline/);
  assert.equal((await get('/api/requests',{method:'POST'})).status,403);
  assert.equal((await get('/api/stripe/checkout',{method:'POST'})).status,404);
  assert.equal((await get('/api/stripe/webhook',{method:'POST'})).status,404);
  assert.equal((await get('/checkout/retorno')).status,404);
  await assert.rejects(stat(database),{code:'ENOENT'});
});

test('the store reads products and prices from the catalog database', async t => {
  const { get, storeFile, uploadDir } = await start(t, true);
  assert.ok((await stat(uploadDir)).isDirectory());
  const initialCatalog = await (await get('/api/catalog')).json();
  assert.equal(initialCatalog.products.find(p => p.id === 'aventus').variants.find(v => v.id === '5').priceCents, null);
  assert.match(await (await get('/perfume/aventus')).text(), /<title>Decante Aventus · Creed/);

  const store = openStore(storeFile, {});
  try {
    store.setVariant('aventus', '5', { priceCents: 8900 }, 'test@example.com');
    const { products } = await (await get('/api/catalog')).json();
    assert.equal(products.find(p => p.id === 'aventus').variants.find(v => v.id === '5').priceCents, 8900);

    const product = store.get('aventus');
    store.update('aventus', { ...product, name: 'Aventus Absolu' }, 'test@example.com');
  } finally {
    store.close();
  }

  const page = await (await get('/perfume/aventus')).text();
  assert.match(page, /<title>Decante Aventus Absolu · Creed/);
  assert.match(page, /<meta property="og:title" content="Decante Aventus Absolu · Creed/);
});

test('backup writes a readable copy of the catalog and refuses an existing destination', async t => {
  const { storeFile } = await start(t, true);
  const destination = join(dirname(storeFile), 'copia.sqlite');
  const run = promisify(execFile);
  const backup = path => run(process.execPath, [
    '--disable-warning=ExperimentalWarning', 'scripts/backup-store.mjs', path,
  ], { env: { ...process.env, BOP_STORE_DB_FILE: storeFile } });

  await backup(destination);
  const copy = openStore(destination, {});
  try {
    assert.equal(copy.catalog().length, 162);
  } finally {
    copy.close();
  }

  const existing = join(dirname(storeFile), 'existente.sqlite');
  await writeFile(existing, '');
  await assert.rejects(backup(existing), { code: 1, stderr: /destino já existe/i });
  assert.equal((await stat(existing)).size, 0);
});

test('local checkout validates, is idempotent, and leaves order data private',async t=>{
  const {get,origin,database,storeFile}=await start(t,false);
  assert.doesNotMatch(await (await get('/')).text(),/preview-banner/);
  const form={name:'Teste editorial',email:'qa@example.test',key:'checkout-demo-fixture-a',items:[{id:'aventus',variant:'travel',quantity:2}]};
  const submit=(value,headers={})=>get('/api/requests',{method:'POST',
    headers:{'Content-Type':'application/json',Origin:origin,...headers},body:JSON.stringify(value)});
  assert.equal((await submit(form,{Origin:'https://example.test'})).status,403);
  assert.equal((await submit(form,{'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await submit(form,{'Sec-Fetch-Site':'same-site'})).status,403);
  assert.equal((await get('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)})).status,403);
  assert.equal((await submit(form,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await submit({...form,items:[]})).status,400);
  assert.equal((await submit({...form,name:'x'.repeat(16_100)})).status,413);
  assert.equal((await submit({...form,items:[{...form.items[0],quantity:11}]})).status,400);
  assert.equal((await submit({...form,items:[{...form.items[0],variant:'99'}]})).status,400);
  assert.equal((await submit({...form,items:[...form.items,...form.items]})).status,400);
  assert.equal((await submit({...form,email:'malformed@example'})).status,400);
  const first=await submit(form);
  assert.equal(first.status,201);
  const {id}=await first.json();
  assert.match(id,/^BOP-[A-F0-9]{12}$/);
  assert.equal((await (await submit(form)).json()).id,id);
  assert.equal((await submit({...form,items:[{...form.items[0],quantity:3}]})).status,409);
  const store = openStore(storeFile, {});
  try {
    store.setVariant('aventus', 'travel', { stock: 0 }, 'test@example.com');
  } finally {
    store.close();
  }
  const soldOut = await submit({ ...form, key: 'checkout-demo-fixture-b' });
  assert.equal(soldOut.status, 400);
  assert.deepEqual(await soldOut.json(), { error: 'Um dos itens ou volumes não está disponível.' });
  assert.equal((await get('/api/requests')).status,404);
  const unexpectedHost=await new Promise((resolve,reject)=>{
    const req=request(origin,{headers:{Host:'example.test'}},res=>{res.resume();resolve(res.statusCode);});
    req.on('error',reject);req.end();
  });
  assert.equal(unexpectedHost,421);
  let final;
  for(let i=0;i<30;i++) final=await submit(form);
  assert.equal(final.status,429);
  assert.equal(final.headers.get('retry-after'),'60');
  assert.equal((await stat(database)).mode&0o777,0o600);
  for (const suffix of ['-wal', '-shm']) {
    assert.equal((await stat(database + suffix)).mode & 0o777, 0o600);
  }
  const artifact=await readFile(database);
  assert.ok(artifact.length>0);
});

test('Stripe HTTP routes are local, bounded and private',async t=>{
  const {get,origin,database}=await start(t,false,'test');
  const post=(route,body,headers={})=>get(route,{method:'POST',
    headers:{'Content-Type':'application/json',...headers},body});
  assert.equal((await (await get('/api/catalog')).json()).stripeTest,true);
  assert.equal((await get('/checkout/retorno')).status,200);
  assert.match(await (await get('/?lang=en')).text(),/data-mode="stripe">Stripe test mode/);
  assert.equal((await get('/checkout/cancelado')).status,200);
  assert.equal((await post('/api/requests','{}',{Origin:origin})).status,403);
  assert.equal((await post('/api/stripe/checkout','{}')).status,403);
  assert.equal((await post('/api/stripe/checkout','{}',{Origin:origin,'Content-Type':'text/plain'})).status,415);
  assert.equal((await post('/api/stripe/checkout',' '.repeat(4097),{Origin:origin})).status,413);
  assert.equal((await post('/api/stripe/checkout','{',{Origin:origin})).status,400);
  assert.equal((await post('/api/stripe/webhook','{}')).status,400);
  assert.equal((await post('/api/stripe/webhook',' '.repeat(131073),{'Stripe-Signature':'fixture'})).status,413);
  const unknown=await get('/api/stripe/status?pedido=00000000-0000-0000-0000-000000000000');
  assert.equal(unknown.status,404);
  assert.equal(unknown.headers.get('cache-control'),'no-store');
  for (const route of ['/stripe-checkout.mjs','/data/stripe-test.sqlite','/node_modules/stripe/package.json','/package-lock.json','/.env.stripe.test']) {
    assert.equal((await get(route)).status,404);
  }
  await assert.rejects(stat(database),{code:'ENOENT'});
});

test('www redirects to the configured store host', async t => {
  const { origin } = await start(t, true);
  const response = await new Promise((resolve, reject) => {
    const req = request(origin + '/perfume/aventus?lang=en', { headers: { Host: 'www.preview.example.test' } }, resolve);
    req.on('error', reject); req.end();
  });
  response.resume();
  assert.equal(response.statusCode, 301);
  assert.equal(response.headers.location, 'https://preview.example.test/perfume/aventus?lang=en');
});
