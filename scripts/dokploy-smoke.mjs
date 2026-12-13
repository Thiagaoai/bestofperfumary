import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { Readable } from 'node:stream';

const baseUrl = new URL(process.env.BOP_SMOKE_URL ?? 'http://127.0.0.1:4173');
const canonicalHost = process.env.BOP_SMOKE_HOST;
function get(route, init = {}) {
  const url = new URL(route,baseUrl);
  const signal = AbortSignal.timeout(5000);
  if (!canonicalHost) return fetch(url,{...init,signal});
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  const headers = {Host:canonicalHost,'X-Forwarded-Proto':'https',...init.headers};
  return new Promise((resolve,reject)=>{
    const req = request(url,{...init,headers,signal},res=>{
      const noBody = init.method === 'HEAD' || res.statusCode === 304;
      if (noBody) res.resume();
      resolve(new Response(noBody ? null : Readable.toWeb(res),{
        status:res.statusCode,headers:res.headersDistinct ?
          Object.entries(res.headersDistinct).flatMap(([name,values])=>values.map(value=>[name,value])) : res.headers,
      }));
    });
    req.on('error',reject);
    req.end();
  });
}
assert.equal((await get('/health')).status,200);
for (const route of ['/','/decantes','/dupes','/nichos','/faq','/privacidade','/termos','/perfil-olfativo']) {
  const response = await get(route);
  assert.equal(response.status,200,route);
  assert.match(response.headers.get('x-robots-tag') ?? '',/noindex/);
  assert.match(response.headers.get('content-security-policy') ?? '',/frame-ancestors 'none'/);
  if(canonicalHost) assert.equal(response.headers.get('strict-transport-security'),'max-age=31536000');
  await response.body.cancel();
}
const catalogue = await (await get('/api/catalog')).json();
assert.equal(catalogue.preview,true);
assert.ok(catalogue.products.length > 0);
assert.ok(!Object.hasOwn(catalogue,'stripeTest'));
const cached = await get('/assets/hero.webp',{method:'HEAD'});
assert.match(cached.headers.get('cache-control') ?? '',/max-age=/);
const etag = cached.headers.get('etag');
assert.ok(etag);
assert.equal((await get('/assets/hero.webp',{method:'HEAD',headers:{'If-None-Match':etag}})).status,304);
const range = await get('/assets/promise-web.mp4',{headers:{Range:'bytes=0-1023'}});
assert.equal(range.status,206);
assert.equal((await range.arrayBuffer()).byteLength,1024);
assert.equal((await get('/api/requests',{method:'POST'})).status,403);
for (const route of ['/api/stripe/checkout','/api/stripe/webhook']) {
  assert.equal((await get(route,{method:'POST'})).status,404,route);
}
for (const route of ['/checkout/retorno','/README.md','/.env','/.git/config','/data/orders.sqlite','/data/stripe-test.sqlite','/stripe-checkout.mjs']) {
  assert.equal((await get(route)).status,404,route);
}
console.log(`Prévia validada com ${catalogue.products.length} produtos.`);
