import { impressionVoteKey } from './fragrance-impressions.js';

const pages={
  faq:{
    pt:'Perguntas frequentes',en:'Frequently asked questions',
    intro:['Sobre os perfumes, os formatos e a demonstração da loja.','About the fragrances, available formats, and store demo.'],
  },
  privacidade:{
    pt:'Privacidade',en:'Privacy',
    intro:['Como esta versão usa dados no navegador e em solicitações locais.','How this version uses browser data and local enquiries.'],
  },
  termos:{
    pt:'Termos e avisos',en:'Terms and notices',
    intro:['Condições da prévia e informações sobre as fichas do catálogo.','Preview terms and information about our catalogue listings.'],
  },
};

const questionRows=[
  ['O que é um decante?','What is a decant?',
    'É uma amostra de perfume em um atomizador separado. A foto da ficha identifica o perfume de origem. Os formatos exibidos são 1, 2, 5 e 10 ml e Travel size. O volume do Travel size é confirmado na cotação.',
    'It is a fragrance sample in a separate atomiser. The product photo identifies the source fragrance. The catalogue shows 1, 2, 5 and 10 ml sizes and a Travel size. Travel size volume is confirmed with the quote.'],
  ['Como funciona um frasco sob encomenda?','How does a special-order bottle work?',
    'Os frascos de nicho são sob encomenda. A equipe precisa confirmar disponibilidade, preço total e prazo antes de concluir uma compra. A sacola organiza os itens que você quer consultar.',
    'Niche full bottles are offered by special order. Availability, total price and lead time need to be confirmed before a purchase is completed. The bag lets you select the items you want to enquire about.'],
  ['O que significa “inspirado em”?','What does “inspired by” mean?',
    'A marca da ficha identifica a casa do perfume exibido. A referência indica a fragrância usada na comparação olfativa. Quando a pirâmide vem da fragrância de referência, a ficha traz o nome e a fonte desse perfil.',
    'The house shown in the listing identifies the fragrance on display. The reference identifies the scent used for comparison. When the pyramid comes from the reference fragrance, the listing identifies it and links to the source.'],
  ['Como devo interpretar as notas e os gráficos?','How should I read the notes and charts?',
    'A pirâmide descreve as impressões de saída, coração e fundo. A roda e as barras comparam acordes por leitura editorial. Para ingredientes, alergênicos e instruções de segurança, consulte o rótulo do produto.',
    'The pyramid describes top, heart and base impressions. The wheel and bars compare accords using an editorial assessment. For ingredients, allergens and safety instructions, consult the product label.'],
  ['Posso comprar ou receber um envio desta versão?','Can I buy or arrange delivery through this version?',
    'A versão pública permite explorar o catálogo e simular pedidos. Preço final, frete, impostos e prazo devem ser confirmados antes de qualquer compra. A prévia não aceita pagamento nem envia mercadorias. O pagamento pela Stripe está em preparação.',
    'The public preview lets you browse the catalogue and try a demo order. The final price, shipping, taxes and lead time must be confirmed before purchase. The preview takes no payments and dispatches no goods. Stripe payments are being prepared.'],
  ['A loja envia ao Brasil, EUA, União Europeia ou Dubai?','Do you ship to Brazil, the US, the EU or Dubai?',
    'Nenhum destino comercial está habilitado nesta prévia. A abertura de cada mercado depende da operação do vendedor, das regras do produto e das rotas de entrega disponíveis.',
    'Commercial delivery is disabled for all destinations in this preview. Each market can open once seller operations, product requirements and delivery routes are confirmed.'],
  ['Como funcionam cancelamentos e devoluções?','How do cancellations and returns work?',
    'Uma simulação não gera cobrança nem contrato de compra. Para futuras vendas, as condições e o canal de atendimento serão apresentados antes do pagamento, com os direitos aplicáveis ao destino.',
    'A demo order creates no charge or purchase contract. For future sales, terms and support details will be shown before payment, together with the applicable destination rights.'],
  ['O consultor olfativo usa meus dados?','Does the scent guide use my data?',
    'O teste usa suas respostas e o catálogo da loja. As respostas e o saldo de consultas ficam no navegador. As pesquisas não são enviadas a um serviço de inteligência artificial.',
    'The quiz uses your answers and the store catalogue. Your answers and query allowance stay in your browser. Searches are not sent to an AI service.'],
];

const labels={
  faq:['FAQ','FAQ'],
  privacidade:['Privacidade','Privacy'],
  termos:['Termos e avisos','Terms and notices'],
};

export function policyTitle(page,lang) {
  return Object.hasOwn(pages,page)?pages[page][lang]:undefined;
}

export function policyMarkup(page,{lang,preview,stripeTest}) {
  const words=pages[page];
  const tr=(pt,en)=>lang==='en'?en:pt;
  const heading=(pt,en)=>'<h2>'+tr(pt,en)+'</h2>';
  const para=(pt,en)=>'<p>'+tr(pt,en)+'</p>';
  let content;
  if(page==='faq'){
    content=questionRows.map(([pt,en,answerPt,answerEn])=>'<details class="faq-item"><summary>'+tr(pt,en)+'</summary>'+para(answerPt,answerEn)+'</details>').join('');
  }else if(page==='privacidade'){
    content=heading('Dados no navegador','Browser storage')+
      para('A loja guarda o idioma e o tema escolhidos, os itens da sacola, as respostas do teste olfativo, o saldo de consultas e seus votos nas fichas. Esses dados ficam neste navegador e podem ser apagados abaixo.','The store saves your selected language and theme, bag items, scent quiz answers, remaining searches and your votes on fragrance pages. This data stays in this browser and can be cleared below.')+
      para('O site da loja carrega os próprios arquivos e não inclui pixels publicitários nem ferramentas de análise de visitantes. As buscas do consultor permanecem no navegador.','The store serves its own files and includes no advertising pixels or visitor analytics tools. Scent guide searches stay in the browser.')+
      heading('Acesso e solicitações','Access and enquiries')+
      (preview?para('A prévia pública usa Cloudflare para disponibilizar o link. O serviço trata dados técnicos de conexão para operar e proteger o acesso. A prévia não oferece formulário de contato nem salva pedidos.','The public preview uses Cloudflare to deliver the link. The service processes technical connection data to operate and secure access. The preview offers no contact form and saves no orders.'):
      para('Na versão local, enviar uma solicitação registra nome, e-mail e seleção de itens no computador que hospeda a loja. Os dados servem para consultar preço, disponibilidade e entrega. O formulário não recebe dados de cartão.','In the local version, submitting an enquiry saves your name, email and selected items on the computer hosting the store. This information is used to enquire about price, availability and delivery. The form takes no card information.'))+
      para('O canal de atendimento e de privacidade do vendedor será informado antes da abertura de pedidos públicos.','The seller’s support and privacy contact will be shown before public orders open.')+
      (stripeTest?heading('Stripe em modo teste','Stripe test mode')+
      para('Ao abrir o teste de pagamento, você será direcionado à Stripe, que processa os dados informados nessa página. Use somente dados fictícios. O site guarda os itens, o valor simulado e a referência da sessão para confirmar o teste.','When you open a test checkout, Stripe processes the information entered on its page. Use only fictitious data. This website stores the items, simulated amount and session reference to verify the test.'):'')+
      '<p><a class="inline-link" href="https://stripe.com/privacy">'+tr('Privacidade da Stripe','Stripe privacy policy')+'</a></p>'+
      heading('Limpar dados deste navegador','Clear data from this browser')+
      para('A ação remove as preferências, a sacola, o perfil, a contagem do consultor e os votos nas fichas neste navegador. Em um computador com a versão local, use o atendimento do operador para tratar solicitações já salvas.','This clears preferences, the bag, the scent profile, the guide counter and fragrance votes in this browser. For requests already saved on a computer running the local store, contact that operator.')+
      '<button type="button" class="button" data-clear-shop-storage>'+tr('Limpar dados deste navegador','Clear data from this browser')+'</button><p class="policy-status" role="status" hidden></p>';
  }else{
    content=heading('Uso da prévia','Using the preview')+
      para('Esta versão apresenta o catálogo e o consultor olfativo. Na prévia pública, a sacola termina em simulação. Uma solicitação na versão local é um pedido de cotação. Compras futuras dependem da confirmação de preço total, disponibilidade, prazo de envio e condições de venda.','This version presents the catalogue and scent guide. In the public preview, the bag leads to a demo order. An enquiry in the local version is a request for a quote. Future purchases depend on confirmation of total price, availability, shipping time and sale terms.')+
      heading('Marcas, fotos e referências','Brands, photos and references')+
      para('Os nomes e as marcas identificam os perfumes exibidos ou as referências olfativas. A ficha aponta a marca do produto, a fonte da foto e a fonte das notas quando disponíveis. As imagens dos frascos identificam a fragrância. Decantes são apresentados em atomizador separado.','Names and marks identify the fragrances shown or their scent references. The listing identifies the product house and links to photo and note sources where available. Bottle images identify the fragrance. Decants are presented in a separate atomiser.')+
      para('As leituras de intensidade, textura e afinidade são estimativas editoriais. Para o uso do produto, siga o rótulo e as orientações do fabricante.','Accord intensity, texture and scent matches are editorial estimates. For product use, follow the label and manufacturer instructions.')+
      para('O filme do YB Promise usa narração sintética e trilha original produzida para esta prévia.','The YB Promise film uses synthetic narration and an original score produced for this preview.')+
      heading('Condições de venda','Sale terms')+
      para('O vendedor responsável, os destinos atendidos, os custos, os prazos e o atendimento serão apresentados antes da abertura de compras. As condições de venda devem respeitar os direitos obrigatórios do consumidor.','The responsible seller, available destinations, costs, lead times and support details will be shown before purchases open. Sale terms must respect mandatory consumer rights.');
  }

  return '<section class="catalog-banner"><div class="wrap"><p class="kicker">Best of Perfumary</p><h1>'+
    words[lang]+'</h1><p>'+tr(...words.intro)+'</p></div></section><div class="wrap policy-page"><div class="policy-content">'+
    content+'</div><nav class="policy-nav" aria-label="'+tr('Informações da loja','Store information')+'">'+
    Object.entries(labels).filter(([id])=>id!==page).map(([id,label])=>'<a class="inline-link" data-route href="/'+id+'">'+tr(...label)+'</a>').join('')+
    '</nav></div>';
}

export function clearShopStorage() {
  try { sessionStorage.removeItem('bop-stripe-test-attempt'); } catch {}
  for(const key of ['bop-theme','bop-lang','bop-cart-v1','bop-scent-profile-v1','bop-scent-guide-uses-v1',impressionVoteKey]) {
    localStorage.removeItem(key);
  }
}
