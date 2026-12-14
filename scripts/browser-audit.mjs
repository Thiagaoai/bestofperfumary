import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const cli=process.env.ORCA_CLI_COMMAND || 'orca';
const origin=process.env.BOP_AUDIT_URL || 'http://127.0.0.1:4175';
const { products, preview }=await fetch(origin+'/api/catalog').then(r=>r.json());
assert.equal(preview,true,'Use a preview instance for browser checkout tests.');
function orca(command, ...args) {
  const raw=execFileSync(cli,[...command,...args,'--json'],{encoding:'utf8',timeout:15_000,maxBuffer:4_000_000});
  const response=JSON.parse(raw);
  if(!response.ok)throw Error(JSON.stringify(response.error));
  return response.result;
}
const {browserPageId:page}=orca(['tab','create'],'--url',origin);
function act(command,...args){return orca(command,'--page',page,...args);}
function click(selector){act(['click'],'--selector',selector);}
function fill(selector,value){act(['fill'],'--element',selector,'--value',value);}
function wait(selector){act(['wait'],'--selector',selector);}
function inspect(expression){return JSON.parse(act(['eval'],'--expression',`JSON.stringify(${expression})`).result);}
function goto(route){act(['goto'],'--url',origin+route);wait('main h1');}
const text=selector=>inspect(`document.querySelector(${JSON.stringify(selector)}).textContent.trim()`);
const cardCount=()=>inspect('document.querySelectorAll(".card").length');
const bagCount=()=>Number(text('#bag-count'));
const size=width=>act(['viewport'],'--width',String(width),'--height','900','--scale','1',...(width<=430?['--mobile']:[]));
const dismiss=()=>act(['keypress'],'--key','Escape');
const checked=[];
function pass(label){checked.push(label);console.log('OK · '+label);}

try{
  wait('#hero-title');
  inspect('localStorage.removeItem("bop-cart-v1") ?? true');
  goto('/?lang=pt');
  size(1280);
  assert.match(text('#hero-title'),/Encontre/);
  assert.equal(bagCount(),0);
  assert.equal(inspect('performance.getEntriesByType("resource").some(r=>r.name.includes(".mp4"))'),false);
  assert.ok(inspect('performance.getEntriesByType("resource").reduce((sum,r)=>sum+r.transferSize,0)')<365_000);
  assert.equal(inspect('document.documentElement.scrollWidth<=innerWidth'),true);
  pass('home desktop, fontes, orçamento de rede e vídeo carregado sob demanda');

  const before=inspect('document.documentElement.dataset.theme || "dark"');
  click('[data-theme-toggle]');
  const after=inspect('document.documentElement.dataset.theme');
  assert.notEqual(after,before);
  act(['reload']);
  wait('#hero-title');
  assert.equal(inspect('document.documentElement.dataset.theme'),after);
  click('[data-theme-toggle]');
  assert.equal(inspect('document.documentElement.dataset.theme'),before);
  click('[data-lang=en]');
  assert.equal(inspect('document.documentElement.lang'),'en-US');
  assert.match(text('main h1'),/Find your/);
  assert.equal(text('.main-nav a[href="/decantes"]'),'Decants');
  assert.ok(inspect('location.search.includes("lang=en")'));
  act(['reload']);wait('#hero-title');
  assert.equal(inspect('document.documentElement.lang'),'en-US');
  pass('tema claro/escuro, PT/EN e persistência após recarregar');

  for(const [route,expected] of [['/decantes','Decants'],['/dupes','Dupes'],['/nichos','Niche']]){
    click(`.main-nav a[href="${route}"]`);
    assert.equal(text('h1'),expected);
    click('.header a.wordmark');
    assert.match(text('#hero-title'),/Find your/);
    click(`.collection-link[href="${route}"]`);
    assert.equal(text('h1'),expected);
    click('.footer a.wordmark');
    click(`.footer nav a[href="${route}"]`);
    assert.equal(text('h1'),expected);
    click('.header a.wordmark');
  }
  click('.hero a.button');
  assert.equal(text('h1'),'Decants');
  click('.header a.wordmark');
  click('.section-heading a');
  assert.equal(text('h1'),'Decants');
  pass('navegação principal, três coleções, rodapé, logo e chamadas da home');

  for(const route of ['/decantes','/dupes','/nichos']){
    goto(route+'?lang=en');
    if(route==='/dupes') {
      assert.deepEqual(inspect('[...document.querySelectorAll(".catalog-shelf h2")].map(h=>h.textContent)'),['Yusuf Bhai','Arab fragrances','Brazil']);
      click('[data-filter="Árabes"]');
      act(['select'],'--element','#catalog-brand','--value','Afnan');
      assert.equal(cardCount(),products.filter(p=>p.category==='dupes'&&p.brand==='Afnan').length);
      click('[data-filter="Yusuf Bhai"]');
      assert.equal(inspect('document.querySelector("#catalog-brand").value'),'');
      assert.equal(inspect('document.querySelector(".catalog-shelf h2").textContent'),'Yusuf Bhai');
    }
    const filters=inspect('[...document.querySelectorAll("[data-filter]")].map(b=>b.dataset.filter)');
    for(const key of filters){
      click(`[data-filter="${key}"]`);
      assert.equal(inspect('document.querySelector("[data-filter][aria-pressed=true]").dataset.filter'),key);
      assert.equal(cardCount(),products.filter(p=>p.category===route.slice(1)&&(key==='Todos'||p.group===key||p.brand===key)).length);
    }
    if(filters.length)click('[data-filter=Todos]');
    for(const sort of ['name','brand','selection']){
      act(['select'],'--element','#catalog-sort','--value',sort);
      const names=inspect('[...document.querySelectorAll(".card h3")].map(x=>x.textContent)');
      assert.equal(names.length,products.filter(p=>p.category===route.slice(1)).length);
      if(sort==='name'){
        const sections=route==='/dupes'
          ? inspect('[...document.querySelectorAll(".catalog-shelf")].map(section=>[...section.querySelectorAll(".card h3")].map(h=>h.textContent))')
          : [names];
        for(const section of sections) assert.deepEqual([...section].sort((a,b)=>a.localeCompare(b,'en-US')),section);
      }
    }
  }
  goto('/decantes?lang=en');
  fill('#catalog-search','aventus');
  assert.equal(cardCount(),1);
  assert.equal(text('.card h3'),'Aventus');
  fill('#catalog-search','not-in-this-catalog');
  assert.match(text('.empty'),/No fragrances/);
  fill('#catalog-search','pineapple');
  assert.ok(inspect('[...document.querySelectorAll(".card h3")].some(x=>x.textContent==="Aventus")'));
  fill('#catalog-search','abacaxi');
  assert.ok(inspect('[...document.querySelectorAll(".card h3")].some(x=>x.textContent==="Aventus")'));
  pass('todos os filtros, três ordenações, busca bilíngue por nota e estado vazio');

  click('[data-search]');
  assert.equal(inspect('document.activeElement.id'),'global-search');
  fill('#global-search','does-not-exist');
  assert.match(text('#search-results'),/No matches/);
  fill('#global-search','promise');
  click('#search-results a[href="/perfume/yb-promise"]');
  assert.equal(text('h1'),'YB Promise');
  assert.equal(inspect('document.querySelectorAll(".note-tier").length'),3);
  assert.equal(inspect('document.querySelectorAll("progress").length'),8);
  assert.match(text('.note-tier'),/Apple/);
  assert.equal(inspect('document.querySelectorAll("a[target=_blank][rel~=noopener][rel~=noreferrer]").length'),3);
  click('[data-search]');dismiss();
  assert.equal(inspect('document.querySelector("#search-dialog").open'),false);
  click('[data-method]');
  assert.equal(text('#search-title'),'How we curate');
  assert.equal(inspect('document.querySelectorAll("#search-dialog a[href^=https]").length'),3);
  click('#search-dialog [data-close]');
  pass('busca global, fontes externas com isolamento, ficha, roda, barras e modal de curadoria');

  for(let start=0;start<products.length;start+=44){
    goto('/decantes?lang=en');
    const misses=inspect(`(()=>{
    const ids=${JSON.stringify(products.slice(start,start+44).map(p=>[p.id,p.name,p.variants.length,p.image,Boolean(p.profile.referenceName)]))};
    const errors=[],link=document.createElement("a"); link.dataset.route=""; document.body.append(link);
    for(const [id,name,count,image,reference] of ids) {
      link.href="/perfume/"+id;link.click();
      if(document.querySelector("h1")?.textContent!==name||document.querySelectorAll("input[name=variant]").length!==count) errors.push(id);
      if(image&&document.querySelector(".product-top img")?.getAttribute("src")!==image) errors.push(id+" photo");
      const section=document.querySelector("#perfil"), tiers=section?.querySelectorAll(".note-tier small");
      if(tiers?.length!==3||Array.from(tiers??[]).some(tier=>!tier.textContent.trim()||tier.textContent==="Under review")) errors.push(id+" pyramid");
      if(!section?.querySelector("svg.radar polygon")||section.querySelectorAll("progress.bar-rail").length!==8) errors.push(id+" charts");
      if(!section?.querySelector(".source-line a[href^=https]")||!!section.querySelector(".profile-reference")!==reference) errors.push(id+" source");
    }
    link.remove();return errors;
  })()`);
    assert.deepEqual(misses,[]);
  }
  pass(`renderização das ${products.length} fichas, formatos, fotos e estado olfativo`);

  goto('/perfume/aventus?lang=en');
  for(const [i,variant] of ['1','2','5','10','travel'].entries()){
    act(['check'],'--element',`[name=variant][value="${variant}"]`);
    click('[data-detail]');
    assert.equal(bagCount(),i+1);
  }
  click('[data-cart]');
  assert.equal(inspect('document.querySelectorAll(".cart-items li").length'),5);
  assert.match(text('.cart-items'),/Travel size/);
  click('[data-qty="1"]');
  assert.equal(bagCount(),6);
  click('[data-qty="-1"]');
  assert.equal(bagCount(),5);
  click('[data-qty="-1"]');
  assert.equal(bagCount(),4);
  click('[data-demo-order]');
  assert.equal(text('#drawer-title'),'Demo checkout complete');
  assert.equal(inspect('document.querySelector("#drawer input")===null'),true);
  click('#drawer [data-cart]');
  assert.equal(inspect('document.activeElement.matches("#drawer [data-close]")'),true);
  assert.equal(inspect('document.querySelectorAll(".cart-items li").length'),4);
  click('#drawer [data-close]');
  act(['reload']);wait('.product-top');
  assert.equal(bagCount(),4);
  goto('/dupes?lang=en');click('.card .small-add');
  goto('/nichos?lang=en');click('.card .small-add');
  assert.equal(bagCount(),6);
  click('[data-cart]');
  while(bagCount())click('[data-qty="-1"]');
  assert.match(text('.cart-message'),/Your bag is empty/);
  click('#drawer a[data-route]');
  assert.equal(text('h1'),'Decants');
  pass('cinco formatos, adicionar de dois tipos de ficha, quantidades, persistência, revisão e pedido simulado');

  goto('/?lang=en');
  size(1280);
  for(const selector of ['.hero [data-video]','.film-cover']){
    click(selector);wait('#video-dialog video');
    const info=inspect('({tracks:[...document.querySelectorAll("#video-dialog track")].map(t=>t.srclang),default:document.querySelector("#video-dialog track[default]")?.srclang})');
    assert.deepEqual(info.tracks,['pt-BR','en']);
    assert.equal(info.default,'en');
    let ready=false;
    for(let n=0;n<5;n++)if(inspect('document.querySelector("video")?.readyState>=2')){ready=true;break;}
    assert.ok(ready);
    assert.equal(inspect('document.querySelector("video").duration'),20);
    assert.equal(inspect('(()=>{const v=document.querySelector("video");v.pause();v.muted=true;v.currentTime=9;return v.paused&&v.muted&&v.currentTime===9})()'),true);
    click('#video-dialog [data-close]');
    act(['wait'],'--fn','!document.querySelector("#video-dialog[open], #video-dialog video")','--timeout','3000');
  }
  click('.film-copy a');
  click('.product-copy [data-video]');
  wait('#video-dialog video');dismiss();
  act(['wait'],'--fn','!document.querySelector("#video-dialog[open], #video-dialog video")','--timeout','3000');
  pass('filme da abertura, seção da home e ficha, reprodução, pausa, som, busca de tempo e legendas');

  for(const route of ['/','/decantes','/dupes','/nichos','/perfume/yb-promise']){
    for(const width of [390,320]){
      goto(route+'?lang=en');size(width);
      assert.equal(inspect('document.documentElement.scrollWidth<=innerWidth'),true,`${route} overflow at ${width}`);
      click('[data-theme-toggle]');
      assert.equal(inspect('document.documentElement.scrollWidth<=innerWidth'),true,`${route} alternate theme overflow at ${width}`);
      click('[data-theme-toggle]');
    }
  }
  goto('/perfume/inexistente?lang=en');
  assert.equal(text('h1'),'Fragrance not found');click('main a.button');
  assert.equal(text('h1'),'Decants');
  click('[data-lang=pt]');
  assert.equal(text('h1'),'Decantes');
  assert.equal(inspect('document.documentElement.lang'),'pt-BR');
  const browserConsole=act(['console'],'--limit','70');
  // A ficha inexistente responde 404 de propósito; o navegador registra esse status no console.
  assert.deepEqual((browserConsole.entries??[]).filter(entry=>!JSON.stringify(entry).includes('status of 404')),[]);
  pass('celular de 320 e 390 px, ambos os temas, ficha inexistente, retorno ao catálogo e console limpo');
} finally {
  console.log(`Controles e cenários aprovados: ${checked.length}`);
  if(process.env.BOP_AUDIT_KEEP_OPEN!=='1')orca(['tab','close'],'--page',page);
}
