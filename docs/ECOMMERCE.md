# Best of Perfumary como e-commerce: pesquisa e roteiro

Pesquisa de 13/12/2026. Objetivo: transformar a vitrine em uma loja completa, com painel administrativo para cadastrar produtos, preços e estoque, cobrança, frete, nota fiscal e gestão de pedidos.

## Onde a loja está hoje

- **Catálogo no código.** São 162 produtos e 482 formatos. Os produtos ficam em `data/catalog.mjs` e em três JSONs, e os preços em `data/prices.json`, que está vazio. Por isso toda a loja aparece "Sob consulta". Qualquer mudança exige editar arquivo e reiniciar o servidor.
- **Sem banco para produtos.** O SQLite (`node:sqlite`) guarda só os pedidos de cotação locais e o teste da Stripe.
- **Stripe só em teste.** O Checkout hospedado funciona em modo teste, com um único produto e preço fixo no código (`testPrices`).
- **Deploy sem disco.** O contêiner do Dokploy é somente leitura, não tem volume e força o modo prévia.
- **Stack.** Node 22, servidor HTTP próprio, sem framework, e CSP rígida (`script-src 'self'`). A única dependência é a SDK da Stripe.

## Construir ou adotar uma plataforma

| Caminho | A favor | Contra |
|---|---|---|
| **Painel próprio, sobre a stack atual (recomendado)** | Mantém a vitrine e a ficha olfativa (pirâmide, 8 acordes, referência, filme), que nenhuma plataforma modela. Não traz dependências novas e evolui por fases. | Frete, nota fiscal e pedidos precisam ser integrados um a um. |
| Medusa (headless, open source) | Já traz admin, variantes, estoque, pedidos e o módulo da Stripe. | Exige Postgres e um segundo serviço, e a ficha olfativa vira metadado solto. Frete e NF-e no Brasil continuam sendo integrações próprias. |
| Nuvemshop ou Shopify | Frete, NF-e (via apps) e pedidos prontos. | A vitrine atual seria refeita num tema, e a ficha olfativa se perderia. Há mensalidade e taxas. |

Gustavo decidiu montar o painel. As fases abaixo seguem o caminho próprio.

## O que uma loja padrão precisa, e como resolver aqui

### Catálogo e painel (fase 1)
- **Cadastro e preços.** Produtos, formatos, preço em centavos e estoque por formato, com rascunho e publicação. O painel deve permitir encontrar rápido os formatos sem preço, porque a tarefa imediata é dar preço aos 482.
- **Fotos.** Upload de imagem.
- **Frete futuro.** Peso por formato, que o cálculo de frete da fase 2 vai usar.
- **Acesso seguro.** Recomendações de [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) e [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html):
  - senha com hash scrypt, que a OWASP aceita quando o Argon2id não está disponível (a imagem Docker usa Node 22, que não tem Argon2);
  - sessão aleatória guardada como hash;
  - cookie HttpOnly e SameSite=Strict;
  - limite de tentativas de login;
  - verificação de origem nas alterações;
  - sem cadastro público, porque os usuários são criados por linha de comando.
- **Disco no Dokploy.** O banco e as fotos precisam de um volume persistente.

### Cobrança (fase 2)
A Stripe atende empresas com sede no Brasil com cartão, [Pix](https://docs.stripe.com/payments/pix?locale=pt-BR) e [boleto](https://docs.stripe.com/payments/boleto?locale=pt-BR), todos pelo Checkout hospedado que a loja já usa:
- **Pix:** mínimo de R$ 0,50 e máximo padrão equivalente a US$ 3.000 por pagamento. O QR code expira em 4 horas por padrão. Aceita reembolso total e parcial.
- **Boleto:** pede contato e CPF/CNPJ do comprador. A conta pode passar por revisão de elegibilidade.

Pix e boleto são pagamentos assíncronos. O pedido só pode ser liberado com `checkout.session.async_payment_succeeded`, e `async_payment_failed` também precisa ser tratado ([confirmação de pedidos](https://docs.stripe.com/checkout/fulfillment)). O Checkout também coleta o endereço (`shipping_address_collection`), recebe as opções de frete já calculadas (`shipping_options`) e pode pedir o CPF (`tax_id_collection`).

### Frete (fase 2)
- **Integração:** o [Melhor Envio](https://melhorenvio.com.br/blog/frete-e-logistica/api-de-frete/) tem API gratuita, com sandbox, para cotar várias transportadoras. A cotação pede o CEP de origem e de destino, o peso e as dimensões.
- **Fluxo:** o CEP precisa ser pedido na sacola, antes do pagamento. A cotação vira as opções de frete do Checkout.
- **Restrição de perfume:** perfume é líquido inflamável. A [Lei Postal](https://www.correios.com.br/enviar/proibicoes-e-restricoes) proíbe substâncias facilmente inflamáveis, e a regra varia por transportadora, volume e embalagem. Um frasco lacrado de fábrica tende a ser tratado de forma diferente de um decante reenvasado. Antes de ativar o frete, é preciso confirmar por escrito, com o Melhor Envio e com cada transportadora, quais serviços aceitam decante e frasco.

### Nota fiscal (fase 3)
- **Obrigação:** venda de mercadoria exige NF-e (modelo 55).
- **Integração:** APIs como [Focus NFe](https://focusnfe.com.br/produtos/nota-fiscal-eletronica-nfe/) e [NFE.io](https://nfe.io/docs/emissao-nfe-nfce-arquitetura/) recebem a venda em JSON, calculam os impostos e assinam o XML. Os dois têm ambiente de homologação para teste.
- **Dados do produto:** cada produto precisa de NCM (perfumes ficam na posição 3303) e de CFOP.
- **Depende do contador:** CNPJ, regime tributário, certificado digital A1, inscrição estadual e alíquotas.

### Operação (fase 3)
- **Pedidos no painel:**
  - situações: pago, em separação, enviado com rastreio, entregue, cancelado e reembolsado;
  - etiqueta pelo Melhor Envio;
  - reembolso pela Stripe.
- **Estoque:** baixa no pagamento e alerta de estoque baixo.
- **E-mail transacional:** confirmação, envio e falha do Pix ou do boleto.
- **Acesso:** segundo fator (TOTP) no painel, assim que houver dinheiro real passando pela loja.
- **Extras:** cupons e lista de clientes ficam para depois de vender.

### Produção (fase 4)
- **Modo da loja:** domínio definitivo e saída do modo prévia (`noindex`).
- **Busca:** `sitemap.xml` e Search Console.
- **Dados:** backup do banco e das fotos fora do servidor.
- **Conformidade:** os itens de `COMPLIANCE.md`:
  - identificação do vendedor e CNPJ na página, como manda o Decreto 7.962/2013;
  - arrependimento em 7 dias (CDC, art. 49);
  - LGPD;
  - fracionamento de decantes na Anvisa.

## Fases

| Fase | Entrega | Depende de |
|---|---|---|
| 1. Painel e catálogo | Login, produtos, formatos, preços, estoque, fotos e publicação. A loja passa a ler do banco. | Nada externo. Plano em `docs/superpowers/plans/2026-12-13-painel-admin-catalogo.md`. |
| 2. Checkout real | Stripe com cartão, Pix e boleto, preços do banco, CEP e frete do Melhor Envio, pedidos gravados, baixa de estoque e e-mail de confirmação. | Conta Stripe da empresa, conta no Melhor Envio, provedor de e-mail e confirmação do transporte de perfume. |
| 3. Operação | Pedidos no painel, etiquetas, reembolso, NF-e e segundo fator no login. | Contador (regime, NCM, CFOP, certificado A1) e escolha da API de NF-e. |
| 4. Produção | Domínio, fim da prévia, sitemap, backups externos e conformidade. | Domínio, CNPJ na página e revisão jurídica. |

## Decisão de 13/12/2026: conta Stripe

A fase 2 começa com a conta Stripe da **Dockplusai**, aberta nos Estados Unidos, só em modo de teste. Gustavo pretende trocar para uma conta da Best of Perfumary no Brasil antes de vender. O que muda com cada conta:

| | Dockplusai (EUA), em uso agora | Conta no Brasil, para vender |
|---|---|---|
| Cartão | Sim, em BRL, com conversão para dólar | Sim, recebe em reais |
| Pix | Sim, já habilitado, com repasse em dólar | Sim, recebe em reais |
| Boleto | Não, porque exige empresa com sede no Brasil | Sim |
| NF-e e CNPJ na loja | Não | Sim, com o CNPJ do vendedor |

A troca de conta exige só novas chaves e um novo segredo de webhook. O código não depende da conta.

## Decisões em aberto

1. **Estoque de decante.** A fase 1 conta unidades por formato, o padrão de e-commerce. Outra opção é controlar os ml do frasco aberto, em que cada venda de 5 ml desconta 5 ml do perfume. A segunda reflete melhor o fracionamento e pode ser acrescentada sem refazer a fase 1.
2. **Empresa e impostos.** CNPJ, regime tributário e certificado digital. Isso vem do contador e bloqueia a NF-e.
3. **Transporte.** Quais transportadoras aceitam decante e frasco, a partir de qual CEP de origem e com que embalagem.
4. **E-mail.** O provedor das mensagens de pedido, como Resend, Amazon SES ou o SMTP do domínio.
5. **Acesso ao painel.** Quantas pessoas vão usar e se o segundo fator entra já na fase 1.
