# Implantação no Dokploy

O contêiner entrega a vitrine pública e o painel da Best of Perfumary. A vitrine tem catálogo, sacola de demonstração, FAQ, termos e privacidade. A Stripe permanece no Sandbox local descrito em [STRIPE.md](STRIPE.md). O volume `store-data`, montado em `/data` pelo Compose, guarda o banco do catálogo em `/data/store.sqlite` e as fotos enviadas em `/data/uploads`.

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

Se o projeto já usa **Application** em vez de Compose, selecione **Dockerfile**, caminho `Dockerfile`, contexto `.` e estágio final padrão. Use a porta 4173, configure `BOP_PREVIEW_HOST` e defina o healthcheck no painel com `node /app/scripts/healthcheck.mjs`. Monte um volume persistente em `/data` com permissão de escrita para o usuário `node`, que executa o processo da imagem. Para as restrições já declaradas de raiz somente leitura e capabilities removidas, use `compose.yaml`. [Dockerfile no Dokploy](https://docs.dokploy.com/docs/core/applications/build-type) · [Healthcheck e rollback](https://docs.dokploy.com/docs/core/applications/going-production)

## Painel admin e backup

No host do deploy, na pasta do Compose, substitua `<email>` pelo endereço do usuário. Digite uma senha de 15 a 128 caracteres quando o terminal aguardar a entrada e pressione Enter. Depois acesse `/admin` no domínio da loja.

```sh
read -rs P; printf '%s\n' "$P" | docker compose exec -T store node scripts/admin-user.mjs <email>
unset P
```

No **Open Terminal** do serviço `store` no Dokploy, o terminal abre dentro do contêiner, na pasta `/` e com `sh`. Esse shell não aceita `read -s`, e o script fica em `/app`. Faça em dois passos. Primeiro, digite a senha quando aparecer `Senha:` e confira a quantidade de caracteres. Se aparecer 0, o Enter da colagem foi lido como senha: rode de novo.

```sh
stty -echo; printf 'Senha: '; IFS= read -r P; stty echo; echo; echo "${#P} caracteres"
```

Com 15 a 128 caracteres, grave o usuário:

```sh
printf '%s\n' "$P" | node /app/scripts/admin-user.mjs <email>; unset P
```

Para fazer o backup, substitua `<data>` pela data da cópia e escolha um nome novo. Copie o arquivo SQLite e a pasta de fotos para fora do contêiner e guarde os dois fora do servidor.

```sh
docker compose exec store node scripts/backup-store.mjs /data/backup-<data>.sqlite
docker compose cp store:/data/backup-<data>.sqlite .
docker compose cp store:/data/uploads .
```

## Validação local e rollback

```sh
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T store node --input-type=module - < scripts/dokploy-smoke.mjs
docker compose down
```

O pipeline do GitHub repete o build, os testes e o smoke test. A imagem executa a suíte antes de copiar os arquivos para a etapa final e roda como usuário sem privilégios de root. O Compose adiciona raiz somente leitura, remoção de capabilities e bloqueio de elevação de privilégios. O `.dockerignore` mantém o contexto limitado aos arquivos necessários. Os guias, testes e evidências da auditoria ficam no GitHub.

Se um deploy falhar, consulte os logs do serviço e verifique o DNS e a porta do contêiner. Antes de reimplantar o último commit saudável, confira se ele é compatível com o banco atual. O volume persiste quando a imagem volta à versão anterior. Faça backup do banco e das fotos antes de atualizar a loja. Se precisar restaurar a cópia, considere as alterações feitas desde a data do backup. Para pagamentos comerciais futuros, planeje armazenamento durável, expiração de dados, reconciliação e rollback considerando as ordens já registradas. Consulte [COMPLIANCE.md](COMPLIANCE.md) antes de liberar qualquer mercado.
