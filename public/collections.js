// Shared by the browser (store.js) and the server (page titles and meta tags).
export const collection = {
  decantes: { title:'Decantes', short:'De grife a nicho, sem pressa de escolher', description:'Alterne perfumes de grife, árabes e de nicho conforme o dia ou a noite.' },
  dupes: { title:'Dupes', short:'Explore inspirações e perfumes árabes', description:'Frascos inteiros para usar todos os dias, sem guardar para ocasiões raras.' },
  nichos: { title:'Nichos', short:'O frasco definitivo, sob encomenda', description:'Você escolhe o perfume de nicho e recebe o preço e o prazo antes de confirmar a encomenda.' },
};

export function productTitle(p, lang) {
  const name = p.category === 'decantes' ? (lang === 'en' ? `${p.name} decant` : `Decante ${p.name}`) : p.name;
  return `${name} · ${p.brand}`;
}
