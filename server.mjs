import { createServer } from 'node:http';
import { createReadStream, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { products, sources } from './data/catalog.mjs';
import { openStore } from './data/store-db.mjs';
import { createAdmin } from './admin.mjs';
import { translate } from './public/i18n.js';
import { policyTitle } from './public/store-policies.js';
import { collection, productTitle } from './public/collections.js';

const deployed = process.env.BOP_DEPLOYMENT === '1';
const preview = deployed || process.env.BOP_PREVIEW === '1';
const previewHost = preview ? process.env.BOP_PREVIEW_HOST || undefined : undefined;
const port = Number(process.env.PORT ?? '4173');
const bindHost = deployed ? '0.0.0.0' : '127.0.0.1';
if (deployed && (!Number.isInteger(port) || port < 1024 || port > 65535)) {
  throw Error('Configure uma porta entre 1024 e 65535 para o contêiner.');
}
if (deployed && process.env.BOP_STRIPE_MODE && process.env.BOP_STRIPE_MODE !== 'off') {
  throw Error('O deploy público funciona em modo de demonstração.');
}
process.umask(0o077);
const storeFile = process.env.BOP_STORE_DB_FILE ?? fileURLToPath(new URL('./data/store.sqlite', import.meta.url));
const uploadDir = process.env.BOP_UPLOAD_DIR ?? fileURLToPath(new URL('./data/uploads', import.meta.url));
mkdirSync(uploadDir, { recursive: true });
const uploadRoot = realpathSync(uploadDir);
const store = openStore(storeFile, { seed: products });
const stripe = !preview && process.env.BOP_STRIPE_MODE && process.env.BOP_STRIPE_MODE !== 'off'
  ? (await import('./stripe-checkout.mjs')).stripeSandbox(process.env, () => current().products) : null;
const db = preview || stripe ? null : (await import('./data/orders.mjs')).db;
const publicDir = realpathSync(fileURLToPath(new URL('./public', import.meta.url)));
const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.vtt':'text/vtt; charset=utf-8',
  '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.ico':'image/x-icon',
  '.woff2':'font/woff2', '.mp4':'video/mp4',
};
const publicFiles = new Set(['/fonts.css','/style.css','/store.js','/scent-guide.js','/fragrance-impressions.js','/store-policies.js','/i18n.js','/preferences.js','/collections.js','/favicon.ico']);
for (const file of ['admin.js', 'admin.css', 'money.js']) publicFiles.add('/admin/' + file);
const admin = createAdmin({ store, secure: deployed, json, readJsonBody, readBody, uploadDir: uploadRoot });
const lookup = db?.prepare('SELECT id, payload FROM requests WHERE request_key = ?');
const insert = db?.prepare('INSERT INTO requests (id, request_key, created_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT(request_key) DO NOTHING');
const ordersPerMinute = 25;
let orderWindow = Date.now(), orderAttempts = 0;

function prepare(body, type, brotliQuality=5) {
  const raw = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const variants={raw,br:brotliCompressSync(raw,{params:{[constants.BROTLI_PARAM_QUALITY]:brotliQuality}}),gzip:gzipSync(raw)};
  const tags=Object.fromEntries(Object.entries(variants).map(([encoding,data])=>[encoding,etagFor(data,encoding)]));
  return { ...variants, tags, type };
}
const textFiles = new Map();
let catalogChangeMark, catalogSnapshot;

function current() {
  const changeMark = store.changeMark;
  if (changeMark !== catalogChangeMark) {
    const products = store.catalog();
    const byId = new Map(products.map(p => [p.id, p]));
    const body = JSON.stringify({ products, sources, preview, ...(stripe ? { stripeTest: true } : {}) });
    const prepared = prepare(body, 'application/json; charset=utf-8', 11);
    catalogSnapshot = { products, byId, prepared };
    catalogChangeMark = changeMark;
    textFiles.clear();
  }
  return catalogSnapshot;
}

const siteOrigin = previewHost ? 'https://' + previewHost : null;
const robots = prepare('User-agent: *\nAllow: /\n', 'text/plain; charset=utf-8');
const homeHead = {
  pt:{ title:'Best of Perfumary · Decantes, Dupes e Nichos', description:'Decantes de perfumes importados, árabes e de nicho para conhecer na pele antes de comprar o frasco.' },
  en:{ title:'Best of Perfumary · Decants, Dupes & Niche', description:'Designer, Arab and niche fragrance decants to get to know on skin before you buy the bottle.' },
};
const heroPreloads = [
  '<link rel="preload" as="image" href="/assets/hero-mobile.webp" media="(width <= 480px)">',
  '<link rel="preload" as="image" href="/assets/hero.webp" media="(width > 480px)">',
].join('\n');

const attr = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ponytail: name, brand and reference only, all from the catalog; the store copy is pending (PENDENCIAS.md).
function productDescription(p, lang) {
  const inspired = p.reference ? (lang === 'en' ? ` Inspired by ${p.reference}.` : ` Inspirado em ${p.reference}.`) : '';
  return `${p.name}, ${p.brand}.${inspired}`;
}

// Title, description and status the server sends before JavaScript runs: crawlers and link previews (WhatsApp) read these.
function pageHead(pathname, lang) {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  const [, section, id] = path.split('/');
  const en = lang === 'en', suffix = ' · Best of Perfumary';
  const head = { ...homeHead[lang], path, status:200, image:'/assets/hero.webp' };
  if (section === 'perfume' || (section === 'perfil-olfativo' && id)) {
    const p = current().byId.get(id);
    if (!p) return { ...head, path:'/404', status:404, title:(en ? 'Fragrance not found' : 'Fragrância não encontrada') + suffix };
    if (section === 'perfume') return { ...head, title:productTitle(p, lang) + suffix, description:productDescription(p, lang), image:p.image ?? head.image };
  }
  if (section === 'perfil-olfativo') return { ...head, title:(en ? 'Scent profile' : 'Perfil olfativo') + suffix };
  if (Object.hasOwn(collection, section)) {
    return { ...head, title:translate(lang, collection[section].title) + suffix, description:translate(lang, collection[section].description) };
  }
  const policy = policyTitle(section, lang);
  return policy ? { ...head, title:policy + suffix } : head;
}

function modeBanner(lang) {
  const text = stripe ? (lang === 'en' ? 'Stripe test mode · no real charges' : 'Stripe em modo teste · sem cobrança real')
    : translate(lang, 'Prévia da loja · pedidos de demonstração');
  return `<div class="preview-banner" data-mode="${stripe ? 'stripe' : 'preview'}">${text}</div>`;
}

function withHead(page, head, lang) {
  const url = siteOrigin + head.path;
  const tags = [
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Best of Perfumary">',
    `<meta property="og:title" content="${attr(head.title)}">`,
    `<meta property="og:description" content="${attr(head.description)}">`,
    `<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'pt_BR'}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    // ponytail: absolute URLs need the public host; without BOP_PREVIEW_HOST they are left out.
    ...(siteOrigin && head.status === 200 ? [
      `<link rel="canonical" href="${attr(url + (lang === 'en' ? '?lang=en' : ''))}">`,
      `<link rel="alternate" hreflang="pt-BR" href="${attr(url)}">`,
      `<link rel="alternate" hreflang="en" href="${attr(url + '?lang=en')}">`,
      `<meta property="og:url" content="${attr(url + (lang === 'en' ? '?lang=en' : ''))}">`,
      `<meta property="og:image" content="${attr(siteOrigin + head.image)}">`,
    ] : []),
  ].join('\n  ');
  return page
    .replace(/<html lang="pt-BR"/, () => `<html lang="${lang === 'en' ? 'en' : 'pt-BR'}"`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${attr(head.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${attr(head.description)}">`)
    .replace('</head>', () => '  ' + tags + '\n</head>');
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(JSON.stringify(data));
}
function etagFor(data, encoding) {
  return '"' + createHash('sha256').update(data).update(encoding).digest('base64url').slice(0,24) + '"';
}
function chooseEncoding(value) {
  const weights = new Map(String(value??'').toLowerCase().split(',').map(term=>{
    const [encoding,...params]=term.trim().split(';');
    const quality=params.find(p=>p.trim().startsWith('q='));
    return [encoding,quality ? (Number(quality.trim().slice(2)) || 0) : 1];
  }));
  const br=weights.get('br')??0, gzip=weights.get('gzip')??0;
  return br>0 && br>=gzip ? 'br' : gzip>0 ? 'gzip' : 'raw';
}
function replyBuffer(req,res,prepared,cache,status=200) {
  const encoding=chooseEncoding(req.headers['accept-encoding']);
  const body=prepared[encoding], tag=prepared.tags[encoding];
  const headers={ 'Content-Type':prepared.type,'Cache-Control':cache,'ETag':tag,'Vary':'Accept-Encoding' };
  if(encoding!=='raw')headers['Content-Encoding']=encoding;
  if(status===200 && req.headers['if-none-match']?.split(',').some(v=>v.trim().replace(/^W\//,'')===tag||v.trim()==='*')){
    res.writeHead(304,headers);return res.end();
  }
  res.writeHead(status,{...headers,'Content-Length':body.length});
  res.end(req.method==='HEAD'?undefined:body);
}

async function readJsonBody(req, res, max) {
  if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json'){
    json(res,415,{error:'Formato inválido.'});return;
  }
  return readBody(req, res, max);
}

async function readBody(req, res, max) {
  if(Number(req.headers['content-length'])>max){
    req.resume();json(res,413,{error:'Corpo da solicitação grande demais.'});return;
  }
  const chunks=[];
  let length=0;
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    length+=chunk.length;
    if(length>max){req.resume();json(res,413,{error:'Corpo da solicitação grande demais.'});return;}
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,length);
}

async function order(req,res) {
  const sameOrigin=[`http://127.0.0.1:${req.socket.localPort}`,`http://localhost:${req.socket.localPort}`].includes(req.headers.origin);
  const fetchSite=req.headers['sec-fetch-site'];
  if(!sameOrigin || (fetchSite && fetchSite!=='same-origin')) return json(res,403,{error:'Origem do pedido não autorizada.'});
  if(Date.now()-orderWindow>=60_000){orderWindow=Date.now();orderAttempts=0;}
  if(++orderAttempts>ordersPerMinute){
    res.setHeader('Retry-After','60');return json(res,429,{error:'Muitas solicitações. Aguarde um minuto e tente novamente.'});
  }
  const raw = await readJsonBody(req,res,16_000);
  if (!raw) return;
  let form;
  try{form=JSON.parse(raw);}
  catch{return json(res,400,{error:'Pedido inválido.'});}
  const read=(value,max)=>typeof value==='string'&&value.length<=max?value.trim():'';
  const name=read(form?.name,100),email=read(form?.email,254),key=read(form?.key,100);
  if(name.length<2 || /[\u0000-\u001f\u007f]/.test(name) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[a-zA-Z0-9-]{16,100}$/.test(key)){
    return json(res,400,{error:'Confira o nome e o e-mail para contato.'});
  }
  if(!Array.isArray(form.items)||form.items.length<1||form.items.length>45){
    return json(res,400,{error:'Confira os itens da sacola.'});
  }
  const {byId}=current();
  const items=[],seen=new Set();
  for(const line of form.items){
    const p=byId.get(line?.id),v=p?.variants.find(variant=>variant.id===line?.variant);
    const key=`${p?.id}:${v?.id}`;
    if(!v||v.soldOut||seen.has(key)||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>10){
      return json(res,400,{error:'Um dos itens ou volumes não está disponível.'});
    }
    seen.add(key);
    items.push({id:p.id,name:p.name,variant:v.label,quantity:line.quantity,priceCents:v.priceCents});
  }
  const payload=JSON.stringify({name,email,items,status:'aguardando-cotacao'});
  const id=`BOP-${randomBytes(6).toString('hex').toUpperCase()}`;
  insert.run(id,key,new Date().toISOString(),payload);
  const saved=lookup.get(key);
  if(saved.payload!==payload)return json(res,409,{error:'O pedido mudou. Revise a sacola e envie novamente.'});
  return json(res,201,{id:saved.id,status:'aguardando-cotacao'});
}

function staticFile(req,res,pathname,lang) {
  const route=pathname==='/'||/^\/(decantes|dupes|nichos|faq|privacidade|termos|checkout\/(retorno|cancelado)|perfume\/[a-z0-9-]+|perfil-olfativo(?:\/[a-z0-9-]+)?)\/?$/.test(pathname);
  const adminPage=/^\/admin(?:\/produtos\/[a-z0-9-]+)?\/?$/.test(pathname);
  const asset=/^\/assets\/[a-z0-9-]+\.(webp|png|woff2|mp4|vtt)$/.test(pathname);
  const upload=/^\/uploads\/([a-f0-9]{16}\.(?:webp|png|jpg))$/.exec(pathname);
  if(pathname.startsWith('/checkout/') && !stripe)return json(res,404,{error:'Página não encontrada.'});
  if(!route&&!adminPage&&!asset&&!upload&&!publicFiles.has(pathname))return json(res,404,{error:'Página não encontrada.'});
  const root=upload?uploadRoot:publicDir;
  const staticPath=upload?.[1] ?? (route?'index.html':adminPage?'admin/index.html':'.'+pathname);
  let file,info;
  try {
    file=realpathSync(resolve(root,staticPath));
    info=statSync(file);
  } catch {return json(res,404,{error:'Página não encontrada.'});}
  if(!file.startsWith(root+sep)||!info.isFile())return json(res,404,{error:'Página não encontrada.'});
  const extension=extname(upload?staticPath:file),type=mime[extension];
  if(!type)return json(res,404,{error:'Página não encontrada.'});
  if(type.startsWith('text/') && extension!=='.vtt'){
    if(adminPage)res.setHeader('X-Robots-Tag','noindex, nofollow');
    const cache=adminPage?'no-store':'no-cache';
    const head=route?pageHead(pathname,lang):null;
    const cacheKey=head?head.path+'|'+lang:file;
    const cached=textFiles.get(cacheKey),version=`${info.mtimeMs}/${info.size}`;
    if(cached?.version===version)return replyBuffer(req,res,cached.prepared,cache,head?.status);
    let body=readFileSync(file);
    if(route && preview)body=body.toString('utf8').replace('<html lang="pt-BR">','<html lang="pt-BR" data-preview="true">');
    // The banner comes with the HTML: inserted after the catalog loads, it pushed the page down (CLS).
    if(route && (preview||stripe))body=body.toString('utf8').replace('</header>',()=>'</header>\n  '+modeBanner(lang));
    if(head?.path==='/')body=body.toString('utf8').replace('</head>',heroPreloads+'\n</head>');
    if(head)body=withHead(body.toString('utf8'),head,lang);
    const prepared=prepare(body,type);
    textFiles.set(cacheKey,{version,prepared});
    return replyBuffer(req,res,prepared,cache,head?.status);
  }
  const {size,mtimeMs}=info, tag=`"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}"`;
  const cache=upload?'public, max-age=31536000, immutable':asset?'public, max-age=86400':'no-cache';
  const headers={'Content-Type':type,'Accept-Ranges':'bytes','Cache-Control':cache,'ETag':tag};
  const range=req.headers['if-range']&&req.headers['if-range']!==tag?null:req.headers.range;
  if(!range && req.headers['if-none-match']?.split(',').some(v=>v.trim().replace(/^W\//,'')===tag||v.trim()==='*')){
    res.writeHead(304,headers);return res.end();
  }
  let start=0,end=size-1;
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(match&&(match[1]||match[2])){
      start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
      end=match[1]&&match[2]?Math.min(end,Number(match[2])):end;
    }
    if(!match||(!match[1]&&!match[2])||start>end||start>=size){
      res.writeHead(416,{...headers,'Content-Range':`bytes */${size}`});return res.end();
    }
    headers['Content-Range']=`bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length']=end-start+1;
  res.writeHead(range?206:200,headers);
  if(req.method==='HEAD'||size===0)return res.end();
  const stream=createReadStream(file,{start,end});
  res.on('close',()=>stream.destroy());
  stream.on('error',()=>res.destroy()).pipe(res);
}

const server = createServer({
  requestTimeout:15_000, headersTimeout:10_000, connectionsCheckingInterval:1000, maxHeaderSize:8_192,
},async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  if(previewHost && req.headers.host===previewHost && req.headers['x-forwarded-proto']==='https'){
    res.setHeader('Strict-Transport-Security','max-age=31536000');
  }
  if(preview)res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  const formPolicy=preview?"'none'":"'self'";
  res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action ${formPolicy}`);
  try {
    const url=new URL(req.url,'http://localhost');
    const pathname=decodeURIComponent(url.pathname);
    if (pathname === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
      return json(res,200,{status:'ok'});
    }
    if (previewHost && req.headers.host === 'www.' + previewHost) {
      res.writeHead(301, {Location: 'https://' + previewHost + req.url});
      return res.end();
    }
    if (deployed && previewHost && req.headers.host !== previewHost) {
      return json(res,421,{error:'Use o endereço configurado da loja.'});
    }
    if(!preview && ![`127.0.0.1:${req.socket.localPort}`,`localhost:${req.socket.localPort}`].includes(req.headers.host)){
      return json(res,421,{error:'Use o endereço local da loja.'});
    }
    if (pathname.startsWith('/admin/api/')) return await admin.api(req, res, pathname, url);
    if (pathname.startsWith('/api/stripe/')) {
      if (!stripe) return json(res,404,{error:'Página não encontrada.'});
      if (pathname === '/api/stripe/checkout' && req.method === 'POST') {
        return await stripe.create(req,res,'http://'+req.headers.host,json,readJsonBody);
      }
      if (pathname === '/api/stripe/webhook' && req.method === 'POST') {
        return await stripe.webhook(req,res,json,readJsonBody);
      }
      if (pathname === '/api/stripe/status' && req.method === 'GET') {
        const status=stripe.status(url.searchParams.get('pedido'));
        return status ? json(res,200,{status}) : json(res,404,{error:'Pedido não encontrado.'});
      }
      return json(res,404,{error:'Página não encontrada.'});
    }
    if(pathname==='/api/catalog'&&(req.method==='GET'||req.method==='HEAD'))return replyBuffer(req,res,current().prepared,'no-cache');
    if(pathname==='/api/requests'&&req.method==='POST'){
      if(preview||stripe)return json(res,403,{error:'Este ambiente permite apenas simular um pedido.'});
      return await order(req,res);
    }
    if(pathname==='/robots.txt'&&(req.method==='GET'||req.method==='HEAD'))return replyBuffer(req,res,robots,'public, max-age=3600');
    if(req.method==='GET'||req.method==='HEAD')return staticFile(req,res,pathname,url.searchParams.get('lang')==='en'?'en':'pt');
    return json(res,405,{error:'Método não permitido.'});
  } catch(error){
    if(!res.headersSent)json(res,error instanceof URIError?400:500,{error:'Não foi possível concluir a ação.'});
    else res.end();
  }
});
current();
server.listen(port,bindHost,()=>{
  console.log(`Best of Perfumary · http://${bindHost}:${server.address().port}`);
});

function shutDown() {
  const gracePeriod = setTimeout(()=>server.closeAllConnections(),8000);
  gracePeriod.unref();
  server.close(()=>{
    clearTimeout(gracePeriod);
    stripe?.close();
    db?.close();
    store.close();
  });
}
process.once('SIGTERM',shutDown);
process.once('SIGINT',shutDown);
