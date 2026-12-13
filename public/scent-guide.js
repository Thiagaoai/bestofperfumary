export const scentPath = '/perfil-olfativo';

const axisLabels = {
  woody:'Amadeirado', amber:'Ambarado', floral:'Floral', spice:'Especiado',
  fruit:'Frutado', velvet:'Aveludado', citrus:'Cítrico', sweet:'Doce',
};
const moods = {
  daily:{ citrus:68, fruit:50, spice:40, sweet:40 },
  evening:{ amber:78, spice:68, woody:66, velvet:60 },
  warm:{ citrus:74, fruit:68, amber:38, sweet:38 },
  cool:{ amber:76, woody:72, velvet:65, spice:62 },
};
const fields = ['liked','avoided','presence','occasion','category'];
const keys = Object.keys(axisLabels);
const empty = 'any';
const profileKey = 'bop-scent-profile-v1';
const quotaKey = 'bop-scent-guide-uses-v1';
const limit = 10;
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
  .replace(/[^\p{Letter}\p{Number}]+/gu,' ').trim();
const fragranceName = product => normalize(product.name).replace(/^yb /,'');

function distinctFragrances(products) {
  const byName = new Map();
  for (const product of products) {
    const name=normalize(product.name);
    if (!byName.has(name)) byName.set(name,product);
  }
  return [...byName.values()];
}

function choicesAreValid(answers) {
  return answers && fields.every(key=>typeof answers[key]==='string') &&
    Object.hasOwn(axisLabels,answers.liked) &&
    (answers.avoided===empty || Object.hasOwn(axisLabels,answers.avoided)) &&
    answers.liked!==answers.avoided &&
    [empty,'soft','vivid'].includes(answers.presence) &&
    (answers.occasion===empty || Object.hasOwn(moods,answers.occasion)) &&
    [empty,'decantes','dupes','nichos'].includes(answers.category);
}

export function scentMatch(product, answers) {
  const strengths = product?.profile?.strengths;
  if (!strengths || !choicesAreValid(answers)) return null;
  const value = key => Math.max(0,Math.min(100,Number(strengths[key])||0));
  const pairs = Object.entries(moods[answers.occasion]??{});
  const occasion = pairs.length ? pairs.reduce((sum,[key,ideal])=>sum+100-Math.abs(ideal-value(key)),0)/pairs.length : 74;
  const intensity = keys.map(value).sort((a,b)=>b-a).slice(0,3).reduce((sum,n)=>sum+n,0)/3;
  const presence = answers.presence===empty ? 74 : 100-Math.abs(intensity-(answers.presence==='soft'?48:82));
  const avoidance = answers.avoided===empty ? 82 : 100-value(answers.avoided);
  const liked = value(answers.liked);
  const score = liked*.56 + avoidance*.26 + presence*.10 + occasion*.08 - (avoidance<35?12:0);
  const preferred = keys.filter(key=>value(key)>=60).sort((a,b)=>value(b)-value(a)).slice(0,3);
  return {score,liked,avoidance,preferred};
}

function noteText(product, localize) {
  const notes = [product.profile?.top,product.profile?.heart,product.profile?.base].flatMap(layer=>layer??[]);
  return notes.flatMap(note=>[note,localize(note)]);
}

function queryTokens(query) {
  const terms = normalize(query).split(' ').filter(Boolean);
  const ignored = new Set('quero um uma perfume perfumes para mim qual quais o a os as eu de do da com me mais seria tem combina recomendacao sugestao parecido similar gostaria buscar por e ou want a an the for me what which fragrance fragrances with most like that find show would recommend smells is it and or'.split(' '));
  const start = terms.findIndex(term=>['sem','without'].includes(term));
  const positives = (start===-1?terms:terms.slice(0,start)).filter(term=>term.length>=3&&!ignored.has(term));
  const negatives = start===-1 ? [] : terms.slice(start+1).filter(term=>term.length>=3&&!ignored.has(term));
  return {positives,negatives};
}

export function searchScent(products, query, answers, localize) {
  const {positives,negatives} = queryTokens(query);
  const normalized = normalize(query);
  if (!positives.length && !negatives.length) return [];
  const has = (text,token) => text.split(' ').some(word=>word===token||
    (token.length>=4&&(word.startsWith(token)||token.startsWith(word)&&word.length>=4)));
  const ranked=products.flatMap(product=>{
    const name=fragranceName(product);
    const named=name.length>2 && (' '+normalized+' ').includes(' '+name+' ');
    if (!product.profile?.strengths) return named ? [{product,score:1000}] : [];
    const match=scentMatch(product,answers);
    const notes=normalize([product.family,product.reference,...noteText(product,localize)].filter(Boolean).join(' '));
    const strong=Object.keys(axisLabels).filter(key=>product.profile.strengths[key]>=64);
    const accords=normalize(strong.flatMap(key=>[axisLabels[key],localize(axisLabels[key]),key]).join(' '));
    const signature=normalize(product.name+' '+product.brand);
    if (negatives.some(token=>has(notes+' '+accords,token))) return [];
    const hits=positives.reduce((sum,token)=>sum+(has(signature,token)?4:has(notes+' '+accords,token)?2:0),0);
    if (!named && positives.length && !hits) return [];
    return [{product,score:(named?1000:0)+hits*100+(match?.score??0)}];
  }).sort((a,b)=>b.score-a.score).map(item=>item.product);
  return distinctFragrances(ranked).slice(0,3);
}

export function createScentGuide({ products, t, tr, html, art, href, main, render, radar }) {
  let result, question=0, answers={}, answerMessage='', found=[], comparisonId='', lastQuery='', used=0;
  try {
    const saved=JSON.parse(localStorage.getItem(profileKey)??'null');
    if (choicesAreValid(saved)) result=saved;
    used=readQuota();
  } catch {}
  function readQuota() {
    try {
      const count=Number(localStorage.getItem(quotaKey));
      if(Number.isInteger(count) && count>=0 && count<=limit) used=Math.max(used,count);
    } catch {}
    return used;
  }
  const axisOptions=()=>keys.map(key=>[key,t(axisLabels[key])]);
  const noPreference=()=>[empty,tr('Sem preferência','No preference')];
  const questionnaires=()=>[
    [tr('Qual acorde mais chama sua atenção?','Which accord do you gravitate toward?'),axisOptions()],
    [tr('Qual acorde você prefere evitar?','Which accord would you rather avoid?'),[noPreference(),...axisOptions().filter(([key])=>key!==answers.liked)]],
    [tr('Que intensidade de acordes você prefere?','How pronounced do you like the accords?'),[
      ['soft',tr('Acordes suaves','Subtle accords')],['vivid',tr('Acordes marcantes','Pronounced accords')],noPreference()]],
    [tr('Onde você pretende usar o perfume?','When will you wear it?'),[
      ['daily',tr('Dia a dia','Everyday')],['evening',tr('Noite e ocasiões especiais','Evenings and special occasions')],
      ['warm',tr('Dias quentes','Warm days')],['cool',tr('Dias frios','Cool days')],noPreference()]],
    [tr('Qual coleção você quer explorar?','Which collection would you like to explore?'),[
      [empty,t('Todos')],['decantes',t('Decantes')],['dupes',t('Dupes')],['nichos',t('Nichos')]]],
  ];

  function scoreMarkup(product) {
    const match=scentMatch(product,result);
    if (!match) return '<p class="muted">'+tr('As notas desta ficha ainda estão em revisão.','This fragrance’s notes are still under review.')+'</p>';
    const affinity=match.avoidance<35 ? tr('Vale testar primeiro','Sample this first') :
      match.score>=73 ? tr('Boa afinidade','Good match') :
      match.score>=52 ? tr('Pode combinar','Potential match') : tr('Vale testar primeiro','Sample this first');
    const reasons=[];
    if (match.liked>=65) reasons.push(tr('Seu acorde favorito aparece com força: ','Your favorite accord is prominent: ')+t(axisLabels[result.liked])+'.');
    else if (match.liked<40) reasons.push(tr('Seu acorde favorito tem pouca presença: ','Your favorite accord is less prominent: ')+t(axisLabels[result.liked])+'.');
    if (result.avoided!==empty && match.avoidance<40) reasons.push(tr('Atenção ao acorde que você quer evitar: ','Watch for the accord you prefer to avoid: ')+t(axisLabels[result.avoided])+'.');
    if (match.preferred.length) reasons.push(tr('Acordes em destaque: ','Prominent accords: ')+match.preferred.map(key=>t(axisLabels[key])).join(' · ')+'.');
    const reference=product.profile.referenceName ? '<p class="muted">'+t('Perfil da fragrância de referência')+' · '+html(product.profile.referenceName)+'</p>' : '';
    return '<p class="scent-affinity">'+affinity+'</p><p class="muted">'+html(reasons.join(' '))+'</p>'+reference;
  }

  function miniPyramid(product) {
    const profile=product?.profile;
    if (!profile) return '';
    const rows=[['top',t('Saída')],['heart',t('Coração')],['base',t('Fundo')]];
    return '<dl class="scent-layers">'+rows.map(([key,label])=>
      '<div><dt>'+label+'</dt><dd>'+html((profile[key]??[]).map(t).join(' · ')||t('Em revisão'))+'</dd></div>').join('')+'</dl>';
  }

  function matchesMarkup(items) {
    return '<div class="scent-results">'+items.map(product=>'<article class="scent-card">'+art(product)+
      '<div><p class="brand-label">'+html(product.brand)+'</p><h3>'+html(product.name)+'</h3>'+scoreMarkup(product)+
      '<a href="'+href(product)+'" data-route class="inline-link">'+t('Ver a ficha olfativa')+'</a></div></article>').join('')+'</div>';
  }

  function getSuggestions() {
    const ranked=products().filter(product=>result.category===empty||product.category===result.category)
      .map(product=>({product,score:scentMatch(product,result)?.score}))
      .filter(item=>item.score!==undefined)
      .sort((a,b)=>b.score-a.score)
      .map(item=>item.product);
    return distinctFragrances(ranked).slice(0,3);
  }

  function preferenceWheel() {
    const baseline=result.presence==='soft'?45:result.presence==='vivid'?55:50;
    const strengths=Object.fromEntries(keys.map(key=>[key,baseline]));
    Object.assign(strengths,moods[result.occasion],{[result.liked]:95});
    if (result.avoided!==empty) strengths[result.avoided]=12;
    return radar({strengths},tr('Mapa indicativo das suas preferências','Illustrative map of your preferences'));
  }

  function quiz() {
    const [title,options]=questionnaires()[question];
    return '<form id="scent-quiz" class="scent-panel"><p class="scent-step">'+tr('Pergunta','Question')+
      ' '+(question+1)+' / '+fields.length+'</p><progress class="scent-progress" aria-label="'+tr('Progresso do teste','Quiz progress')+
      '" value="'+(question+1)+'" max="'+fields.length+'"></progress>'+
      '<fieldset><legend id="scent-step-title" tabindex="-1">'+title+'</legend><div class="scent-options">'+
      options.map(([value,label])=>'<label><input type="radio" name="answer" value="'+value+'" required'+
        (answers[fields[question]]===value?' checked':'')+'><span>'+html(label)+'</span></label>').join('')+
      '</div></fieldset><div class="actions">'+(question?'<button class="button" type="button" data-scent-back>'+tr('Voltar','Back')+'</button>':'')+
      '<button class="button gold" type="submit">'+(question===fields.length-1?tr('Ver meu perfil','See my profile'):tr('Continuar','Continue'))+'</button></div></form>';
  }

  function page(targetId) {
    const remaining=limit-readQuota();
    const target=products().find(product=>product.id===targetId);
    const comparison=products().find(product=>product.id===comparisonId && product.id!==targetId);
    const suggested=result?getSuggestions():[];
    return '<section class="catalog-banner"><div class="wrap"><p class="kicker">Best of Perfumary</p><h1>'+
      tr('Perfil olfativo','Scent profile')+'</h1><p>'+tr('Descubra o que combina com você e compare seu perfil com as notas dos perfumes da loja.',
        'Discover what suits you and compare your profile with fragrance notes from our collection.')+'</p></div></section>'+
      '<div class="wrap scent-page">'+
      (target?'<section class="scent-panel"><p class="kicker">'+tr('Em comparação','Selected for comparison')+'</p><h2>'+html(target.name)+'</h2>'+
        (result?scoreMarkup(target):'<p class="muted">'+tr('Responda ao teste para descobrir como este perfume se encaixa no seu perfil.',
          'Take the quiz to see how this fragrance fits your profile.')+'</p>')+miniPyramid(target)+'</section>':'')+
      (!result?quiz():'<section class="scent-panel scent-profile"><div><p class="kicker">'+tr('Seu perfil','Your profile')+
        '</p><h2 id="scent-result-title" tabindex="-1">'+t(axisLabels[result.liked])+'</h2><p class="muted">'+
        tr('O mapa indica a direção das suas respostas. A afinidade usa os acordes e a intensidade editorial do catálogo.',
          'The map illustrates your choices. Matches use the accords and editorial intensity from our collection.')+
        '</p><button class="button" type="button" data-scent-restart>'+tr('Refazer o teste','Retake the quiz')+
        '</button></div>'+preferenceWheel()+'</section>'+
        '<section><h2>'+tr('Perfumes para experimentar','Fragrances to try')+'</h2>'+(suggested.length?matchesMarkup(suggested):
        '<p class="muted">'+tr('Ainda não há perfis suficientes nesta coleção.','This collection does not yet have enough profiles.')+'</p>')+'</section>'+
        '<section class="scent-panel"><p class="kicker">'+tr('Consultor olfativo','Scent guide')+'</p><h2>'+tr('Busque pelo nome ou por uma nota','Search by name or note')+
        '</h2><p class="muted">'+tr('Prévia sem cadastro. Até 10 consultas neste navegador.','No-sign-up preview. Up to 10 searches in this browser.')+
        '</p><p class="scent-quota" id="scent-quota">'+remaining+' / '+limit+' '+tr('consultas restantes','searches left')+'</p>'+
        '<form id="scent-query"><label for="scent-question">'+tr('Qual perfume ou nota você quer pesquisar?','What fragrance or note would you like to explore?')+
        '</label><div class="scent-query-row"><input id="scent-question" name="query" class="field" type="search" required maxlength="100" value="'+html(lastQuery)+
        '" placeholder="'+tr('Ex.: Promise ou amadeirado sem baunilha','e.g. Promise or woody without vanilla')+'"'+(remaining?'':' disabled')+
        '><button class="button gold" type="submit"'+(remaining?'':' disabled')+'>'+tr('Consultar','Search')+'</button></div></form>'+
        '<div id="scent-answer" tabindex="-1" aria-live="polite">'+(answerMessage?'<p class="muted">'+
        (answerMessage==='none'?tr('Nenhuma correspondência. Tente o nome do perfume ou uma nota do catálogo.','No matches. Try a fragrance name or a note from the collection.'):
        tr('Você usou as 10 consultas desta demonstração.','You used all 10 searches in this demo.'))+'</p>':'')+
        (comparison?'<h3>'+html(comparison.name)+'</h3>'+scoreMarkup(comparison)+miniPyramid(comparison)+
        '<a href="'+href(comparison)+'" data-route class="inline-link">'+t('Ver a ficha olfativa')+'</a>':'')+
        (found.length?matchesMarkup(found):'')+'</div></section>')+'</div>';
  }

  function redraw(selector) {
    render();
    main.querySelector(selector)?.focus({preventScroll:false});
  }

  function handleSubmit(event) {
    const form=event.target;
    if (!['scent-quiz','scent-query'].includes(form.id)) return false;
    event.preventDefault();
    const values=new FormData(form);
    if (form.id==='scent-quiz') {
      const value=values.get('answer');
      if (!questionnaires()[question][1].some(([key])=>key===value)) return true;
      if (question===0 && value===answers.avoided) delete answers.avoided;
      answers[fields[question]]=value;
      if (question<fields.length-1) {question++;redraw('#scent-step-title');return true;}
      if (choicesAreValid(answers)) {
        result={...answers};
        try { localStorage.setItem(profileKey,JSON.stringify(result)); } catch {}
        redraw('#scent-result-title');
      }
      return true;
    }
    lastQuery=String(values.get('query')??'').trim().slice(0,100);
    answerMessage='';found=[];comparisonId='';
    if (readQuota()>=limit) answerMessage='limit';
    else if (lastQuery) {
      const matches=searchScent(products(),lastQuery,result,t);
      if (!matches.length) answerMessage='none';
      else {
        used++;
        try { localStorage.setItem(quotaKey,String(used)); } catch {}
        if (matches.length===1 || (' '+normalize(lastQuery)+' ').includes(' '+fragranceName(matches[0])+' ')) comparisonId=matches[0].id;
        else found=matches;
        lastQuery='';
      }
    }
    redraw('#scent-answer');
    return true;
  }

  function handleClick(button) {
    if (button.hasAttribute('data-scent-back')) { question=Math.max(0,question-1);redraw('#scent-step-title'); }
    else if (button.hasAttribute('data-scent-restart')) {
      question=0;answers={...result};result=null;found=[];comparisonId='';lastQuery='';answerMessage='';
      try { localStorage.removeItem(profileKey); } catch {}
      redraw('#scent-step-title');
    }
    else return false;
    return true;
  }
  return {page,handleSubmit,handleClick};
}
