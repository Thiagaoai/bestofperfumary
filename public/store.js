import { translate, translateFamily } from './i18n.js';
import { createScentGuide, scentPath } from './scent-guide.js';
import { createImpressions } from './fragrance-impressions.js';
import { clearShopStorage, policyMarkup, policyTitle } from './store-policies.js';
import { collection, productTitle } from './collections.js';

const main = document.querySelector('main');
const drawer = document.querySelector('#drawer');
const searchDialog = document.querySelector('#search-dialog');
const videoDialog = document.querySelector('#video-dialog');
const toast = document.querySelector('#toast');
const dupeSections = ['Yusuf Bhai','Árabes','Brasil'];
const axes = [
  ['woody','Amadeirado'], ['amber','Ambarado'], ['floral','Floral'], ['spice','Especiado'],
  ['fruit','Frutado'], ['velvet','Aveludado'], ['citrus','Cítrico'], ['sweet','Doce'],
];
let lang = document.documentElement.lang === 'en' ? 'en' : 'pt';
const t = text => translate(lang,text);
const tr = (pt,en) => lang === 'en' ? en : pt;
const family = text => translateFamily(lang,text);
const locale = () => tr('pt-BR','en-US');
const html = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const price = cents => Number.isInteger(cents) ? new Intl.NumberFormat(locale(),{style:'currency',currency:'BRL'}).format(cents/100) : t('Sob consulta');
let products = [], sources = {}, productMap = new Map(), cart = [], filters = defaultFilters(), routeKey = '';
let stripeTest, stripeAttempt;
let toastTimer, requestKey, submitting = false, preview = document.documentElement.dataset.preview==='true';
function defaultFilters() { return { text:'', group:'Todos', brand:'', sort:'selection' }; }
function href(product) { return '/perfume/' + encodeURIComponent(product.id); }
const impressions=createImpressions({tr,t,html});
const scentGuide=createScentGuide({products:()=>products,t,tr,html,art,href,main,render,radar});
function activeCategory() {
  const slug = location.pathname.split('/')[1];
  return Object.hasOwn(collection,slug) ? slug : null;
}
function keyFor(productId, variant) { return productId + ':' + variant; }
function searchMatches(p, text) {
  const notes = [...(p.profile?.top??[]),...(p.profile?.heart??[]),...(p.profile?.base??[])];
  return normalize([p.name,p.brand,p.group,t(p.group),p.reference,p.comparison?.name,p.family,family(p.family),...notes,...notes.map(t)].join(' ')).includes(normalize(text));
}
function closeMarkup() { return `<button type="button" class="close-button" data-close aria-label="${t('Fechar')}">×</button>`; }

function art(p) {
  const image = p.image;
  const placeholder = {decantes:'/assets/decant-art.webp',dupes:'/assets/dupe-art.webp',nichos:'/assets/niche-art.webp'};
  const imageUrl = image ?? placeholder[p.category];
  const alt = image ? (p.sharedBottle ? t('Frasco padrão da linha') + ' Yusuf Bhai' : tr('Frasco de ','Bottle of ') + p.name) : '';
  const modifier = p.imageContain ? 'data-portrait' : 'data-photo';
  return `<div class="product-art" data-group="${html(p.group)}">
    <img src="${html(imageUrl)}" loading="lazy" ${modifier}${image?' data-bottle':''} alt="${html(alt)}" width="480" height="420">
    ${!image ? `<small class="illustration-note">${t('Imagem editorial')}</small>` : ''}
  </div>`;
}
function card(p) {
  const detail = href(p);
  const subtitle = p.family ? family(p.family) : p.reference ? tr('Inspirado em ','Inspired by ') + p.reference : t(p.group);
  const available = p.variants.some(v=>!v.soldOut);
  return `<article class="card">
    <a class="card-image-link" href="${detail}" data-route aria-label="${tr('Ver ','View ')}${html(p.name)}">${art(p)}</a>
    <div class="card-body">
      <span class="brand-label">${html(p.brand)}</span>
      <h3><a href="${detail}" data-route>${html(p.name)}</a></h3>
      <p>${html(subtitle)}</p>
      ${p.orderOnly ? `<span class="order-badge">${t('Sob encomenda')}</span>` : ''}
      <div class="card-bottom">
        <a href="${detail}" data-route>${t('Ver fragrância')} <span aria-hidden="true">↗</span></a>
        ${available ? `<button type="button" class="small-add" data-add="${html(p.id)}" aria-label="${tr('Adicionar ','Add ')}${html(p.name)}${tr(' à sacola',' to bag')}">+</button>` : ''}
      </div>
    </div>
  </article>`;
}

function home() {
  const shortlist = ['yb-promise','aventus','blue-talisman-extrait','yb-imagination'].map(id=>productMap.get(id)).filter(Boolean);
  return `<section class="hero" aria-labelledby="hero-title">
    <picture><source media="(max-width: 480px)" srcset="/assets/hero-mobile.webp"><img class="hero-image" src="/assets/hero.webp" alt="" fetchpriority="high" width="1600" height="900"></picture>
    <div class="wrap hero-content">
      <h1 id="hero-title">${t('Perfume se escolhe')}<br><em>${t('na pele.')}</em></h1>
      <p>${t('Leve o decante, use por alguns dias e guarde o frasco para o perfume que não sair da sua cabeça.')}</p>
      <div class="actions">
        <a class="button gold" href="/decantes" data-route>${t('Explorar decantes')} <span aria-hidden="true">↗</span></a>
        <button class="button" type="button" data-video><span class="play-icon" aria-hidden="true">▶</span> ${t('Ver o filme YB Promise')}</button>
      </div>
    </div>
  </section>
  <div class="collection-strip"><nav class="wrap collection-grid" aria-label="${t('Explore as coleções')}">
    ${Object.entries(collection).map(([key,c])=>`<a class="collection-link" data-route href="/${key}"><span class="collection-name">${t(c.title)}</span><small>${t(c.short)}</small><span class="arrow" aria-hidden="true">↗</span></a>`).join('')}
  </nav></div>
  <section class="wrap scent-entry" aria-labelledby="scent-entry-title">
    <div><h2 id="scent-entry-title">${tr('Qual perfume <em>testar</em> primeiro?','Which fragrance should you <em>try</em> first?')}</h2></div>
    <a href="${scentPath}" class="button gold" data-route>${tr('Fazer o teste olfativo','Take the scent quiz')} <span aria-hidden="true">↗</span></a>
  </section>
  <section class="wrap section">
    <div class="section-heading"><div><h2>${tr('Perfumes que valem a <em>prova</em>','Fragrances worth <em>trying</em>')}</h2></div><a class="inline-link" data-route href="/decantes">${t('Ver a coleção de decantes')}</a></div>
    <div class="product-grid featured-grid">${shortlist.map(card).join('')}</div>
  </section>
  <section class="wrap film-section" aria-labelledby="film-title">
    <button type="button" class="film-cover" data-video aria-label="${tr('Reproduzir o filme YB Promise, 20 segundos','Play the 20-second YB Promise film')}"><span class="play-icon" aria-hidden="true">▶</span></button>
    <div class="film-copy"><h2 id="film-title">YB <em>Promise</em></h2>
      <p>${t('Não espere um floral leve. A saída corta com maçã, pimenta-rosa e alecrim; depois, duas rosas e cravo assentam sobre patchouli, lábdano e cipriol.')}</p>
      <ul class="feature-tags"><li>${t('Amadeirado')}</li><li>${t('Floral')}</li><li>${t('Ambarado')}</li></ul>
      <div class="actions"><a class="button gold" href="/perfume/yb-promise" data-route>${t('Conhecer YB Promise')}</a></div>
    </div>
  </section>`;
}

function matchesCollection(product, group) {
  return group==='Todos' || product.group===group || product.brand===group;
}

function brandOptions(entries) {
  const brands=[...new Set(entries.map(p=>p.brand))].sort((a,b)=>a.localeCompare(b,locale()));
  return `<option value="">${tr('Todas as marcas','All houses')}</option>
    ${brands.map(brand=>`<option value="${html(brand)}" ${filters.brand===brand?'selected':''}>${html(brand)}</option>`).join('')}`;
}

function catalog(category) {
  const c=collection[category], entries=products.filter(p=>p.category===category);
  const grouped=category==='dupes';
  const groups=['Todos',...new Set([...(grouped?dupeSections:[]),...entries.map(p=>p.group)])];
  const brandEntries=grouped ? entries.filter(p=>matchesCollection(p,filters.group)) : entries;
  return `<section class="catalog-banner"><div class="wrap">
    <h1>${t(c.title)}</h1><p>${t(c.description)}</p>
  </div></section>
  <section class="wrap catalog-content" aria-label="${tr('Catálogo de ','Browse ')}${t(c.title)}">
    <div class="catalog-tools">
      <label class="search-field"><input class="field" type="search" id="catalog-search" aria-label="${t('Buscar perfume, marca ou nota')}" placeholder="${t('Buscar perfume, marca ou nota')}" value="${html(filters.text)}"></label>
      ${groups.length > 2 ? `<div class="filters" aria-label="${t('Filtrar por coleção')}">${groups.map(group=>`<button type="button" data-filter="${html(group)}" aria-pressed="${filters.group===group}">${html(t(group))}</button>`).join('')}</div>` : ''}
      ${entries.length ? `<select class="field sort-control" id="catalog-brand" aria-label="${tr('Filtrar por marca','Filter by house')}">
        ${brandOptions(brandEntries)}
      </select>` : ''}
      <select class="field sort-control" id="catalog-sort" aria-label="${t('Ordenar fragrâncias')}">
        <option value="selection">${t('Seleção')}</option>
        <option value="name" ${filters.sort==='name'?'selected':''}>${t('Nome A–Z')}</option>
        <option value="brand" ${filters.sort==='brand'?'selected':''}>${t('Marca A–Z')}</option>
      </select>
    </div>
    <div role="status"><h2 id="catalog-count" class="catalog-description"></h2></div>
    <div id="catalog-grid" class="${grouped?'catalog-shelves':'product-grid'}"></div>
  </section>`;
}

function dupeShelves(results) {
  const shelves=new Map(dupeSections.map(group=>[group,[]]));
  for (const product of results) {
    const group=product.brand==='Yusuf Bhai'?'Yusuf Bhai':product.group;
    if (!shelves.has(group)) shelves.set(group,[]);
    shelves.get(group).push(product);
  }
  return [...shelves.entries()].filter(([,items])=>items.length).map(([group,items],index)=>`
    <section class="catalog-shelf" aria-labelledby="dupe-shelf-${index}">
      <h2 id="dupe-shelf-${index}">${html(t(group))}</h2>
      <div class="product-grid">${items.map(card).join('')}</div>
    </section>`).join('');
}

function fillCatalog() {
  const category=activeCategory(), grid=document.querySelector('#catalog-grid');
  if (!grid || !category) return;
  const results=products.filter(p=>p.category===category && matchesCollection(p,filters.group) && (!filters.brand||p.brand===filters.brand) && searchMatches(p,filters.text));
  if (filters.sort!=='selection') results.sort((a,b)=>a[filters.sort].localeCompare(b[filters.sort],locale()) || a.name.localeCompare(b.name,locale()));
  document.querySelector('#catalog-count').textContent = results.length + (results.length===1?tr(' fragrância',' fragrance'):tr(' fragrâncias',' fragrances'));
  if (!results.length) {
    grid.innerHTML=`<p class="empty">${t('Nenhuma fragrância encontrada. Tente outra busca ou escolha outro filtro.')}</p>`;
  } else {
    grid.innerHTML=category==='dupes' ? dupeShelves(results) : results.map(card).join('');
  }
  for(const button of document.querySelectorAll('[data-filter]')) button.setAttribute('aria-pressed',String(button.dataset.filter===filters.group));
}
function radar(profile,title=t('Roda olfativa')) {
  const read=key=>Math.max(0,Math.min(100,Number(profile.strengths?.[key])||0));
  const point=(i, r)=>[180+Math.sin(i*Math.PI/4)*r,160-Math.cos(i*Math.PI/4)*r];
  const xy=(i,r)=>point(i,r).map(x=>x.toFixed(1)).join(',');
  const scatter=axes.map(([key],i)=>xy(i,97*read(key)/100)).join(' ');
  return `<div class="radar-wrap"><svg class="radar" viewBox="-16 0 392 320" role="img" aria-label="${title}. ${axes.map(([k,l])=>t(l)+' '+read(k)).join(', ')}">
    ${[24,48,73,97].map(r=>`<circle cx="180" cy="160" r="${r}" fill="none" stroke="#5c4b39" stroke-opacity=".62"/>`).join('')}
    ${axes.map(([,label],i)=>{const [x,y]=point(i,122), [x2,y2]=point(i,97);return `<line x1="180" y1="160" x2="${x2}" y2="${y2}" stroke="#645341" stroke-opacity=".7"/><text x="${x}" y="${y+4}" text-anchor="${i===2?'start':i===6?'end':'middle'}">${t(label)}</text>`;}).join('')}
    <polygon points="${scatter}" fill="#c39159" fill-opacity=".34" stroke="#e5bf89" stroke-width="2"/>
    ${axes.map(([key,label],i)=>{const [x,y]=point(i,97*read(key)/100);return `<circle cx="${x}" cy="${y}" r="3.2" fill="#f7d9a7"><title>${t(label)} ${read(key)}/100</title></circle>`;}).join('')}
  </svg></div>`;
}
function profileMarkup(p) {
  const d=p.profile;
  const compare=`<a class="button" href="${scentPath}/${html(p.id)}" data-route>${tr('Combina comigo?','Does it suit me?')} <span aria-hidden="true">↗</span></a>`;
  if(!d) return `<section class="wrap profile-section"><h2>${t('Notas em verificação')}</h2>
    <p>${p.family ? tr('Perfil preliminar da curadoria · ','Preliminary scent profile · ')+html(family(p.family))+'. ' : ''}${t('A pirâmide e os gráficos aparecem após a revisão das notas desta fragrância.')}</p>${compare}</section>`;
  const order=[['top','Saída'],['heart','Coração'],['base','Fundo']];
  const sorted=[...axes].sort((a,b)=>(d.strengths?.[b[0]]??0)-(d.strengths?.[a[0]]??0));
  return `<section class="wrap profile-section" id="perfil"><h2>${t('Por dentro da fragrância')}</h2>
    <p>${t('As camadas da fragrância e a intensidade percebida de seus acordes.')}</p>
    ${d.referenceName?`<aside class="profile-reference"><strong>${t('Perfil da fragrância de referência')}</strong>
      <p>${html(d.referenceName)} · ${t('Este perfil descreve o perfume de referência da inspiração.')}</p></aside>`:''}
    <ul class="feature-tags profile-tags" aria-label="${t('Acordes predominantes')}">${sorted.slice(0,3).map(([,label])=>`<li>${t(label)}</li>`).join('')}</ul>
    ${compare}
    <div class="profile-grid">
      <div class="profile-panel"><h3>${t('Pirâmide olfativa')}</h3>${order.map(([key,label])=>`<div class="note-tier"><strong>${t(label)}</strong><small>${(d[key]??[]).map(note=>html(t(note))).join(' · ')||t('Em revisão')}</small></div>`).join('')}</div>
      <div class="profile-panel"><h3>${t('Roda olfativa')}</h3>${radar(d)}</div>
      <div class="profile-panel"><h3>${t('Acordes predominantes')}</h3><div class="bars">${sorted.map(([k,label])=>{const n=Math.max(0,Math.min(100,Number(d.strengths?.[k])||0));return `<div class="bar-row"><span>${t(label)}</span><progress class="bar-rail" value="${n}" max="100" aria-label="${t(label)}"></progress><span>${n}/100</span></div>`;}).join('')}</div></div>
      <div class="profile-panel"><h3>${t('Como ler')}</h3><p class="muted">${html(t(d.label ?? 'Notas selecionadas da ficha da marca.'))} ${t('Os gráficos mostram a leitura editorial de intensidade e textura em uma escala de 0 a 100.')}</p>
      ${d.url ? `<p class="source-line"><a href="${html(d.url)}" target="_blank" rel="noopener noreferrer">${t('Consultar fonte das notas ↗')}</a></p>` : ''}</div>
    </div>
    ${impressions.markup(p)}
  </section>`;
}
function product(p) {
  const c=collection[p.category];
  const available=p.variants.find(v=>!v.soldOut);
  return `<div class="wrap"><div class="breadcrumb"><a href="/" data-route>${t('Início')}</a> / <a href="/${p.category}" data-route>${t(c.title)}</a> / ${html(p.name)}</div>
    <section class="product-top">
      ${art(p)}
      <div class="product-copy"><p class="brand-label">${html(p.brand)}</p>
        <h1>${html(p.name)}</h1>
        ${p.reference ? `<p>${tr('Inspirado em','Inspired by')} ${html(p.reference)}.</p>` : ''}
        ${p.comparison ? `<p class="availability">${tr('Comparação olfativa editorial','Editorial scent comparison')} · <a class="inline-link" href="${html(p.comparison.url)}" target="_blank" rel="noopener noreferrer">${html(p.comparison.name)}</a></p>` : ''}
        ${p.concentration||p.family ? `<p>${[p.concentration,p.family?family(p.family):null].filter(Boolean).map(html).join(' · ')}</p>` : ''}
        ${p.communityPosition ? `<p>#${p.communityPosition} · ${tr('votação de nicho de 2025','2025 niche community vote')}</p>` : ''}
        ${p.category==='decantes' ? `<p class="availability">${tr('O decante é uma amostra em atomizador separado.','A decant is a sample in a separate atomizer.')}</p>` : ''}
        ${p.orderOnly ? `<p class="order-note"><span class="order-badge">${t('Sob encomenda')}</span> ${t('Confirme preço e prazo ao enviar a solicitação.')}</p>` : ''}
        <p class="price" id="variant-price">${available ? price(available.priceCents) : t('Esgotado')}</p>
        <fieldset><legend>${t('Formato')}</legend>${p.variants.map(v=>{
          const state=v.soldOut ? 'disabled' : v===available ? 'checked' : '';
          const label=t(v.label)+(v.soldOut ? ' · '+t('Esgotado') : '');
          return `<label class="variant-control"><input type="radio" name="variant" value="${html(v.id)}" ${state}>${html(label)}</label>`;
        }).join('')}</fieldset>
        <div class="actions"><button class="button gold" type="button" data-add="${html(p.id)}" data-detail ${available ? '' : 'disabled'}>${t('Adicionar à sacola')}</button>${p.video?`<button type="button" class="button" data-video="${html(p.id)}">${t('Ver o filme')}</button>`:''}
        ${p.counterpartId?`<a class="button" href="/perfume/${html(p.counterpartId)}" data-route>${p.category==='decantes' ? t(p.group==='Nicho'?'Ver frasco sob encomenda':'Ver frasco') : t('Ver decantes')}</a>`:''}</div>
        <p class="source-line"><a href="${html(p.source.url)}" target="_blank" rel="noopener noreferrer">${html(t(p.source.name))} ↗</a>
        ${p.imageSource ? ` · <a href="${html(p.imageSource)}" target="_blank" rel="noopener noreferrer">${tr('Fonte da foto','Photo source')} ↗</a>` : ''}</p>
        ${p.reference ? `<p class="availability">${t('As marcas de referência são citadas para comparação olfativa. A casa do produto está indicada acima.')}</p>` : ''}
        ${p.profile ? `<p><a href="#perfil" class="inline-link">${t('Ver pirâmide e acordes')} ↓</a></p>` : ''}
      </div>
    </section></div>${profileMarkup(p)}`;
}

function updateThemeControl() {
  const light=document.documentElement.dataset.theme==='light';
  const label=t(light?'Modo escuro':'Modo claro');
  const button=document.querySelector('[data-theme-toggle]');
  button.setAttribute('aria-label',label);
  button.title=label;
  document.querySelector('meta[name=theme-color]').content=light?'#f8f2e8':'#11100e';
}
function setTheme(theme) {
  document.documentElement.dataset.theme=theme;
  try { localStorage.setItem('bop-theme',theme); } catch {}
  updateThemeControl();
}
function localizeHeader() {
  document.documentElement.lang=locale();
  document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=t(el.dataset.i18n);});
  document.querySelectorAll('[data-i18n-label]').forEach(el=>el.setAttribute('aria-label',t(el.dataset.i18nLabel)));
  document.querySelectorAll('[data-lang]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.lang===lang)));
  const banner=document.querySelector('.preview-banner');
  if (banner) banner.textContent=banner.dataset.mode==='stripe'?tr('Stripe em modo teste · sem cobrança real','Stripe test mode · no real charges'):t('Prévia da loja · pedidos de demonstração');
  updateThemeControl();
}
function setLanguage(next) {
  if ((next!=='pt' && next!=='en') || lang===next) return;
  const variant=document.querySelector('[name=variant]:checked')?.value;
  lang=next;
  try { localStorage.setItem('bop-lang',next); } catch {}
  const url=new URL(location.href);
  url.searchParams.set('lang',next);
  history.replaceState(null,'',url);
  localizeHeader();
  updateCart();
  if (products.length || policyTitle(location.pathname.split('/')[1],lang)) render();
  else if (main.querySelector('[data-retry]')) renderCatalogError();
  if (variant) {
    const input=[...document.querySelectorAll('[name=variant]')].find(el=>el.value===variant);
    if (input) {input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));}
  }
}
localizeHeader();

function render() {
  const [_,section,id]=location.pathname.split('/');
  const category=activeCategory();
  const p=section==='perfume' ? productMap.get(id) : null;
  for (const link of document.querySelectorAll('.main-nav a')) {
    if (link.getAttribute('href')==='/'+(category??p?.category)) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const isScentGuide=section==='perfil-olfativo';
  const infoTitle=policyTitle(section,lang);
  const checkoutPage = stripeTest && section==='checkout';
  const pageTitle=p?productTitle(p,lang):(category?t(collection[category].title):isScentGuide?tr('Perfil olfativo','Scent profile'):section==='perfume'?t('Fragrância não encontrada'):infoTitle);
  document.title = pageTitle ? pageTitle+' · Best of Perfumary' : tr('Best of Perfumary · Decantes, Dupes e Nichos','Best of Perfumary · Decants, Dupes & Niche');
  if (checkoutPage) renderStripeReturn(id);
  else if (p) main.innerHTML=product(p);
  else if (infoTitle) {
    main.innerHTML=policyMarkup(section,{lang,preview,stripeTest:Boolean(stripeTest)});
    if (section==='privacidade' && location.hash==='#dados-limpos') {
      const status=main.querySelector('.policy-status');
      status.hidden=false;status.textContent=t('Os dados foram limpos neste navegador.');
    }
  }
  else if (!products.length) renderCatalogError();
  else if (isScentGuide) main.innerHTML=scentGuide.page(id);
  else if (category) {main.innerHTML=catalog(category);fillCatalog();}
  else if (!section) main.innerHTML=home();
  else main.innerHTML=`<section class="wrap section"><h1>${t('Fragrância não encontrada')}</h1><div class="actions"><a href="/decantes" class="button gold" data-route>${t('Voltar ao catálogo')}</a></div></section>`;
}
function navigate(path) {
  if (path !== location.pathname) history.pushState(null,'',path+(lang==='en'?'?lang=en':'?lang=pt'));
  if (routeKey !== location.pathname) filters=defaultFilters();
  routeKey=location.pathname;
  document.querySelectorAll('dialog[open]').forEach(el=>el.close());
  render();
  main.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
}
function renderCatalogError() {
  main.innerHTML=`<section class="wrap section"><h1>${t('Catálogo indisponível')}</h1><p class="muted">${t('Recarregue a página para tentar novamente.')}</p><div class="actions"><button type="button" class="button gold" data-retry>${t('Tentar novamente')}</button></div></section>`;
}
function flash(text) {
  clearTimeout(toastTimer); toast.textContent=text;toast.hidden=false;
  toastTimer=setTimeout(()=>{toast.hidden=true;},3000);
}
function show(dialog) { if (!dialog.open) dialog.showModal(); }
function updateCart() {
  try {
    if(cart.length) localStorage.setItem('bop-cart-v1',JSON.stringify(cart));
    else localStorage.removeItem('bop-cart-v1');
  } catch {}
  const count=cart.reduce((sum,line)=>sum+line.quantity,0);
  document.querySelector('#bag-count').textContent=count;
  document.querySelector('.bag-button').setAttribute('aria-label', t('Abrir sacola')+' · '+count+(count===1?' item':tr(' itens',' items')));
}
function add(id, variant) {
  if (submitting) return;
  const p=productMap.get(id);
  const v=p?.variants.find(v=>v.id===variant)??p?.variants.find(v=>!v.soldOut);
  if (!v || v.soldOut) return;
  const line=cart.find(l=>l.id===id && l.variant===v.id);
  if(line?.quantity===10) {flash(t('Limite de 10 unidades por formato.'));return;}
  if(line) line.quantity++;
  else {
    if(cart.length===45){flash(t('Sua sacola atingiu 45 itens diferentes.'));return;}
    cart.push({id,variant:v.id,quantity:1});
  }
  requestKey=null;
  updateCart();flash(p.name+tr(' adicionado à sacola.',' added to your bag.'));
}
function renderStripeReturn(page) {
  const order=new URLSearchParams(location.search).get('pedido');
  const cancelled=page==='cancelado';
  const title=cancelled?tr('Teste interrompido','Test checkout cancelled'):tr('Pagamento de teste','Test payment');
  document.title=title+' · Best of Perfumary';
  main.innerHTML=`<section class="wrap section"><h1>${title}</h1>
    <p class="cart-message" role="status">${cancelled?tr('Sua sacola continua salva. Nenhum pedido será enviado.', 'Your bag is still saved. No order will be shipped.'):tr('Consultando a confirmação da Stripe…','Checking for Stripe confirmation…')}</p>
    <div class="actions">
      <button type="button" class="button" data-cart>${tr('Abrir sacola','Open bag')}</button>
      ${cancelled?'':`<button type="button" class="button" data-retry>${tr('Verificar novamente','Check again')}</button>`}
    </div></section>`;
  if(cancelled)return;
  const status=main.querySelector('[role=status]');
  const unknown=tr('Não foi possível consultar este teste.','This test could not be found.');
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(order??'')) {
    status.textContent=unknown;return;
  }
  fetch('/api/stripe/status?pedido='+encodeURIComponent(order))
    .then(async response=>response.ok?(await response.json()).status:null)
    .then(value=>{
      const messages={
        paid:tr('A Stripe confirmou o pagamento de teste. Nenhum valor real foi cobrado.','Stripe confirmed the test payment. No real funds were charged.'),
        pending:tr('Aguardando a confirmação da Stripe. Você pode verificar novamente.','Waiting for Stripe confirmation. You can check again.'),
        expired:tr('A sessão de teste expirou.','The test session expired.'),
        failed:tr('O Pix de teste não foi concluído. Sua sacola continua salva.','The test Pix payment did not go through. Your bag is still saved.'),
      };
      status.textContent=Object.hasOwn(messages,value)?messages[value]:unknown;
      if (value==='paid') {
        cart=[];stripeAttempt=null;updateCart();
        try { sessionStorage.removeItem('bop-stripe-test-attempt'); } catch {}
      }
    }).catch(()=>{status.textContent=unknown;});
}

// Same rule as the server: priced, at least R$ 1, not made to order, not sold out.
function stripeCartPrice(line) {
  const p=productMap.get(line.id), v=p?.variants.find(v=>v.id===line.variant);
  return stripeTest && v && !p.orderOnly && !v.soldOut && v.priceCents>=100 ? v.priceCents : undefined;
}

async function startStripeTest(button) {
  if (submitting || !stripeTest || !cart.length || !cart.every(line=>Number.isInteger(stripeCartPrice(line)))) return;
  const status=drawer.querySelector('[data-stripe-status]');
  const fingerprint=JSON.stringify(cart.map(({id,variant,quantity})=>[id,variant,quantity]).sort());
  try {
    stripeAttempt??=JSON.parse(sessionStorage.getItem('bop-stripe-test-attempt')??'null');
  } catch {}
  if (stripeAttempt?.fingerprint!==fingerprint) {
    stripeAttempt={fingerprint,id:crypto.randomUUID()};
    try { sessionStorage.setItem('bop-stripe-test-attempt',JSON.stringify(stripeAttempt)); } catch {}
  }
  submitting=true;button.disabled=true;status.textContent=tr('Abrindo Stripe…','Opening Stripe…');
  try {
    const response=await fetch('/api/stripe/checkout',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({attempt:stripeAttempt.id,items:cart,lang}),
    });
    const result=await response.json();
    if (response.ok) {
      const url=new URL(result.url);
      if(url.origin!=='https://checkout.stripe.com' || !/^\/[a-z]\/pay\/cs_test_/.test(url.pathname)) throw Error();
      location.assign(url.href);
      return;
    }
    if (result.error==='settled' && /^[a-f0-9-]{36}$/.test(result.order??'')) {
      location.assign('/checkout/retorno?lang='+lang+'&pedido='+encodeURIComponent(result.order));
      return;
    }
    if (result.error==='expired') {
      stripeAttempt=null;
      try { sessionStorage.removeItem('bop-stripe-test-attempt'); } catch {}
      status.textContent=tr('A sessão expirou. Tente novamente.','The session expired. Please try again.');
    } else if (response.status===429) {
      status.textContent=tr('Aguarde um minuto para tentar novamente.','Wait one minute before trying again.');
    } else {
      throw Error();
    }
  } catch {
    status.textContent=tr('Não foi possível abrir o pagamento de teste. Tente novamente.','The test checkout could not open. Please try again.');
  } finally {
    submitting=false;button.disabled=false;
  }
}

function renderCart(contact={}) {
  const total=cart.reduce((s,l)=>s+l.quantity,0);
  const priced=cart.length && cart.every(l=>Number.isInteger(productMap.get(l.id).variants.find(v=>v.id===l.variant).priceCents));
  const testEligible=Boolean(stripeTest && cart.length && cart.every(line=>Number.isInteger(stripeCartPrice(line))));
  const testSubtotal=testEligible ? cart.reduce((sum,line)=>sum+line.quantity*stripeCartPrice(line),0) : null;
  const subtotal=priced ? cart.reduce((sum,l)=>sum+l.quantity*productMap.get(l.id).variants.find(v=>v.id===l.variant).priceCents,0) : null;
  drawer.innerHTML=`<div class="dialog-head"><h2 id="drawer-title">${t('Sua sacola')}</h2>${closeMarkup()}</div>
    ${cart.length ? `<ul class="cart-items">${cart.map(line=>{
      const p=productMap.get(line.id), v=p.variants.find(v=>v.id===line.variant), key=html(keyFor(line.id,line.variant));
      return `<li><div class="cart-line"><div><a href="${href(p)}" data-route>${html(p.name)}</a><small>${html(t(v.label))} · ${price(v.priceCents)}${p.orderOnly?' · '+t('Sob encomenda'):''}</small></div>
      <div class="qty-controls"><button type="button" data-qty="-1" data-line="${key}" aria-label="${t('Diminuir quantidade de')} ${html(p.name)}">−</button>
      <span>${line.quantity}</span><button type="button" data-qty="1" data-line="${key}" aria-label="${t('Aumentar quantidade de')} ${html(p.name)}">+</button></div></div></li>`;
    }).join('')}</ul>
    <p class="cart-message">${total} ${total===1?tr('unidade','unit'):tr('unidades','units')}.${priced?' Subtotal: '+price(subtotal)+'.':''} ${t('Solicite a confirmação de valores, disponibilidade e entrega da sua seleção.')}</p>
    ${preview ? `<button class="button gold" type="button" data-demo-order>${t('Simular pedido')}</button>` :
      stripeTest ? `<p class="cart-message">${testEligible
        ? tr('Total fictício em BRL: ','Fictitious total in BRL: ')+price(testSubtotal)+'. '+tr('Use apenas dados fictícios na Stripe.','Use only fictitious information on Stripe.')
        : tr('Para pagar na Stripe, todos os itens precisam ter preço e estar disponíveis. Frascos sob encomenda ficam de fora.','To pay with Stripe, every item needs a price and must be available. Made-to-order bottles are not included.')}</p>
      ${testEligible?`<button class="button gold" type="button" data-stripe-test>${tr('Pagar em modo teste na Stripe','Pay in Stripe test mode')}</button><p class="muted" data-stripe-status role="status"></p>`:''}` :
      `<form class="order-form" id="order-form">
      <label>${t('Nome')} <input class="field" name="name" autocomplete="name" value="${html(contact.name)}" required minlength="2" maxlength="100"></label>
      <label>${t('E-mail')} <input class="field" name="email" autocomplete="email" value="${html(contact.email)}" required type="email" maxlength="254"></label>
      <p class="muted">${t('Nome e e-mail ficam no computador que hospeda a versão local, para responder à solicitação.')} <a class="inline-link" href="/privacidade?lang=${lang}" target="_blank" rel="noopener noreferrer">${t('Privacidade')}</a></p>
      <p class="error" role="alert" hidden></p><button class="button gold" type="submit">${t('Solicitar pedido')}</button>
    </form>`}` : `<p class="cart-message">${t('Sua sacola está vazia.')}</p><a href="/decantes" data-route class="button gold">${t('Explorar decantes')}</a>`}`;
}
function adjust(button) {
  if(submitting) return;
  const line=cart.find(l=>keyFor(l.id,l.variant)===button.dataset.line);
  if(!line)return;
  const form=drawer.querySelector('form');
  const contact=form ? Object.fromEntries(new FormData(form)) : {};
  line.quantity=Math.min(10,line.quantity+Number(button.dataset.qty));
  cart=cart.filter(l=>l.quantity>0);
  requestKey=null;updateCart();renderCart(contact);
  const replacement=[...drawer.querySelectorAll('[data-qty]')].find(b=>b.dataset.line===button.dataset.line&&b.dataset.qty===button.dataset.qty);
  (replacement??drawer.querySelector('[data-close]')).focus();
}
function renderSearch() {
  searchDialog.innerHTML=`<div class="dialog-head"><h2 id="search-title">${t('Buscar fragrâncias')}</h2>${closeMarkup()}</div>
    <input class="field" id="global-search" type="search" placeholder="${t('Perfume, marca ou nota')}" aria-label="${t('Buscar no acervo')}">
    <div class="search-results" id="search-results" aria-live="polite"></div>`;
  show(searchDialog);document.querySelector('#global-search').focus();
}
function fillSearch(text) {
  const results=document.querySelector('#search-results');
  if(!results)return;
  if(!text.trim()){results.innerHTML='';return;}
  const matches=products.filter(p=>searchMatches(p,text)).slice(0,12);
  results.innerHTML=matches.length?matches.map(p=>`<a href="${href(p)}" data-route><span>${html(p.name)}</span><span aria-hidden="true">↗</span><small>${html(p.brand)} · ${t(collection[p.category].title)}</small></a>`).join(''):`<p class="muted">${t('Nenhum resultado para essa busca.')}</p>`;
}
function playFilm(id) {
  const p=productMap.get(id || 'yb-promise');
  if (!p?.video) return;
  videoDialog.setAttribute('aria-label',tr('O filme ','The film ')+p.name);
  videoDialog.innerHTML=`<div class="dialog-head"><h2>${html(p.name)}</h2>${closeMarkup()}</div>
    <video controls playsinline preload="metadata" poster="${html(p.video.poster)}" src="${html(p.video.url)}">${p.video.captions ? `<track kind="captions" src="/assets/promise-pt.vtt" srclang="pt-BR" label="Português" ${lang==='pt'?'default':''}><track kind="subtitles" src="/assets/promise-en.vtt" srclang="en" label="English" ${lang==='en'?'default':''}>` : ''}${t('Seu navegador não reproduz vídeo MP4.')}</video>`;
  show(videoDialog);
  videoDialog.querySelector('video').play().catch(()=>{});
}
function showMethod() {
  searchDialog.innerHTML=`<div class="dialog-head"><h2 id="search-title">${t('Como selecionamos')}</h2>${closeMarkup()}</div>
  <p class="muted">${t('Os decantes incluem seleções da Fragrantica, Yusuf Bhai e das casas da loja. Nichos reúne os dez mais votados de 2025 e uma seleção editorial de cinco casas. Os frascos de nicho são sob encomenda.')}</p>
  <p class="cart-message">${t('Para dupes, reunimos 20 inspirações da Yusuf Bhai com base na vitrine Best Sellers e no catálogo da casa, mais o Promise em destaque. A seleção brasileira usa dez fragrâncias que a Thera apresenta entre as suas mais vendidas.')}</p>
  <p class="source-line"><a href="${html(sources.fragrantica)}" target="_blank" rel="noopener noreferrer">Fragrantica 2025</a> · <a href="${html(sources.yusuf)}" target="_blank" rel="noopener noreferrer">Yusuf Bhai</a> · <a href="${html(sources.thera)}" target="_blank" rel="noopener noreferrer">Thera</a></p>`;
  show(searchDialog);
}

document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  const link=event.target.closest('a[data-route]');
  if(link && event.button===0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey){
    event.preventDefault();navigate(new URL(link.href).pathname);return;
  }
  if(!button) return;
  if(button.hasAttribute('data-clear-shop-storage')) {
    try {
      clearShopStorage();
      history.replaceState(null,'','/privacidade?lang='+lang+'#dados-limpos');
      location.reload();
    } catch {
      const status=main.querySelector('.policy-status');
      status.hidden=false;status.textContent=t('Use os ajustes do navegador para limpar os dados deste site.');
    }
    return;
  }
  if(impressions.handleClick(button)||scentGuide.handleClick(button)) return;
  if(button.hasAttribute('data-theme-toggle')) setTheme(document.documentElement.dataset.theme==='light'?'dark':'light');
  else if(button.dataset.lang) setLanguage(button.dataset.lang);
  else if(button.hasAttribute('data-retry')) location.reload();
  else if(button.hasAttribute('data-close')) button.closest('dialog').close();
  else if(button.hasAttribute('data-search')) renderSearch();
  else if(button.hasAttribute('data-cart')) {
    const returning=drawer.open;
    renderCart();show(drawer);
    if(returning) drawer.querySelector('[data-close]').focus();
  }
  else if(button.hasAttribute('data-video')) playFilm(button.dataset.video);
  else if(button.hasAttribute('data-stripe-test')) startStripeTest(button);
  else if(button.hasAttribute('data-demo-order') && preview) {
    drawer.innerHTML=`<div class="dialog-head"><h2 id="drawer-title">${t('Simulação concluída')}</h2>${closeMarkup()}</div>
      <p class="cart-message">${t('O fluxo de pedido chegou ao final da demonstração. Sua seleção continua na sacola.')}</p>
      <button class="button gold" type="button" data-cart>${t('Voltar à sacola')}</button>`;
    drawer.querySelector('[data-cart]').focus();
  }
  else if(button.hasAttribute('data-method')) showMethod();
  else if(button.dataset.filter) {
    filters.group=button.dataset.filter;
    if (activeCategory()==='dupes') {
      const entries=products.filter(p=>p.category==='dupes' && matchesCollection(p,filters.group));
      if (!entries.some(p=>p.brand===filters.brand)) filters.brand='';
      document.querySelector('#catalog-brand').innerHTML=brandOptions(entries);
    }
    fillCatalog();
  }
  else if(button.dataset.qty) adjust(button);
  else if(button.dataset.add) {
    const variant=button.hasAttribute('data-detail')?document.querySelector('[name="variant"]:checked')?.value : undefined;
    add(button.dataset.add,variant);
  }
});
document.addEventListener('input', event=>{
  if(event.target.id==='catalog-search'){filters.text=event.target.value;fillCatalog();}
  if(event.target.id==='global-search')fillSearch(event.target.value);
});
document.addEventListener('change',event=>{
  if(event.target.id==='catalog-sort'){filters.sort=event.target.value;fillCatalog();}
  if(event.target.id==='catalog-brand'){filters.brand=event.target.value;fillCatalog();}
  if(event.target.name==='variant'){
    const p=productMap.get(location.pathname.split('/')[2]);
    const v=p?.variants.find(v=>v.id===event.target.value);
    if(v) document.querySelector('#variant-price').textContent=price(v.priceCents);
  }
});
document.addEventListener('submit',async event=>{
  if(scentGuide.handleSubmit(event)) return;
  if(event.target.id!=='order-form') return;
  event.preventDefault();
  if(submitting) return;
  const form=event.target, info=Object.fromEntries(new FormData(form));
  const submit=form.querySelector('[type=submit]'), error=form.querySelector('.error');
  requestKey??=crypto.randomUUID();
  submitting=true;submit.disabled=true;submit.textContent=t('Enviando…');error.hidden=true;
  try {
    const response=await fetch('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...info,key:requestKey,items:cart})});
    const data=await response.json();
    if(!response.ok) throw Error(t(data.error??'Não foi possível enviar o pedido.'));
    cart=[];requestKey=null;updateCart();
    drawer.innerHTML=`<div class="dialog-head"><h2 id="drawer-title">${t('Pedido registrado')}</h2>${closeMarkup()}</div>
      <p>${t('Código')} <strong>${html(data.id)}</strong></p>
      <p class="cart-message">${t('Solicitação salva para consulta. A confirmação de estoque, valores e frete ocorre antes de qualquer pagamento.')}</p>
      <a class="button gold" href="/decantes" data-route>${t('Continuar explorando')}</a>`;
    if(drawer.open) drawer.querySelector('[data-close]').focus();
  } catch (failure) {
    submit.disabled=false;submit.textContent=t('Solicitar pedido');error.textContent=failure instanceof TypeError?t('Não foi possível enviar o pedido.'):failure.message;error.hidden=false;
  } finally {submitting=false;}
});
for(const dialog of [drawer,searchDialog,videoDialog]) {
  dialog.addEventListener('click',event=>{if(event.target===dialog){
    const bounds=dialog.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();
  }});
}
videoDialog.addEventListener('close',()=>{
  if(videoDialog.open) return;
  videoDialog.querySelector('video')?.pause();
  videoDialog.replaceChildren();
});
window.addEventListener('popstate',()=>{
  const requested=new URLSearchParams(location.search).get('lang');
  if (requested==='pt'||requested==='en') {
    lang=requested;localizeHeader();updateCart();
  }
  navigate(location.pathname);
});

const initialPolicy=location.pathname.split('/')[1];
if(policyTitle(initialPolicy,lang))render();
try {
  const response=await fetch('/api/catalog');
  if(!response.ok)throw Error('catálogo');
  ({products,sources,preview=false,stripeTest}=await response.json());
  productMap=new Map(products.map(p=>[p.id,p]));
  try {
    const saved=JSON.parse(localStorage.getItem('bop-cart-v1')??'[]');
    if(Array.isArray(saved)) cart=saved.filter(l=>productMap.get(l?.id)?.variants.some(v=>v.id===l.variant&&!v.soldOut)&&Number.isInteger(l.quantity)&&l.quantity>0&&l.quantity<=10).slice(0,45);
  } catch {}
  routeKey=location.pathname;localizeHeader();updateCart();
  render();
} catch {
  if(!policyTitle(location.pathname.split('/')[1],lang))renderCatalogError();
}
