# Stripe Checkout · Best of Perfumary

## Estado da integração

O modo de teste funciona em um servidor local, na interface de loopback. A prévia pública mantém a sacola de demonstração. O código recusa o modo live e as chaves de produção. Qualquer formato com preço cadastrado no painel (`/admin`), de pelo menos R$ 1,00, pode ser pago, desde que não seja sob encomenda nem esteja esgotado. O total é em BRL. O Checkout mostra os meios de pagamento ativados no Dashboard da conta, como cartão e Pix; o código não fixa a lista, então o boleto aparece sozinho numa conta brasileira que o tenha ativado. Frascos de nicho seguem sob encomenda. O ambiente de teste não pede endereço de entrega e nenhuma etapa autoriza expedição. Na loja local comum, o formulário de cotação continua disponível.

O navegador envia SKU, volume e quantidade. O servidor recalcula o total a partir dos preços do banco do catálogo, restringe as origens locais e limita o volume de sessões. O formulário de cartão fica na Stripe Checkout. A identidade da tentativa persiste na aba durante o retorno e é vinculada a uma sessão Stripe idempotente. Um evento com assinatura Stripe válida dispara a consulta da sessão na API e a comparação de ambiente, referência, moeda, subtotal, total e estado. A página de retorno consulta apenas o estado, sem contato ou dados de cartão. A confirmação é idempotente e fica no SQLite de teste, com permissão privada. O banco guarda apenas dados de catálogo e referências técnicas. Exclua o banco de teste somente depois de concluir a rodada de testes e confirmar que não existem sessões que precisem de acompanhamento.

Fontes oficiais [Checkout hospedado](https://docs.stripe.com/api/checkout/sessions/create), [confirmação de compras](https://docs.stripe.com/checkout/fulfillment?ui=full-page), [webhooks](https://docs.stripe.com/webhooks/signature), [segurança e PCI](https://docs.stripe.com/security/guide).

## Pix

O Pix é um pagamento assíncrono. Quando o cliente conclui o Checkout, a sessão fica `complete` com `payment_status: unpaid`, e o pedido continua `pending`. O pedido vira `paid` com `checkout.session.async_payment_succeeded` e `failed` com `checkout.session.async_payment_failed`. Nenhum pedido pode ser liberado antes de `paid`. [Pix na Stripe](https://docs.stripe.com/payments/pix?locale=pt-BR) · [Confirmação de pedidos](https://docs.stripe.com/checkout/fulfillment)

Os pedidos de teste ficam na tabela `stripe_test_orders`. A tabela antiga, `stripe_checkout_test`, não tinha o estado `failed` e é ignorada.

## Conectar o Sandbox

1. Crie ou selecione um Sandbox da Best of Perfumary no Painel da Stripe. Obtenha a chave de teste pelo Painel e mantenha-a no ambiente local. Use uma chave restrita com escrita e leitura de Checkout Sessions se a configuração da conta permitir. Use uma conta com MFA e limite o acesso às chaves.
2. Instale e autentique a Stripe CLI no Sandbox. Em um terminal, inicie o encaminhamento local. A CLI mostra o segredo de assinatura desse listener.

   ```sh
   stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed --forward-to http://127.0.0.1:4177/api/stripe/webhook
   ```

3. Em outro terminal do Mac, na pasta do projeto, instale o SDK preso ao lockfile e inicie o servidor. O comando solicita as duas credenciais sem exibi-las enquanto você digita. Encerre esse processo ao terminar o teste.

   ```zsh
   npm ci --ignore-scripts
   (
     read -rs 'BOP_STRIPE_KEY?Chave do Sandbox Stripe: '; printf '\n'
     read -rs 'BOP_STRIPE_WEBHOOK_SECRET?Segredo do listener: '; printf '\n'
     export BOP_STRIPE_KEY BOP_STRIPE_WEBHOOK_SECRET
     BOP_PREVIEW=0 BOP_STRIPE_MODE=test PORT=4177 npm start
   )
   ```

4. Dê preço a pelo menos um formato pelo `/admin`. Abra a ficha desse perfume em http://127.0.0.1:4177 no mesmo Mac. Coloque o formato na sacola e selecione **Pagar em modo teste na Stripe**. Use e-mail fictício e os cartões da documentação de testes da Stripe. Valide sucesso, 3D Secure, recusa, cancelamento, retorno antes do webhook, reenvio do webhook, indisponibilidade e expiração. No Painel e na CLI, confirme a entrega dos eventos e a correspondência dos totais. Se a página voltar antes do evento, use **Verificar novamente**.

Use o segredo do próprio listener no teste local. O segredo de um endpoint configurado no Painel é diferente. Guarde segredos em um cofre ou em variáveis de ambiente protegidas. Evite chat, URLs, arquivos do site, ZIP, logs e repositório. Se uma chave for exposta, revogue-a e emita outra. [Stripe CLI](https://docs.stripe.com/cli) · [Cartões de teste](https://docs.stripe.com/testing) · [Gerenciamento de chaves](https://docs.stripe.com/keys-best-practices)

## Antes de cobrar

- Confirmar país, razão social, titular e conta bancária do vendedor. Ativar a conta empresarial correta na Stripe. Definir os produtos autorizados por destino e manter comprovantes de origem. Revisar com a Stripe as categorias de decantes e fragrâncias inspiradas conforme o catálogo e a documentação comercial, inclusive regras sobre falsificações, direitos de marca e produtos irregulares. [Disponibilidade da Stripe](https://stripe.com/global) · [Ativação da conta](https://docs.stripe.com/get-started/account/set-up) · [Negócios proibidos e restritos](https://stripe.com/legal/restricted-businesses)
- Concluir a matriz em [COMPLIANCE.md](COMPLIANCE.md). Revisar frete de perfumes à base de álcool, rótulos, licenças, condições de devolução e canal de atendimento por mercado. Confirmar preços, impostos, frete e prazos antes da confirmação do consumidor. Avaliar Stripe Tax depois de validar os registros tributários e o cálculo com quem responde pela operação. [Registros tributários no Stripe Tax](https://docs.stripe.com/tax/registering)
- Implementar produção em HTTPS e domínio estável. Separar segredos, webhooks e bancos de teste e produção. Limitar as rotas por destino efetivamente liberado e validar no servidor. Definir retenção, acesso e exclusão de dados. Atualizar a política de privacidade com o vendedor, o tratamento pela Stripe e transferências aplicáveis. Verificar as obrigações PCI no Painel e revisar Radar, 3D Secure, MFA e permissões da equipe. [PCI e segurança](https://docs.stripe.com/security/guide) · [Stripe Radar](https://docs.stripe.com/radar) · [Privacidade da Stripe](https://stripe.com/privacy)
- Concluir o fluxo comercial com controle de estoque, confirmação por e-mail, reembolso, disputa, expedição, conciliação e alertas para falhas do webhook. Se forem habilitados métodos assíncronos, implementar sucesso e falha assíncronos antes de expedir. Testar a rodada completa com a conta e o domínio aprovados antes de habilitar clientes.
