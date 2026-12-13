# Best of Perfumary

Loja em português brasileiro e inglês, com temas claro e escuro, e três abas de catálogo. O logo original, o favicon, as fotos de frascos e o filme do YB Promise estão incluídos. Idioma e tema ficam salvos no navegador.

## Abrir

No Mac, abra **Abrir a loja.command**. Para iniciar pelo terminal, use `npm start` com Node.js 22.13 ou mais recente e acesse http://127.0.0.1:4173. A prévia e a cotação local usam Node.js e SQLite nativos. Para o modo Stripe e para rodar todos os testes, instale a dependência fixada com `npm ci --ignore-scripts`.

O servidor local registra solicitações em `data/orders.sqlite`. Consulte-as com `npm run orders`. A sacola permite escolher formatos e quantidades. O formulário salva uma solicitação com código de protocolo para confirmar estoque, preço e entrega. O catálogo começa sob consulta. A aprovação de estoque, o pagamento, o cálculo de frete, e as mensagens de confirmação exigem configuração comercial. A vitrine pública pode ser publicada como demonstração.

## Catálogo inicial

| Aba | Seleção |
|---|---|
| Decantes | 20 fragrâncias da votação Fragrantica 2025, 10 da Yusuf Bhai, 40 da expansão anterior e 10 da seleção de nicho. Formatos de 1, 2, 5 e 10 ml e Travel size. |
| Dupes | 20 inspirações Yusuf Bhai, sendo 17 da vitrine Best Sellers e três do catálogo da casa, mais o Promise da campanha. Dez inspirações brasileiras da Thera e 31 frascos árabes, incluindo Supremacy Collector’s Edition da Afnan, Hawas for Him, Spectre Ghost, Maison Asrar e Arabiyat Prestige. |
| Nichos | 10 fragrâncias da votação da Fragrantica de 2025 e 10 da seleção editorial de cinco casas. Todos os frascos são sob encomenda. |

A Fragrantica publica votos. A vitrine da Yusuf Bhai identifica a seleção Best Sellers e a Thera identifica os produtos de sua seleção de revenda. O site usa esses recortes como origem da seleção e exibe links nas fichas. Designer é usado para a perfumaria de casas de moda ou beleza, em distinção à curadoria de nicho.

## Expansão dos decantes

| Grupo | Marca | Cinco adições |
|---|---|---|
| Designer | Dior | Sauvage Eau de Parfum, Sauvage Elixir, Fahrenheit Eau de Toilette, J’adore Eau de Parfum, Miss Dior Eau de Parfum (2021) |
| Designer | Chanel | Platinum Égoïste Eau de Toilette, Allure Homme Sport Eau de Toilette, Chance Eau Tendre Eau de Toilette, N°5 Eau de Parfum, Gabrielle Chanel Eau de Parfum |
| Designer | Armani | Acqua di Giò Eau de Toilette, Acqua di Giò Profondo Eau de Parfum (2020), Stronger With You Intensely, Sì Eau de Parfum, My Way Eau de Parfum |
| Árabes | Lattafa | Khamrah, Yara, Asad, Eclaire, Bade’e Al Oud Oud for Glory |
| Árabes | Afnan | 9 PM, 9 AM Dive, Turathi Blue, Supremacy Not Only Intense, 9 PM Rebel |
| Árabes | Armaf | Club de Nuit Intense Man Eau de Toilette, Sillage, Milestone, Iconic, Untold |
| Árabes | Orientica | Amber Rouge, Royal Amber, Oud Saffron, Velvet Gold, Xclusif Oud Bleu |
| Importados | Mykonos | Reflection, Aphrodite, Royal Ispahan, California, Utopia, todos Extrait de Parfum |

As 40 adições são distintas das fichas que já existiam. A seleção foi feita para o catálogo da loja. As fontes das fotos e das notas aparecem nas fichas. Os gráficos de intensidade representam curadoria editorial. A Mykonos é uma casa indonésia.

## Frascos árabes

Em **Dupes → Árabes**, Lattafa, Afnan, Armaf e Orientica têm frascos inteiros para os 20 perfumes disponíveis em decantes, com links entre os formatos. A seleção inclui também o Supremacy Collector’s Edition da Afnan, Regent, Belgravia, Vanguard, Legacy e Vanilla Voyage da Maison Asrar e Marwa, Mahd Al Dhahab e Al Noor da Arabiyat Prestige. As fichas mostram fotos das edições e notas publicadas pelas casas. Absolu Aventus aparece apenas como comparação editorial na ficha do Collector’s Edition.

## Seleção de nicho

| Casa | Fragrâncias em frasco sob encomenda e em decante |
|---|---|
| Maison Crivelli | Oud Maracujá e Hibiscus Mahajád |
| Amouage | Guidance e Reflection Man |
| Boadicea the Victorious | Blue Sapphire e Valiant |
| Matière Première | Encens Suave Eau de Parfum e Crystal Saffron Eau de Parfum |
| Frédéric Malle | Promise e Musc Ravageur |

As fichas de frasco e decante desta seleção se conectam pelo formato alternativo. A solicitação de frasco serve para confirmar preço e prazo antes da compra. A seleção se baseia nas casas mencionadas e nas referências da loja. O catálogo de nicho anterior continua disponível.

## Painel admin

Crie o usuário com `npm run admin:user -- email`, substituindo `email` pelo endereço da pessoa. O comando recebe a senha pela entrada padrão (stdin) e aceita de 15 a 128 caracteres. No Bash ou Zsh, digite a senha sem exibi-la no terminal e pressione Enter.

```sh
read -rs P
printf '%s\n' "$P" | npm run admin:user -- pessoa@example.com
unset P
```

Com `npm start` rodando, abra http://127.0.0.1:4173/admin e entre com o e-mail e a senha. No painel, cadastre produtos e fotos, edite preços e estoque por formato e publique as fichas. As alterações no catálogo aparecem na loja sem reiniciar o servidor.

O catálogo inicial de `data/catalog.mjs` e dos JSONs de `data/` serve apenas para preencher um banco vazio. A loja passa a ler produtos, preços e estoque de `data/store.sqlite`. Para criar uma cópia local do banco em um arquivo novo, use `npm run backup -- backup-loja.sqlite`.

## Plano para os próximos Yusuf Bhai

1. Registrar a versão e o volume comercializados, a origem do estoque e a página oficial. Associar a inspiração quando a marca a declarar.
2. Conferir a foto do frasco e registrar saída, coração e fundo, com fonte na ficha. Quando as notas vêm do perfume de referência, identificar essa origem no produto.
3. Avaliar a amostra e ajustar as oito dimensões editoriais. A grade diferencia acordes como amadeirado, floral e especiado de textura percebida como aveludada. As notas e a avaliação editorial ficam separadas.
4. Produzir um vídeo vertical de até 20 segundos, partindo da foto do frasco, com as notas nos planos, locução em PT-BR e trilha. Acrescentar o MP4 e a capa à propriedade `video` do produto. A ficha passa a mostrar o botão de reprodução.
5. Testar no celular e no desktop. Cadastrar estoque e preço antes de disponibilizar cobrança.

## Arquivos

- `public/` contém a loja, a marca, fontes locais e mídia.
- `data/catalog.mjs` descreve o catálogo, categorias e fichas. `data/verified-notes.mjs` concentra perfis com fontes.
- `data/prices.json` contém os preços da semente. `data/store.sqlite` guarda o catálogo da loja e `data/orders.sqlite` guarda as solicitações de cotação locais.
- `data/product-images.json` relaciona a foto do frasco à versão do perfume e guarda a fonte exibida na ficha. As inspirações Yusuf Bhai usam o frasco padrão oficial. Para criações autorais, associe uma foto própria ao cadastrar um produto sem referência a outra fragrância.
- As 80 fichas de decantes e as 20 de nicho têm fotos do frasco correspondente. A amostra do decante vai em atomizador separado. Os 10 dupes brasileiros usam imagens identificadas como editoriais.
- `data/expanded-decants.json` contém as 40 adições, suas fontes e seus perfis olfativos.
- `data/expanded-niche.json` contém as 10 fragrâncias de nicho que também aparecem como decantes, com fontes e notas.
- As 162 fichas têm pirâmide, fonte, gráficos de acordes, pontos fortes e pontos de atenção. Os pontos são leituras editoriais do perfil e os votos ficam no navegador. Nas inspirações em que se usa a pirâmide de referência, a ficha identifica o perfume que serviu de base. Os testes exigem as três camadas e os oito acordes para todas as fichas.
- O filme `public/assets/promise-web.mp4` tem 20 segundos, vídeo vertical em 1080p, som em português brasileiro e opções de legendas em português e inglês. A mídia é solicitada somente quando o visitante abre o player.

## Prévia e auditoria

`BOP_PREVIEW=1 npm start` inicia a demonstração sem formulário de contato nem acesso ao banco de pedidos. `npm test` executa os testes automatizados do servidor. Com a prévia local na porta 4175 e o Orca CLI disponível, `npm run audit:browser` verifica os controles e fluxos no navegador. Consulte [AUDITORIA.md](AUDITORIA.md) para a cobertura e os limites desta revisão.

Com Playwright e os navegadores Chromium e WebKit disponíveis, `BOP_AUDIT_URL=http://127.0.0.1:4174 npm run audit:responsive` verifica o layout em 12 tamanhos. Use a URL da sua instância em modo de prévia. Playwright é necessário apenas para rodar esta auditoria.

O [perfil olfativo](PERFIL-OLFATIVO.md) fica em `/perfil-olfativo`. O questionário e o consultor usam o catálogo e funcionam no navegador em PT/EN.

A FAQ, a privacidade e os avisos da prévia ficam em `/faq`, `/privacidade` e `/termos`. Consulte [COMPLIANCE.md](COMPLIANCE.md) para os requisitos pesquisados de lançamento no Brasil, nos EUA, na União Europeia e em Dubai.

O [guia do Stripe Checkout](STRIPE.md) documenta o Sandbox local, a verificação dos pagamentos e as validações que ainda precisam ocorrer antes da cobrança comercial.

## Publicar no Dokploy

A [configuração para Dokploy](DOKPLOY.md) inclui Dockerfile, Compose, healthcheck, teste da vitrine e procedimento de rollback. Veja a [auditoria final e o mapa de melhorias](AUDITORIA.md).

As tarefas abertas, por prioridade, estão em [PENDENCIAS.md](PENDENCIAS.md).
