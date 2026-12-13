# Auditoria da Best of Perfumary

## Fluxo visual

![Seis capturas da abertura, do catálogo, da ficha e da simulação de pedido](auditoria/fluxo-da-loja.jpg)

1. **Abertura em português.** O recorte móvel mantém o frasco no enquadramento e as chamadas ficam visíveis. O atalho de teclado leva diretamente ao conteúdo principal.
2. **Modo claro em inglês.** Idioma e tema persistem após recarregar. Os pares amostrados de texto com fundo, botões e contornos de foco ficaram entre 6,78 e 16,33 nas áreas de cor sólida verificadas.
3. **Catálogo.** Os filtros e as ordenações respondem à seleção. As buscas aceitam notas em português e inglês. O contorno interno preserva a indicação de foco nas fotos dos cartões, inclusive com os cantos arredondados.
4. **Ficha e formato.** A ficha mostra o frasco, os formatos disponíveis e a origem das fotos e notas. O teste verificou reflow a 320 e 390 px.
5. **Sacola.** Quantidades e itens foram verificados após navegação e recarga. O botão de fechar ganhou área de toque maior.
6. **Confirmação.** O retorno da simulação devolve o foco ao botão de fechar da sacola. Ao fechar com Escape, o foco volta ao botão que abriu o painel.

O navegador foi operado pelo Orca CLI porque a superfície integrada estava indisponível. A revisão inclui teclado e amostras de contraste. Uma avaliação completa com leitores de tela e uma certificação formal de acessibilidade permanecem fora da cobertura.

## Catálogo e navegação

- 160 fichas verificadas por HTTP, com 80 decantes, 60 dupes e 20 nichos. Todas as fichas de decantes e nichos mostram fotos dos frascos correspondentes. Os 21 dupes Yusuf Bhai usam a foto do frasco padrão oficial. Os 10 dupes Thera têm imagens editoriais identificadas. Os 29 perfumes do filtro Árabes têm fotos dos frascos correspondentes.
- As fichas têm fonte, pirâmide com saída, coração e fundo, oito barras de acordes e roda olfativa. O gráfico representa leitura editorial. As fichas com notas do perfume de referência exibem o nome desse perfume e a atribuição da pirâmide.
- A expansão anterior incluiu 40 decantes, cinco fichas por marca, e teve os filtros testados em português e inglês. A nova seleção adicionou 10 nichos e os 10 decantes correspondentes. Foram verificados os vínculos entre formatos, os filtros das cinco casas, as fotos, as pirâmides e uma sacola com um decante e um frasco sob encomenda. Todas as fichas de nicho exibem o aviso de encomenda no catálogo, no produto e na sacola.
- Controles exercitados no navegador: logo, links do cabeçalho e do rodapé, chamadas da home, abas, filtros, ordenação, busca local e geral, atalhos de teclado, troca de idioma e tema, e retorno do estado de ficha inexistente. Uma falha temporária induzida no catálogo confirmou que a troca de idioma traduz a tela de erro e que o botão de tentar novamente recupera a página.
- Sacola exercitada com os cinco formatos, persistência, aumento e redução de quantidade, remoção, adição por ficha e por cartão, simulação pública e retorno à coleção. A opção Travel size está no catálogo com o volume pendente de confirmação.
- Filme exercitado a partir da abertura, seção editorial e ficha do Promise, com legendas PT/EN. As páginas principais foram testadas em desktop e em larguras móveis de 320 e 390 px, com os dois temas.

## Desempenho

- O vídeo vertical de 20 segundos passou de 12,8 MB para 5,7 MB, preservando 1080 × 1920 e áudio estéreo. A home carrega a capa e solicita o MP4 ao abrir o player.
- As fotos novas estão em WebP e usam carregamento adiado. As fontes são locais. Catálogo, JavaScript e CSS aceitam compressão Brotli ou gzip. Os arquivos estáticos usam cache e ETag. O player suporta pedidos parciais do vídeo.
- O teste da home desktop verifica o orçamento de até 365 KB para os recursos iniciais e confirma que o MP4 fica fora da carga inicial.
- A abertura móvel usa a mesma fotografia em um recorte de 28,6 KB, ante 87,9 KB da versão desktop. A seleção da imagem depende da largura da tela.

## Responsividade

![Enquadramentos da loja em celular, tablet e desktop](auditoria/responsividade.jpg)

- A matriz exercita 12 tamanhos de janela, de 320 × 568 a 1920 × 1080, em Chromium e WebKit. Inclui celular e tablet em retrato e paisagem, como iPhone a 390 × 844 e 844 × 390, iPad a 820 × 1180 e 1024 × 768 e tablet largo a 1180 × 820.
- O cabeçalho compacto mantém busca, tema, idioma e sacola visíveis. Os botões principais têm pelo menos 44 px de altura no celular. O espaço reservado às áreas seguras do aparelho também se aplica à sacola e aos avisos flutuantes.
- A abertura em paisagem usa uma composição mais baixa. O destaque de quatro perfumes mantém uma grade equilibrada em tablet. As fotos de frascos cabem inteiras na ficha e o gráfico circular tem espaço para seus rótulos.
- Os testes incluem navegação das três abas, busca, mudança de idioma e tema, seleção de Travel size, sacola, simulação e player dentro da janela. Cada cenário verifica a ausência de rolagem horizontal e de sobreposição entre controles do cabeçalho. A matriz usa dimensões e entrada por toque simuladas em navegadores, com execução em desktop.

## Segurança e dados

- A prévia usa a mesma interface com simulação de pedido, sem formulário de contato e sem abrir o banco SQLite. O servidor recusa o envio de pedidos na prévia e sinaliza que ela não deve ser indexada. Qualquer pessoa com o link pode acessar o catálogo de demonstração.
- A prévia pública redireciona HTTP para HTTPS e usa HSTS, isolamento entre janelas, política de conteúdo restrita à origem e bloqueio de envio de formulários. A cotação local aceita somente a origem local da loja e recusa pedidos com contexto de outra origem.
- A política da prévia bloqueia submissões de formulários no navegador e evita encaminhar o endereço da prévia como referência para sites externos. As duas proteções foram conferidas no link HTTPS.
- O servidor libera apenas rotas e arquivos públicos previstos, com política de conteúdo restrita à origem. Os testes conferem que banco e código do servidor ficam fora das rotas públicas, além da validação de origem, de formato, de tamanho e da repetição de solicitações.
- O fluxo local armazena apenas solicitações no SQLite. A validação no navegador usa um banco temporário. Os arquivos do banco são privados e ficam fora do ZIP.
- Esta é uma revisão dos fluxos, cabeçalhos e validações da versão atual. Uma operação comercial ainda depende de estoque, preços, frete e pagamento, além de hospedagem de produção. A prévia temporária depende do Mac e do túnel ativos.

## FAQ, privacidade e termos

- Os links do rodapé, as perguntas expansíveis por teclado, as duas línguas e os avisos nas fichas e no formulário local foram verificados em WebKit e Chromium.
- O controle de privacidade remove apenas os dados da loja no navegador, preservando outros dados locais. A página de privacidade continua funcionando quando o catálogo falha. O fluxo de cotação foi confirmado em um banco SQLite temporário.
- O filme publicado mantém 20 segundos, locução em português e legendas PT/EN. A mixagem da prévia usa a narração existente e uma trilha original sintetizada para o projeto.
- Os requisitos de lançamento e as referências oficiais para Brasil, EUA, União Europeia e Dubai estão em [COMPLIANCE.md](COMPLIANCE.md).

## Perfil olfativo

- O fluxo foi exercitado em WebKit no celular e em Chromium no desktop. Cobre as cinco perguntas, troca de idioma e tema, recomendações, comparação do Promise, pirâmide, busca inválida, 10 consultas e saldo persistente após recarga.
- A demonstração usa dados do catálogo e guarda apenas as respostas ao teste e o saldo no navegador. O formulário do consultor não requisita e-mail ou telefone e as consultas não são enviadas pela rede. O desenho do cadastro e da cota verificada está em [PERFIL-OLFATIVO.md](PERFIL-OLFATIVO.md).

## Stripe Checkout em modo teste

A suíte automatizada cobre origem, limites de corpo e frequência, SKU e volume, preço definido pelo servidor, redirecionamento ao domínio oficial, idempotência, assinatura e janela de validade do webhook, reconciliação e falha temporária da API. A confirmação via assinatura usa o SDK oficial com uma sessão simulada. Verificamos a sacola, mensagens de erro, reaproveitamento da sessão após cancelamento, retorno e localização no WebKit a 320 px e no Chromium a 1440 px, também com resposta simulada. A prévia pública preserva o fluxo de demonstração. O [guia da Stripe](STRIPE.md) registra os passos do teste ponta a ponta com a conta e as pendências para produção.

## Auditoria final e mapa de melhorias

| Prioridade | Ponto revisado | Resultado ou próximo passo |
| --- | --- | --- |
| Alta | Isolamento da vitrine | O perfil de deploy sempre usa demonstração. A cotação e o Stripe permanecem locais. O teste HTTP verifica o isolamento de rotas internas, arquivos de configuração e bancos. |
| Alta | Exposição e cadeia de build | O Git e o Docker excluem segredos, bancos e dependências locais. A imagem usa dependências com lockfile, base identificada por digest e processo sem root. O Compose usa sistema de arquivos raiz somente leitura e remove capabilities. |
| Alta | Implantação e recuperação | Healthcheck, encerramento controlado, smoke test e pipeline de verificação incluídos. A configuração do domínio, HTTPS e rollback no servidor estão descritos em [DOKPLOY.md](DOKPLOY.md). |
| Média | Loja, acessibilidade e mídia | A suíte percorre as 160 fichas. A auditoria anterior cobre WebKit e Chromium em celular, tablet e desktop. A verificação do contêiner inclui navegação, FAQ, privacidade, cache e streaming parcial do MP4. |
| Alta antes de vender | Pagamento, estoque e mercados | Executar o Sandbox com a conta verificada da empresa, definir estoque e preços, validar expedição e confirmar as regras comerciais antes de abrir pedidos. Ver [STRIPE.md](STRIPE.md) e [COMPLIANCE.md](COMPLIANCE.md). |
| Média após instalar | Operação contínua | Confirmar o certificado e o teste externo no domínio real. Revisar alertas de disponibilidade, logs sem dados pessoais e atualizações periódicas do SDK e da imagem. |

## Expansão dos frascos árabes

A suíte confere os cinco formatos de decante e o formato de frasco inteiro, os links entre os 20 pares de formatos, a ficha oficial e a comparação editorial do Collector’s Edition e as fotos, notas e acordes de cada perfume.
