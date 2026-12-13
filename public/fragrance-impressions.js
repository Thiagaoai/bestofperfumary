export const impressionVoteKey = 'bop-impression-votes-v1';

const accords = {
  woody: ['amadeirado','woody','uma fragrância mais refrescante','a fresher fragrance'],
  amber: ['ambarado','amber','um perfume de sensação mais leve','a lighter-feeling fragrance'],
  floral: ['floral','floral','um perfil com menos presença de flores','a profile with less floral presence'],
  spice: ['especiado','spicy','uma composição com especiarias discretas','a composition with subtler spice'],
  fruit: ['frutado','fruity','um perfume com menos presença de frutas','a fragrance with less fruity character'],
  velvet: ['aveludado','velvety','uma textura mais seca','a drier texture'],
  citrus: ['cítrico','citrus','um começo com menos brilho cítrico','an opening with less citrus brightness'],
  sweet: ['doce','sweet','uma fragrância com pouco dulçor','a fragrance with little sweetness'],
};

export function fragranceImpressions(profile, tr, translate) {
  if (!profile?.strengths || !profile.top?.length || !profile.heart?.length || !profile.base?.length) return null;
  const sorted = Object.keys(accords).sort((a,b)=>profile.strengths[b]-profile.strengths[a]);
  const [primary,secondary] = sorted;
  const least = sorted.at(-1);
  const label = key=>tr(...accords[key].slice(0,2));
  const list = new Intl.ListFormat(tr('pt-BR','en-US'),{type:'conjunction'});
  const notes = layer=>list.format(profile[layer].slice(0,2).map(translate));
  return {
    strengths: [
      ['signature',tr(`Vale explorar se você gosta de um perfil ${label(primary)}.`,`Worth exploring if you enjoy a ${label(primary)} profile.`)],
      ['opening',tr(`Para quem gosta de ${notes('top')}, vale reparar na abertura.`,`If you enjoy ${notes('top')}, pay attention to the opening.`)],
      ['heart',tr(`O coração pode agradar quem busca ${notes('heart')}.`,`The heart may appeal if you are looking for ${notes('heart')}.`)],
      ['base',tr(`O fundo oferece ${notes('base')} para explorar após a saída.`,`The dry-down offers ${notes('base')} to explore after the opening.`)],
      ['second',tr(`O traço ${label(secondary)} também aparece entre os mais presentes.`,`The ${label(secondary)} character is also among the most noticeable.`)],
    ],
    cautions: [
      ['dominance',tr(`Se você prefere ${accords[primary][2]}, experimente antes de escolher.`,`If you prefer ${accords[primary][3]}, try this scent before choosing it.`)],
      ['subtle',tr(`O traço ${label(least)} fica em segundo plano. Considere isso se ele for essencial para você.`,`The ${label(least)} character stays in the background. Consider that if it is essential to you.`)],
      ['opening-note',tr(`Se ${translate(profile.top[0])} costuma incomodar você, preste atenção à saída.`,`If you tend to dislike ${translate(profile.top[0])}, pay particular attention to the opening.`)],
      ['base-note',tr(`Se prefere evitar ${translate(profile.base[0])}, avalie também o fundo.`,`If you prefer to avoid ${translate(profile.base[0])}, check the dry-down as well.`)],
      ['pairing',tr(`Se busca um perfil puramente ${label(secondary)}, observe também a presença do traço ${label(primary)}.`,`If you are looking for a purely ${label(secondary)} profile, consider the ${label(primary)} character as well.`)],
    ],
  };
}

export function createImpressions({tr,t,html}) {
  let votes = new Map();
  try {
    const stored = JSON.parse(localStorage.getItem(impressionVoteKey) ?? '{}');
    votes = new Map(Object.entries(stored).filter(([key,value])=>/^[a-z0-9-]+:[a-z0-9-]+$/.test(key) && (value===1 || value===-1)));
  } catch {}

  function row(productId, [pointId,text]) {
    const key = productId+':'+pointId;
    const point = 'impression-'+pointId;
    const selected = votes.get(key);
    return `<li class="impression-item" data-impression-key="${html(key)}">
      <p id="${point}">${html(text)}</p>
      <div class="impression-actions" role="group" aria-labelledby="${point}">
        <button type="button" data-impression-vote="1" aria-pressed="${selected===1}">${tr('Concordo','Agree')}</button>
        <button type="button" data-impression-vote="-1" aria-pressed="${selected===-1}">${tr('Discordo','Disagree')}</button>
      </div>
    </li>`;
  }

  function panel(productId, id, title, items) {
    const list = entries=>`<ul class="impression-list">${entries.map(item=>row(productId,item)).join('')}</ul>`;
    return `<section class="profile-panel impression-panel" aria-labelledby="impressions-${id}">
      <h3 id="impressions-${id}">${title}</h3>
      ${list(items.slice(0,3))}
      <details><summary>
        <span class="impression-expand">${tr('Ver mais','Show more')}</span>
        <span class="impression-collapse">${tr('Ver menos','Show less')}</span>
      </summary>${list(items.slice(3))}</details>
    </section>`;
  }

  return {
    markup(product) {
      const impressions = fragranceImpressions(product.profile,tr,t);
      if (!impressions) return '';
      const reference = product.profile.referenceName;
      return `<section class="impressions" aria-labelledby="impressions-title">
        <h2 id="impressions-title">${tr('O que considerar','What to consider')}</h2>
        <p class="muted">${reference
          ? tr('Leitura editorial das notas e acordes do perfume de referência, ','Editorial reading of the reference fragrance’s notes and accords, ')+html(reference)+'.'
          : tr('Leitura editorial das notas e acordes desta ficha.','Editorial reading of the notes and accords in this profile.')}
          ${tr('Seus votos ficam neste navegador.','Your votes stay in this browser.')}</p>
        <div class="impressions-grid">
          ${panel(product.id,'strengths',tr('Pontos fortes','Pros'),impressions.strengths)}
          ${panel(product.id,'cautions',tr('Pontos de atenção','Cons'),impressions.cautions)}
        </div>
      </section>`;
    },
    handleClick(button) {
      if (!button.hasAttribute('data-impression-vote')) return false;
      const item = button.closest('[data-impression-key]');
      if (!item) return false;
      const key = item.dataset.impressionKey;
      const choice = Number(button.dataset.impressionVote);
      if (choice!==1 && choice!==-1) return false;
      if (votes.get(key)===choice) votes.delete(key);
      else votes.set(key,choice);
      try {localStorage.setItem(impressionVoteKey,JSON.stringify(Object.fromEntries(votes)));} catch {}
      for(const action of item.querySelectorAll('[data-impression-vote]')) {
        action.setAttribute('aria-pressed',String(votes.get(key)===Number(action.dataset.impressionVote)));
      }
      return true;
    },
  };
}
