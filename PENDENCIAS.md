# Pendências da Best of Perfumary

Revisão de 13/12/2026: loja rodando local, código lido, Lighthouse no celular e no desktop, telas em 1440 e 390 px. Marque cada item ao concluir e registre a data.

## Feito em 13/12/2026

- [x] O servidor entrega título, descrição e tags `og:` de cada página antes do JavaScript, em português ou inglês (`?lang=en`). Com `BOP_PREVIEW_HOST` definido, inclui também `canonical`, `hreflang` e `og:image` com endereço absoluto. Assim o link de um perfume no WhatsApp mostra o nome e o frasco. Código em `server.mjs` (`pageHead` e `withHead`).
- [x] Perfume ou perfil olfativo inexistente responde 404, e não mais 200.
- [x] `/robots.txt` publicado.
- [x] Botões PT/EN com nome acessível que inclui o texto visível ("PT, Português" e "EN, English").
- [x] Título da aba das fichas com a marca e o formato: "Decante Aventus · Creed · Best of Perfumary". O módulo `public/collections.js` é compartilhado entre o servidor e o navegador.
- [x] Descrição padrão da loja sem "assinatura olfativa".
- [x] Testes novos em `test/store.test.mjs` para títulos, `og:`, 404 e `robots.txt`.

## Alta: antes de vender

- [ ] **Preços.** `data/prices.json` está vazio e todos os produtos aparecem como "Sob consulta". Preencher em centavos por ID e formato (ver README).
- [ ] **Um só lugar para preços.** O preço do teste da Stripe está fixo em `stripe-checkout.mjs` (`testPrices`). Ao ativar a cobrança, ler de `data/prices.json`.
- [ ] **Compliance.** Itens de `COMPLIANCE.md`: fracionamento de decantes na Anvisa, uso das marcas nos "Inspirado em", direitos das fotos tiradas dos sites das marcas e LGPD.
- [ ] **Stripe ponta a ponta.** Seguir `STRIPE.md` com a conta verificada da empresa.
- [ ] **Modo de produção.** Hoje o Dockerfile força a prévia (`noindex`) e o servidor fora da prévia só aceita `localhost`. Definir o domínio de produção e, depois disso:
  - [ ] gerar o `sitemap.xml` a partir do catálogo;
  - [ ] acrescentar a linha `Sitemap:` ao `robots.txt`;
  - [ ] cadastrar o domínio no Search Console.

## Média: SEO e desempenho

- [ ] **Deslocamento de layout (CLS 0,894 em /decantes, celular).** A página mostra "Carregando o acervo…" e depois troca pelo catálogo inteiro, o que empurra o rodapé. Reservar a altura do conteúdo ou mostrar cartões vazios no lugar. O limite do Google para "bom" é 0,1.
- [ ] **`og:image` em WebP.** WhatsApp e outras redes podem não exibir WebP na prévia do link. Gerar JPG de 1200 × 630, pelo menos para a home e para os destaques.
- [ ] **Conteúdo só com JavaScript.** O Google renderiza, mas outros buscadores e assistentes de IA leem só o HTML. Avaliar entregar do servidor o texto principal da ficha (nome, marca, formatos e notas).
- [ ] **Ordem dos títulos.** No catálogo, os cartões usam `h3` logo depois do `h1`, sem `h2` (Lighthouse, acessibilidade 98).

## Média: design e texto

- [ ] **Acentos da fonte dos títulos.** A Cormorant Garamond (versão 4.001, a mesma do Google Fonts) desenha o acento das minúsculas alto e fino (ê, â, ô, é, ã). Em títulos grandes em português ele parece solto: "você", "fragrância", "Pirâmide". Não é defeito do arquivo, é o desenho da fonte. Decisão de marca: manter, ou trocar a fonte dos títulos. Na EB Garamond, por exemplo, o acento vai de 455 a 648 unidades; na Cormorant, de 471 a 730.
- [ ] **Texto da home fora das regras de redação.** "Encontre sua assinatura." é slogan, e "perfumes de nicho para guardar na memória" é enchimento. Reescrever com produto e fato concreto. Strings em `public/store.js` (função `home`) e `public/i18n.js`.
- [ ] **Pontos fortes e de atenção.** São gerados por modelo em `public/fragrance-impressions.js` e trazem maiúscula no meio da frase ("Se Maçã costuma incomodar você…", "quem busca Rosa turca"). Passar as notas para minúscula dentro da frase e revisar os modelos genéricos.
- [ ] **Dupes no celular.** O primeiro produto só aparece depois de quase duas telas de banner e filtros. Os filtros "Designer" e "Nicho" se misturam com as prateleiras Yusuf Bhai, Árabes e Brasil. Compactar o topo e rever os filtros.
- [ ] **Fotos com fundo branco ou claro** (Blue Talisman, Aventus) destoam dos cartões escuros. Padronizar o fundo.
- [ ] **Cabeçalho fixo** deixa ver o texto que passa por baixo ao rolar. Aumentar a opacidade ou o desfoque.
- [ ] **Frasco repetido.** Os 21 cartões Yusuf Bhai usam a mesma foto. Avaliar fotos próprias quando houver estoque.

## Baixa: código

- [ ] **Duas formas de tradução.** Convivem o dicionário de `public/i18n.js` e o `tr('pt','en')` escrito direto em `store.js` e `scent-guide.js`. Unificar em uma só.
- [ ] **Limite de pedidos global.** `ordersPerMinute` em `server.mjs` vale para todos os visitantes juntos, não por IP. Serve para a cotação local; rever se a cotação ficar pública.

## Como verificar

- `npm test` roda os testes do servidor, do catálogo e da Stripe.
- `BOP_PREVIEW=1 BOP_PREVIEW_HOST=preview.example.test PORT=4175 npm start` sobe a prévia com as tags absolutas. Confira com `curl -s http://127.0.0.1:4175/perfume/aventus | grep og:`.
- `npm run audit:browser` e `npm run audit:responsive` exigem Orca CLI e Playwright (ver README).
