# Implantação no Dokploy

O contêiner entrega a vitrine pública da Best of Perfumary. O perfil público tem catálogo, sacola de demonstração, FAQ, termos e privacidade. A Stripe permanece no Sandbox local descrito em [STRIPE.md](STRIPE.md). A imagem pública opera sem banco persistente nem credenciais.

## Configuração

1. Crie um serviço **Docker Compose** no Dokploy e selecione o repositório `Thiagaoai/bestofperfumary`, branch `main` e arquivo `compose.yaml` na raiz. Use o tipo **Docker Compose**.
2. No ambiente do serviço, defina `BOP_PREVIEW_HOST` com o domínio exato da vitrine, como `loja.example.com`, sem esquema e sem barra final. O valor é opcional num teste local. Quando configurado no deploy, o aplicativo recusa hosts diferentes, exceto na rota de saúde.
3. Em **Domains**, associe esse domínio ao serviço `store`, porta interna **4173**, caminho `/`. Configure o DNS, escolha HTTPS com o certificado válido e confirme o redirecionamento de HTTP para HTTPS no proxy. O aplicativo aplica HSTS à resposta HTTPS do host configurado.
4. Acione **Deploy**. Aguarde o estado saudável e acesse `/health`. A resposta esperada é `{"status":"ok"}`. O healthcheck roda dentro da imagem, independentemente do DNS externo. O serviço usa a rede do Dokploy, sem publicar a porta 4173 no host.
5. Valide o domínio com o teste HTTP do repositório a partir de outro computador. Substitua o domínio de exemplo pelo endereço configurado.

   ```sh
   BOP_SMOKE_URL=https://loja.example.com node scripts/dokploy-smoke.mjs
   ```

Fontes [Docker Compose no Dokploy](https://docs.dokploy.com/docs/core/docker-compose), [domínio e Traefik](https://docs.dokploy.com/docs/core/troubleshooting/domains).

### Implantação como Application

Se o projeto já usa **Application** em vez de Compose, selecione **Dockerfile**, caminho `Dockerfile`, contexto `.` e estágio final padrão. Use a porta 4173, configure `BOP_PREVIEW_HOST` e defina o healthcheck no painel com `node /app/scripts/healthcheck.mjs`. Ative rollback enquanto valida uma atualização. O processo da imagem roda como usuário `node`. Para as restrições já declaradas de raiz somente leitura e capabilities removidas, use `compose.yaml`. [Dockerfile no Dokploy](https://docs.dokploy.com/docs/core/applications/build-type) · [Healthcheck e rollback](https://docs.dokploy.com/docs/core/applications/going-production)

## Validação local e rollback

```sh
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T store node --input-type=module - < scripts/dokploy-smoke.mjs
docker compose down
```

O pipeline do GitHub repete o build, os testes e o smoke test. A imagem executa a suíte antes de copiar os arquivos para a etapa final e roda como usuário sem privilégios de root. O Compose adiciona raiz somente leitura, remoção de capabilities e bloqueio de elevação de privilégios. O `.dockerignore` mantém o contexto limitado aos arquivos necessários. Os guias, testes e evidências da auditoria ficam no GitHub.

Se um deploy falhar, consulte os logs do serviço, verifique o DNS e o container port, e reimplante o último commit saudável. A vitrine pública funciona sem volume, o que torna o rollback independente de migração. Para pagamentos comerciais futuros, planeje armazenamento durável, expiração de dados, reconciliação e rollback considerando as ordens já registradas. Consulte [COMPLIANCE.md](COMPLIANCE.md) antes de liberar qualquer mercado.
