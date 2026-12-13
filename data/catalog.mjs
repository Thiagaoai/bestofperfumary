import { readFileSync } from 'node:fs';
import { verifiedNotes } from './verified-notes.mjs';

const expandedDecants = JSON.parse(readFileSync(new URL('./expanded-decants.json', import.meta.url), 'utf8'));
const expandedArabBottles = JSON.parse(readFileSync(new URL('./expanded-arab-bottles.json', import.meta.url), 'utf8'));
const expandedNiche = JSON.parse(readFileSync(new URL('./expanded-niche.json', import.meta.url), 'utf8'));

export const sources = {
  fragrantica: 'https://www.fragrantica.com/awards2025/',
  niche: 'https://www.fragrantica.com/news/FRAGRANTICA-Readers-Choice-AWARDS-2025-WINNERS-24172.html',
  yusuf: 'https://yusufbhaifragrances.com/collections/best-sellers',
  yusufCatalog: 'https://yusufbhaifragrances.com/collections/perfumes?page=6',
  thera: 'https://revendedores.theracosmeticos.com.br/',
  promise: 'https://yusufbhaifragrances.com/products/promise',
  promiseNotes: 'https://n7cosmetics.co.uk/products/promise',
  promiseInspiration: 'https://www.fredericmalle.com/product/19566/54296/parfums/promise/by-dominique-ropion',
};

const original = [
  ['aventus','Aventus','Creed','Nicho','Frutado · amadeirado'],
  ['dior-homme-intense','Dior Homme Intense 2011','Dior','Designer','Atalcado · amadeirado'],
  ['terre','Terre d’Hermès','Hermès','Designer','Cítrico · amadeirado'],
  ['bleu','Bleu de Chanel Eau de Parfum','Chanel','Designer','Cítrico · amadeirado'],
  ['la-nuit','La Nuit de L’Homme','Yves Saint Laurent','Designer','Especiado · aromático'],
  ['naxos','XJ 1861 Naxos','Xerjoff','Nicho','Doce · aromático'],
  ['imagination','Imagination','Louis Vuitton','Designer','Cítrico · aromático'],
  ['dior-homme-parfum','Dior Homme Parfum 2014','Dior','Designer','Atalcado · amadeirado'],
  ['layton','Layton','Parfums de Marly','Nicho','Especiado · doce'],
  ['le-male','Le Male Le Parfum','Jean Paul Gaultier','Designer','Ambarado · doce'],
  ['hypnotic-poison','Hypnotic Poison','Dior','Designer','Doce · aveludado'],
  ['shalimar','Shalimar Eau de Parfum','Guerlain','Designer','Ambarado · especiado'],
  ['coco','Coco Mademoiselle','Chanel','Designer','Cítrico · floral'],
  ['mon-guerlain','Mon Guerlain','Guerlain','Designer','Aromático · doce'],
  ['alien','Alien','Mugler','Designer','Floral · ambarado'],
  ['delina','Delina','Parfums de Marly','Nicho','Floral · frutado'],
  ['dior-addict','Dior Addict','Dior','Designer','Floral · doce'],
  ['libre','Libre Le Parfum','Yves Saint Laurent','Designer','Floral · especiado'],
  ['interdit','L’Interdit Eau de Parfum Rouge','Givenchy','Designer','Floral · especiado'],
  ['portrait','Portrait of a Lady','Frédéric Malle','Nicho','Floral · ambarado'],
];

const yb = [
  ['yb-imagination','YB Imagination','Imagination · Louis Vuitton','Designer','Cítrico · aromático','imagination'],
  ['yb-sauvage','YB Sauvage','Sauvage · Dior','Designer','Aromático · especiado'],
  ['yb-baccarat','YB Baccarat Rouge 540','Baccarat Rouge 540 · Maison Francis Kurkdjian','Nicho','Ambarado · amadeirado'],
  ['yb-bleu','YB Bleu De','Bleu de Chanel · Chanel','Designer','Cítrico · amadeirado','bleu'],
  ['yb-ombre','YB Ombre Leather','Ombré Leather · Tom Ford','Designer','Couro · floral'],
  ['yb-oud-wood','YB Oud Wood','Oud Wood · Tom Ford','Designer','Amadeirado · especiado'],
  ['yb-sauvage-elixir','YB Sauvage Elixir','Sauvage Elixir · Dior','Designer','Especiado · amadeirado'],
  ['yb-tobacco','YB Tobacco Vanille','Tobacco Vanille · Tom Ford','Designer','Doce · especiado'],
  ['yb-imperial','YB Imperial Valley','Imperial Valley · Gissah','Nicho','Amadeirado · ambarado'],
  ['yb-oud-maracuja','YB Oud Maracuja','Oud Maracujá · Maison Crivelli','Nicho','Frutado · amadeirado'],
  ['yb-delina','YB Delina','Delina · Parfums de Marly','Nicho','Floral · frutado','delina'],
  ['yb-oud-ispahan','YB Oud Ispahan','Oud Ispahan · Dior','Designer','Floral · amadeirado'],
  ['yb-al-thair','YB Al Thair','Althaïr · Parfums de Marly','Nicho','Doce · ambarado'],
  ['yb-pacific','YB Pacific Chill','Pacific Chill · Louis Vuitton','Designer','Frutado · cítrico'],
  ['yb-afternoon','YB Afternoon Swim','Afternoon Swim · Louis Vuitton','Designer','Cítrico'],
  ['yb-bleu-exclusif','YB Bleu De L’Exclusif','Bleu de Chanel L’Exclusif · Chanel','Designer','Amadeirado · ambarado'],
  ['yb-crystal-saffron','YB Crystal Saffron','Crystal Saffron · Matière Première','Nicho','Especiado · ambarado'],
  ['yb-the-moon','YB The Moon','The Moon · Frédéric Malle','Nicho','Frutado · amadeirado'],
  ['yb-musc-ravageur','YB Musc Ravageur','Musc Ravageur · Frédéric Malle','Nicho','Ambarado · especiado'],
  ['yb-oud-cadenza','YB Oud Cadenza','Oud Cadenza · Maison Crivelli','Nicho','Amadeirado · ambarado'],
  ['yb-promise','YB Promise','Promise · Frédéric Malle','Nicho','Amadeirado · floral · ambarado'],
];

const brasil = [
  'Volcano','Hazor Gold','Bose','Hiero','Líber','Effie','Dã','Dhébora','Joás','Iraklia',
];

const niche = [
  ['blue-talisman-extrait','Blue Talisman Extrait','Ex Nihilo','Frutado · amadeirado'],
  ['blanche-bete-le','Blanche Bête Limited Edition','Les Liquides Imaginaires','Floral · aveludado'],
  ['bois-imperial-extrait','Bois Impérial Extrait','Essential Parfums','Amadeirado · especiado'],
  ['rabbit','Rabbit','Zoologist','Doce · especiado'],
  ['narcotic-delight','Narcotic Delight','Initio','Frutado · ambarado'],
  ['tubereuse-astrale','Tubéreuse Astrale','Maison Crivelli','Floral · aveludado'],
  ['deified','Deified Tony Iommi','Xerjoff','Couro · especiado'],
  ['il-padrino','Il Padrino','Sospiro','Doce · ambarado'],
  ['vanille-havane-cuir','Vanille Havane Cuir des Abysses','Les Indémodables','Couro · doce'],
  ['alexandria-ii-anniversary','Alexandria II Anniversary','Xerjoff','Amadeirado · ambarado'],
];

const profiles = {
  'yb-promise': {
    top:['Maçã','Pimenta-rosa','Alecrim'], heart:['Rosa turca','Rosa búlgara','Cravo'],
    base:['Patchouli','Ambroxan','Lábdano','Cipriol'], url:sources.promiseNotes,
    label:'Perfil publicado pelo revendedor, conferido com a fragrância de referência.',
    strengths:{ woody:92, amber:84, floral:79, spice:66, fruit:44, velvet:32, citrus:0, sweet:22 },
  },
  'blue-talisman-extrait': {
    top:['Pera','Bergamota'], heart:['Flor de laranjeira','Jasmim'],
    base:['Sândalo','Baunilha','Almíscar','Ambrofix','Madeiras ambaradas'],
    url:'https://us.ex-nihilo-paris.com/products/blue-talisman-extrait',
    strengths:{ woody:82, amber:70, floral:68, spice:8, fruit:70, velvet:75, citrus:45, sweet:59 },
  },
  'bois-imperial-extrait': {
    top:['Pimenta-preta','Pimenta timut'], heart:['Absoluto de rosa','Cedro do Atlas'],
    base:['Bálsamo de abeto','Lábdano','Acorde de couro'],
    url:'https://www.essentialparfums.com/en-gb/pages/quentin-bisch',
    strengths:{ woody:96, amber:78, floral:50, spice:88, fruit:12, velvet:29, citrus:15, sweet:20 },
  },
  imagination: {
    top:['Cidra','Bergamota','Laranja'], heart:['Néroli','Gengibre','Canela'],
    base:['Chá preto','Ambroxan','Madeira de guaiaco','Olíbano'],
    url:'https://www.fragrantica.com/perfume/Louis-Vuitton/Imagination-67370.html',
    label:'Notas catalogadas pela Fragrantica.',
    strengths:{ woody:47, amber:46, floral:21, spice:53, fruit:25, velvet:19, citrus:95, sweet:13 },
  },
  aventus: {
    top:['Bergamota','Groselha preta','Maçã'], heart:['Abacaxi','Patchouli','Jasmim'],
    base:['Bétula','Almíscar','Musgo de carvalho','Ambroxan'],
    url:'https://creedboutique.com/products/aventus',
    label:'Notas selecionadas da ficha da marca.',
    strengths:{ woody:85, amber:31, floral:18, spice:16, fruit:88, velvet:37, citrus:50, sweet:32 },
  },
  naxos: {
    top:['Bergamota','Limão','Lavanda'], heart:['Mel','Canela','Jasmim','Cashmeran'],
    base:['Tabaco','Fava tonka','Baunilha'],
    label:'Seleção editorial de notas. A confirmar com a ficha do fornecedor.',
    strengths:{ woody:28, amber:72, floral:32, spice:73, fruit:14, velvet:70, citrus:44, sweet:94 },
  },
  delina: {
    top:['Lichia','Ruibarbo','Bergamota'], heart:['Rosa turca','Peônia','Baunilha'],
    base:['Almíscar','Cashmeran','Vetiver'],
    url:'https://parfums-de-marly.com/products/delina',label:'Notas selecionadas da ficha da marca.',
    strengths:{ woody:31, amber:25, floral:94, spice:17, fruit:79, velvet:73, citrus:32, sweet:62 },
  },
};

const axes = ['woody','amber','floral','spice','fruit','velvet','citrus','sweet'];
for (const [id, [url, top, heart, base, scores, label]] of Object.entries(verifiedNotes)) {
  profiles[id] = {
    url, top:top ? top.split('|') : [], heart:heart ? heart.split('|') : [], base:base ? base.split('|') : [],
    label:label ?? 'Notas selecionadas da ficha da marca.',
    strengths:Object.fromEntries(axes.map((axis,i)=>[axis,scores[i]])),
  };
}

const noteLabels = {
  brand:'Notas publicadas pela marca.',
  database:'Notas catalogadas pela Fragrantica.',
  editorial:'Notas da marca organizadas em camadas pela curadoria.',
};

for (const {slug,notesUrl,top,heart,base,strengths,group} of expandedDecants) {
  profiles[slug]={top,heart,base,strengths,url:notesUrl,label:group==='Designer'?noteLabels.database:noteLabels.brand};
}
for (const {slug,notesSource,origin,top,heart,base,strengths} of expandedNiche) {
  profiles[slug]={top,heart,base,strengths,url:notesSource,label:noteLabels[origin]};
}

const ybReferences = {
  'yb-sauvage':'reference-sauvage-edt',
  'yb-baccarat':'reference-baccarat',
  'yb-ombre':'reference-ombre',
  'yb-oud-wood':'reference-oud-wood',
  'yb-sauvage-elixir':'dior-sauvage-elixir',
  'yb-tobacco':'reference-tobacco',
  'yb-imperial':'reference-imperial',
  'yb-oud-maracuja':'crivelli-oud-maracuja',
  'yb-oud-ispahan':'reference-oud-ispahan',
  'yb-al-thair':'reference-althair',
  'yb-pacific':'reference-pacific',
  'yb-afternoon':'reference-afternoon',
  'yb-bleu-exclusif':'reference-bleu-exclusif',
  'yb-crystal-saffron':'matiere-crystal-saffron',
  'yb-the-moon':'reference-the-moon',
  'yb-musc-ravageur':'malle-musc-ravageur',
  'yb-oud-cadenza':'reference-oud-cadenza',
};

const ybReferenceEditions = {
  'yb-sauvage':'Sauvage Eau de Toilette · Dior',
  'yb-ombre':'Ombré Leather Eau de Parfum · Tom Ford',
  'yb-baccarat':'Baccarat Rouge 540 Eau de Parfum · Maison Francis Kurkdjian',
};

const pictures = JSON.parse(readFileSync(new URL('./product-images.json', import.meta.url), 'utf8'));
const prices = JSON.parse(readFileSync(new URL('./prices.json', import.meta.url), 'utf8'));

const formats = {
  decantes: [
    { id:'1', label:'1 ml' }, { id:'2', label:'2 ml' }, { id:'5', label:'5 ml' },
    { id:'10', label:'10 ml' }, { id:'travel', label:'Travel size' },
  ],
  dupes: [ { id:'bottle', label:'Frasco' } ],
  nichos: [ { id:'bottle', label:'Frasco' } ],
};

const altBySource = {
  fragrantica:'Fragrantica Community Awards 2025',
  niche:'Fragrantica · Nicho 2025',
  yusuf:'Yusuf Bhai · Best Sellers',
  yusufCatalog:'Yusuf Bhai · Catálogo da casa',
  thera:'Thera · Seleção de mais vendidos',
  promise:'Yusuf Bhai · Ficha oficial',
};

function entry(values) {
  const { slug, category, source, ...rest } = values;
  const scent = rest.profile ?? profiles[slug] ?? null;
  const id = category === 'decantes' && slug.startsWith('yb-') ? `decant-${slug}` : slug;
  return {
    id,
    category,
    orderOnly:category==='nichos' ? true : undefined,
    source: typeof source==='string' ? { name:altBySource[source], url:sources[source] } : source,
    variants: formats[category].map(v => {
      const cents = prices[id]?.[v.id];
      return { ...v, priceCents:Number.isSafeInteger(cents) && cents>=0 ? cents : null };
    }),
    ...rest,
    image: rest.image ?? pictures[slug]?.src,
    imageSource: rest.imageSource ?? pictures[slug]?.url,
    imageContain: rest.imageContain ?? pictures[slug]?.contain,
    profile: scent,
  };
}

const makeYb = ([slug,name,reference,group,family,originalSlug], category) => {
  const isPromise = slug === 'yb-promise';
  const catalogOnly = ['yb-the-moon','yb-musc-ravageur','yb-oud-cadenza'].includes(slug);
  const referenceProfile=profiles[originalSlug ?? ybReferences[slug]];
  const profile=profiles[slug] ?? (referenceProfile?{...referenceProfile,referenceName:ybReferenceEditions[slug]??reference}:null);
  return entry({ slug,name,brand:'Yusuf Bhai',category,group:category==='decantes'?'Yusuf Bhai':group,
    source:isPromise?'promise':catalogOnly?'yusufCatalog':'yusuf',reference,family:family??null,profile,
    video:isPromise ? { url:'/assets/promise-web.mp4', poster:'/assets/promise-poster.webp', captions:true } : undefined,
    image:reference ? '/assets/yb.png' : undefined, imageContain:Boolean(reference),
    imageSource:reference ? (isPromise?sources.promise:'https://yusufbhaifragrances.com/products/yb-oud-maracuja') : undefined,
    sharedBottle:Boolean(reference) });
};

const ybDecants = ['yb-promise','yb-imagination','yb-sauvage','yb-baccarat','yb-bleu','yb-ombre',
  'yb-oud-wood','yb-oud-maracuja','yb-delina','yb-pacific'].map(slug => makeYb(yb.find(row=>row[0]===slug),'decantes'));

const addedDecants = expandedDecants.map(({slug,name,brand,group,family,url,imageSource})=>entry({
  slug,name,brand,group,family,category:'decantes',image:`/assets/${slug}.webp`,imageSource,imageContain:true,
  source:{ name:'Ficha oficial da marca',url },
  counterpartId:group==='Árabes' ? `frasco-${slug}` : undefined,
}));

const arabBottles = [
  ['rasasi-hawas-for-him','Hawas for Him','Rasasi','Aromático · aquático'],
  ['french-avenue-spectre-ghost','Spectre Ghost','French Avenue','Especiado · ambarado'],
].map(([slug,name,brand,family])=>entry({
  slug,name,brand,family,category:'dupes',group:'Árabes',concentration:'Eau de Parfum',
  source:{name:'Ficha oficial da marca',url:profiles[slug].url},
}));

const newArabBottles = expandedArabBottles.map(({slug,name,brand,family,url,concentration,comparison,top,heart,base,strengths})=>entry({
  slug,name,brand,family,concentration,comparison,category:'dupes',group:'Árabes',
  image:`/assets/${slug}.webp`,imageSource:url,imageContain:true,
  source:{name:'Ficha oficial da marca',url},
  profile:{top,heart,base,strengths,url,label:noteLabels.brand},
}));

const pairedArabBottles = addedDecants.filter(p=>p.group==='Árabes').map(decant=>entry({
  slug:decant.counterpartId,
  name:decant.name,brand:decant.brand,family:decant.family,group:decant.group,category:'dupes',
  image:decant.image,imageSource:decant.imageSource,imageContain:decant.imageContain,
  source:decant.source,profile:decant.profile,counterpartId:decant.id,
}));

function nicheSelection(category) {
  return expandedNiche.map(({slug,name,brand,family,url,imageSource})=>entry({
    slug:category==='decantes'?`decant-${slug}`:slug,
    name,brand,family,category,group:'Nicho',image:`/assets/${slug}.webp`,imageSource,imageContain:true,
    counterpartId:category==='decantes'?slug:`decant-${slug}`,
    source:{name:'Ficha oficial da marca',url},
    profile:profiles[slug],
  }));
}

export const products = [
  ...original.map(([slug,name,brand,group,family])=>entry({slug,name,brand,group,family,category:'decantes',source:'fragrantica'})),
  ...ybDecants,
  ...addedDecants,
  ...nicheSelection('decantes'),
  ...yb.map(row=>makeYb(row,'dupes')),
  ...brasil.map((name,i)=>entry({slug:`thera-${i+1}`,name,brand:'Thera Cosméticos',group:'Brasil',category:'dupes',source:'thera'})),
  ...newArabBottles,
  ...arabBottles,
  ...pairedArabBottles,
  ...nicheSelection('nichos'),
  ...niche.map(([slug,name,brand,family],i)=>entry({slug,name,brand,group:'Nicho',family,category:'nichos',source:'niche',communityPosition:i+1})),
];
