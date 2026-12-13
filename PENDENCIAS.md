# Pendências da Best of Perfumary

Revisão de 13/12/2026: loja rodando local, código lido, Lighthouse no celular e no desktop, telas em 1440 e 390 px. Marque cada item ao concluir e registre a data.

## Feito em 13/12/2026

- [x] O servidor entrega título, descrição e tags `og:` de cada página antes do JavaScript, em português ou inglês (`?lang=en`). Com `BOP_PREVIEW_HOST` definido, inclui também `canonical`, `hreflang` e `og:image` com endereço absoluto. Assim o link de um perfume no WhatsApp mostra o nome e o frasco. Código em `server.mjs` (`pageHead` e `withHead`).
- [x] Perfume ou perfil olfativo inexistente responde 404, e não mais 200.
- [x] `/robots.txt` publicado.
- [x] Botões PT/EN com nome acessível que inclui o texto visível ("PT, Português" e "EN, English").
- [x] Título da aba das fichas com a marca e o formato: "Decante Aventus · Creed · Best of Perfumary". O módulo `public/collections.js` é compartilhado entre o servidor e o navegador.
- [x] Testes novos em `test/store.test.mjs` para títulos, `og:`, 404 e `robots.txt`.
- [x] Deslocamento de layout em /decantes no celular caiu de 0,894 para 0 (medido com 4G lento e CPU 4x). A faixa da prévia agora vem no HTML do servidor, e não depois do catálogo, e o conteúdo principal tem altura mínima de uma tela.
- [x] Ordem dos títulos no catálogo: o contador de resultados virou `h2`, com o mesmo visual.

## Alta: antes de vender

- [x] **Preços.** O cadastro de preços por formato passou para `/admin`. Preencher no painel os formatos que ainda aparecem como "Sob consulta".
- [x] **Um só lugar para preços** (13/12/2026). A vitrine e o teste da Stripe usam os preços do banco, editados em `/admin`. O teste usa a conta Dockplusai (EUA): o cartão foi validado de ponta a ponta em 13/12/2026, e o Pix depende de ativá-lo no sandbox; veja a decisão em `docs/ECOMMERCE.md`.
- [ ] **Roteiro do e-commerce.** Acompanhar as fases 2 (checkout e frete), 3 (operação e nota fiscal) e 4 (produção), além das decisões em aberto. [Roteiro do e-commerce](docs/ECOMMERCE.md)
- [ ] **Compliance.** Itens de `COMPLIANCE.md`: fracionamento de decantes na Anvisa, uso das marcas nos "Inspirado em", direitos das fotos tiradas dos sites das marcas e LGPD.
- [ ] **Stripe ponta a ponta.** Seguir `STRIPE.md` com a conta verificada da empresa.
- [ ] **Modo de produção.** Hoje o Dockerfile força a prévia (`noindex`) e o servidor fora da prévia só aceita `localhost`. Definir o domínio de produção e, depois disso:
  - [ ] gerar o `sitemap.xml` a partir do catálogo;
  - [ ] acrescentar a linha `Sitemap:` ao `robots.txt`;
  - [ ] cadastrar o domínio no Search Console.

## Média: SEO e desempenho

- [ ] **`og:image` em WebP.** WhatsApp e outras redes podem não exibir WebP na prévia do link. Gerar JPG de 1200 × 630, pelo menos para a home e para os destaques.
- [ ] **Conteúdo só com JavaScript.** O Google renderiza, mas outros buscadores e assistentes de IA leem só o HTML. Avaliar entregar do servidor o texto principal da ficha (nome, marca, formatos e notas).

## Média: design e texto

- [ ] **Copy da loja (home e descrições).** A primeira reescrita, de 13/12/2026, foi revertida: listava formatos de ml, contagens e o que cada ficha traz. Isso engessa a loja nessas informações e explica o óbvio. Critérios do Gustavo para a próxima versão:
  - não engessar com dados que mudam (formatos, quantidades, número de perguntas do teste);
  - não descrever o que o visitante entende sozinho;
  - texto em prosa;
  - partir de referências de copy de sites de perfumaria.

  Em 13/12/2026, Gustavo aprovou a descrição padrão da loja: "Decantes de perfumes importados, árabes e de nicho para conhecer na pele antes de comprar o frasco." Ela está em `public/index.html` e em `homeHead`, no `server.mjs`.

  Gustavo também aprovou a abertura da home (versão PT/EN em `public/i18n.js`): "Perfume se escolhe *na pele.*" e "Leve o decante, use por alguns dias e guarde o frasco para o perfume que não sair da sua cabeça." As referências usadas foram Scento, Tabs, Amyi, Surrender to Chance, Bloom e MicroPerfumes. Ainda em 13/12/2026, os textos das coleções e da seção do filme foram propostos pelo Codex e pelo Antigravity (via Orca) e aprovados na combinação abaixo. As frases que citavam marcas foram deixadas de fora, para não engessar.
  - Decantes: "De grife a nicho, sem pressa de escolher". No topo da coleção: "Alterne perfumes de grife, árabes e de nicho conforme o dia ou a noite."
  - Dupes: "Explore inspirações e perfumes árabes". No topo da coleção: "Frascos inteiros para usar todos os dias, sem guardar para ocasiões raras."
  - Nichos: "O frasco definitivo, sob encomenda". No topo da coleção: "Você escolhe o perfume de nicho e recebe o preço e o prazo antes de confirmar a encomenda."
  - Filme: "Inspirado em Promise, de Frédéric Malle", "YB *Promise*", "Não espere um floral leve…" e o botão "Conhecer YB Promise".

  Os cartões da Thera, que não têm família olfativa cadastrada, passaram a mostrar o grupo ("Brasil") como subtítulo, e não mais o texto da coleção. Em 13/12/2026, a pedido do Gustavo, todos os sobretítulos (`.kicker`) saíram do site. As marcas acima do nome do perfume ficam: são dado do produto, não sobretítulo. Na segunda rodada do Codex e do Antigravity, também aprovada em 13/12/2026, o bloco do teste olfativo passou a "Qual perfume *testar* primeiro?", sem frase de apoio; a seção de destaques, a "Perfumes que valem a *prova*", com o link "Ver a coleção de decantes"; e o segundo botão do topo, a "Ver o filme YB Promise". A home não tem mais texto pendente de revisão.

  As descrições por página geradas no servidor trazem só nome, marca e "inspirado em", que vêm do catálogo.

- [ ] **Acentos da fonte dos títulos.** A Cormorant Garamond (versão 4.001, a mesma do Google Fonts) desenha o acento das minúsculas alto e fino (ê, â, ô, é, ã). Em títulos grandes em português ele parece solto: "você", "fragrância", "Pirâmide". Não é defeito do arquivo, é o desenho da fonte. Decisão de marca: manter, ou trocar a fonte dos títulos. Na EB Garamond, por exemplo, o acento vai de 455 a 648 unidades; na Cormorant, de 471 a 730.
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
