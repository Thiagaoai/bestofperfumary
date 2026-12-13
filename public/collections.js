// Shared by the browser (store.js) and the server (page titles and meta tags).
export const collection = {
  decantes: { title:'Decantes', short:'1 a 10 ml e Travel size', description:'Experimente perfumes de grife, árabes, de nicho e outros importados, além da seleção Yusuf Bhai, em 1, 2, 5 ou 10 ml e Travel size.' },
  dupes: { title:'Dupes', short:'Inspirações e perfumaria árabe', description:'Explore as interpretações da Yusuf Bhai, os perfumes brasileiros da Thera e a seleção árabe em frasco.' },
  nichos: { title:'Nichos', short:'Frascos sob encomenda', description:'Perfumaria de nicho das nossas casas selecionadas e da votação da Fragrantica. Todos os frascos são sob encomenda.' },
};

export function productTitle(p, lang) {
  const name = p.category === 'decantes' ? (lang === 'en' ? `${p.name} decant` : `Decante ${p.name}`) : p.name;
  return `${name} · ${p.brand}`;
}
