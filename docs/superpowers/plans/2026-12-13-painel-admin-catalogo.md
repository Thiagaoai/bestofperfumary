# Painel admin e catálogo no banco: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um painel em `/admin` onde a equipe entra com e-mail e senha para cadastrar e editar produtos, preços, estoque, peso e fotos. A loja passa a ler o catálogo do banco, sem reiniciar o servidor.

**Architecture:** O catálogo atual (`data/catalog.mjs` mais os JSONs) vira a semente de um SQLite (`data/store-db.mjs`). A semente é aplicada só quando a tabela de produtos está vazia, e dali em diante o banco é a fonte da verdade. O servidor gera o JSON do catálogo a partir do banco e o refaz quando `store.version` muda. O painel tem três partes:
- `admin.mjs`: login, sessão e API;
- uma SPA em `public/admin/`, sem framework e compatível com a CSP;
- `scripts/admin-user.mjs`: cria e redefine usuários pela linha de comando.

**Tech Stack:** Node 22 (`node:sqlite`, `node:crypto` scrypt, `node:http`), JavaScript em módulos ES no navegador, `node:test`.

**Spec:** `docs/ECOMMERCE.md`, seções "Catálogo e painel (fase 1)" e "Decisões em aberto".

## Global Constraints

- Node `>=22.13`: a imagem Docker é `node:22`. Não use `crypto.argon2`; senha com scrypt N=131072, r=8, p=1, keylen 64 e `maxmem` 256 MiB.
- Nenhuma dependência npm nova. `package.json` continua só com `stripe`.
- CSP atual: `script-src 'self'; style-src 'self'; img-src 'self'`. No painel não pode haver script inline, atributo `style=`, `eval` nem `innerHTML` com dado não escapado.
- Dinheiro em centavos de real, inteiros. `priceCents: null` significa "Sob consulta".
- `npm test` continua verde. O catálogo em brotli continua abaixo de 14.000 bytes (teste existente).
- O painel fala português. Botões com verbo e objeto: "Entrar", "Sair", "Cadastrar produto", "Salvar produto", "Enviar foto". Mensagens de erro em português, sem detalhe interno.
- O `.dockerignore` é uma lista do que entra. Todo arquivo novo do servidor precisa estar nele e no `COPY` do `Dockerfile`.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Trabalhe na branch `dockplusai-ops/painel-admin`, criada a partir da atual.

## Divisão entre agentes

Todos trabalham na mesma pasta e na branch `dockplusai-ops/painel-admin`. Dois agentes só rodam ao mesmo tempo quando tocam arquivos diferentes.

| Etapa | Agente | Tarefas | Arquivos que são só dele | Começa depois de |
|---|---|---|---|---|
| A | Codex | 1 e 2 | `data/store-db.mjs`, `test/store-db.test.mjs` | — |
| B | Antigravity | 6 (código) | `public/admin/*` (inclusive o `index.html` que a Task 4 cita), `test/admin-money.test.mjs` | — |
| C | Copilot | 3 | `server.mjs`, `test/helpers.mjs`, `test/store.test.mjs`, `Dockerfile`, `compose.yaml`, `.dockerignore`, `public/i18n.js` | A |
| D | Codex | 4 e 5 | `admin.mjs`, `scripts/admin-user.mjs`, `server.mjs`, `package.json` (script `admin:user`), `Dockerfile`, `.dockerignore`, `test/admin.test.mjs`, `test/helpers.mjs` | C |
| E | Antigravity | 6 (verificação no navegador e ajustes) | `public/admin/*` | B e D |
| F | Copilot | 7 | `public/store.js`, `scripts/backup-store.mjs`, `README.md`, `DOKPLOY.md`, `PENDENCIAS.md`, `package.json` (script `backup`), `test/store.test.mjs`. O `Dockerfile` e o `.dockerignore` recebem a linha do `backup-store.mjs` só nesta etapa. | D |

O teste de `money.js` fica em `test/admin-money.test.mjs`, e não em `test/admin.test.mjs`. Durante as etapas paralelas, cada agente roda só o próprio arquivo de teste. O `npm test` inteiro roda no fim de cada etapa sequencial.

## Review Focus

1. **Reinício ou deploy com banco existente.** A semente nunca pode reaplicar nem sobrescrever o que foi editado no painel. Teste na Task 1.
2. **Duas pessoas editando o mesmo produto.** A segunda gravação com `updatedAt` antigo recebe 409, e não sobrescreve em silêncio. Testes nas Tasks 2 e 5.
3. **Preço digitado do jeito brasileiro.** "189,90", "1.234,56" e "R$ 49" viram os centavos certos, e "12,345" é recusado, não arredondado. Teste na Task 6.
4. **Produto despublicado que é par de outro** (frasco e decante). A ficha do outro não pode apontar para uma página 404. Teste na Task 2.
5. **Página em cache depois de renomear.** Título e `og:` da ficha mudam na hora. Teste na Task 3.

---

### Task 1: Banco do catálogo com semente sem perda

**Files:**
- Create: `data/store-db.mjs`
- Test: `test/store-db.test.mjs`

**Interfaces:**
- Produces:
  - `openStore(path: string, { seed?: Product[] }) -> Store`
  - `Store.catalog() -> Product[]`
  - `Store.version: number`
  - `Store.db: DatabaseSync`
  - `Store.close()`
  - O formato de `Product` é o mesmo de cada item de `products` em `data/catalog.mjs`.

- [ ] **Step 1: Escreva os testes que falham**

```js
// test/store-db.test.mjs
test('seed is lossless', () => {
  const store = openStore(tempFile(), { seed: products });
  assert.deepEqual(JSON.parse(JSON.stringify(store.catalog())), JSON.parse(JSON.stringify(products)));
});
test('seed runs only on an empty database', () => {
  const file = tempFile();
  let store = openStore(file, { seed: products });
  store.db.prepare("UPDATE variants SET price_cents = 4900 WHERE product_id = 'aventus' AND id = '5'").run();
  store.close();
  store = openStore(file, { seed: products });
  assert.equal(store.catalog().find(p => p.id === 'aventus').variants.find(v => v.id === '5').priceCents, 4900);
  assert.equal(store.catalog().length, 162);
});
test('opening without seed creates the schema and an empty catalog', () => {
  assert.deepEqual(openStore(tempFile(), {}).catalog(), []);
});
```
`tempFile()` cria um caminho em `mkdtempSync(join(tmpdir(), 'bop-store-'))`. Apague a pasta com `t.after`.

- [ ] **Step 2: Rode e confira a falha**

Run: `node --test test/store-db.test.mjs`
Expected: FAIL, "Cannot find module '../data/store-db.mjs'".

- [ ] **Step 3: Implemente `openStore` em `data/store-db.mjs`**

Schema (`STRICT`, `PRAGMA foreign_keys=ON`, WAL e `busy_timeout` como em `data/orders.mjs`, e `chmod 0600`):
- `products(id TEXT PK, category TEXT NOT NULL CHECK IN ('decantes','dupes','nichos'), position INTEGER NOT NULL, published INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL, updated_at TEXT NOT NULL)`
- `variants(product_id TEXT REFERENCES products ON DELETE CASCADE, id TEXT, label TEXT NOT NULL, position INTEGER NOT NULL, price_cents INTEGER, stock INTEGER, active INTEGER NOT NULL DEFAULT 1, weight_g INTEGER, PRIMARY KEY(product_id, id))`
- `users(id INTEGER PK, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL)`
- `sessions(token_hash TEXT PK, user_id INTEGER REFERENCES users ON DELETE CASCADE, expires_at INTEGER NOT NULL)`
- `audit(id INTEGER PK, at TEXT NOT NULL, user_email TEXT NOT NULL, action TEXT NOT NULL, product_id TEXT, detail TEXT)`

Regras da semente:
- roda só se `SELECT count(*) FROM products` for 0, numa transação (`BEGIN`/`COMMIT`);
- `position = índice × 10`;
- `data` = o produto sem `id`, `category`, `variants` e `orderOnly`.

`catalog()` monta cada produto publicado, em ordem de `position`, como `{ id, category, ...(category==='nichos' && { orderOnly:true }), ...data, variants }`:
- cada formato vira `{ id, label, priceCents }`, e `soldOut:true` só quando `stock === 0`;
- formatos inativos ficam de fora, e um produto sem formato ativo também;
- `counterpartId` sai do produto quando o par não está publicado.

`version` começa em 1 e sobe a cada gravação (Task 2).

- [ ] **Step 4: Rode e confira que passa**

Run: `node --test test/store-db.test.mjs`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add data/store-db.mjs test/store-db.test.mjs
git commit -m "Add the catalog database with a lossless seed"
```

### Task 2: Validação e gravação de produtos

**Files:**
- Modify: `data/store-db.mjs`
- Test: `test/store-db.test.mjs`

**Interfaces:**
- Consumes: `openStore` (Task 1).
- Produces:
  - `Store.list() -> AdminProduct[]`. `AdminProduct = { id, category, name, brand, image, published, updatedAt, variants:[{ id, label, priceCents, stock, active, weightG }] }`.
  - `Store.get(id) -> AdminProduct & data | undefined`.
  - `Store.create(input, userEmail) -> AdminProduct`.
  - `Store.update(id, input, userEmail) -> AdminProduct`. Exige `input.updatedAt` igual ao atual.
  - `Store.setVariant(productId, variantId, patch, userEmail) -> Variant`. `patch` tem `priceCents?`, `stock?`, `active?` e `weightG?`.
  - `class ValidationError extends Error { field }` e `class ConflictError extends Error`.
  - Constantes exportadas:
    - `CATEGORIES`;
    - `GROUPS = ['Designer','Nicho','Yusuf Bhai','Árabes','Importados','Brasil']`;
    - `FAMILY_TERMS = ['Almiscarado','Amadeirado','Ambarado','Aquático','Aromático','Atalcado','Aveludado','Cítrico','Couro','Doce','Especiado','Floral','Frutado']`;
    - `AXES = [['woody','Amadeirado'],['amber','Ambarado'],['floral','Floral'],['spice','Especiado'],['fruit','Frutado'],['velvet','Aveludado'],['citrus','Cítrico'],['sweet','Doce']]`;
    - `DEFAULT_VARIANTS = { decantes:[1 ml, 2 ml, 5 ml, 10 ml, Travel size com ids '1','2','5','10','travel'], dupes:[{id:'bottle',label:'Frasco'}], nichos:[{id:'bottle',label:'Frasco'}] }`.

- [ ] **Step 1: Escreva os testes que falham**

```js
test('create validates and publishes a new product', () => {
  const s = seeded();
  assert.throws(() => s.create({ ...valid, id: 'Bad Id' }, 'a@b.co'), e => e instanceof ValidationError && e.field === 'id');
  assert.throws(() => s.create({ ...valid, family: 'Gostoso' }, 'a@b.co'), e => e.field === 'family');
  assert.throws(() => s.create({ ...valid, profile: { ...valid.profile, strengths: { ...valid.profile.strengths, woody: 101 } } }, 'a@b.co'), e => e.field === 'profile.strengths.woody');
  assert.throws(() => s.create({ ...valid, id: 'aventus' }, 'a@b.co'), ConflictError);
  const v0 = s.version;
  s.create(valid, 'a@b.co');
  assert.ok(s.version > v0);
  assert.equal(s.catalog().at(-1).id, valid.id);
});
test('update rejects a stale updatedAt', () => {
  const s = seeded(); const p = s.get('aventus');
  s.update('aventus', { ...p, name: 'Aventus A' }, 'a@b.co');
  assert.throws(() => s.update('aventus', { ...p, name: 'Aventus B' }, 'b@b.co'), ConflictError);
});
test('update keeps fields the form does not send', () => {
  const s = seeded(); const p = s.get('yb-promise');
  s.update('yb-promise', { ...p, name: 'YB Promise' }, 'a@b.co');
  assert.deepEqual(s.catalog().find(x => x.id === 'yb-promise').video, p.video);
});
test('setVariant changes price, stock and active, and writes audit', () => {
  const s = seeded();
  s.setVariant('aventus', '5', { priceCents: 8900 }, 'a@b.co');
  const row = s.db.prepare("SELECT detail FROM audit WHERE action='variant'").get();
  assert.deepEqual(JSON.parse(row.detail), { variant: '5', priceCents: [null, 8900] });
  s.setVariant('aventus', '5', { stock: 0 }, 'a@b.co');
  assert.equal(s.catalog().find(p => p.id === 'aventus').variants.find(v => v.id === '5').soldOut, true);
  s.setVariant('aventus', '5', { active: false }, 'a@b.co');
  assert.equal(s.catalog().find(p => p.id === 'aventus').variants.some(v => v.id === '5'), false);
  assert.throws(() => s.setVariant('aventus', '5', { priceCents: -1 }, 'a@b.co'), ValidationError);
});
test('unpublishing one side of a pair drops the link on the other', () => {
  const s = seeded(); const pair = s.catalog().find(p => p.counterpartId);
  const other = s.get(pair.counterpartId);
  s.update(other.id, { ...other, published: false }, 'a@b.co');
  assert.equal(s.catalog().find(p => p.id === pair.id).counterpartId, undefined);
});
test('every family term translates to English', () => {
  for (const term of FAMILY_TERMS) assert.notEqual(translate('en', term), term, term);
});
```
`valid` é um produto completo de categoria `dupes`, com `id:'teste-novo'`, `group:'Árabes'`, `family:'Doce · amadeirado'`, perfil com uma nota em cada camada e os 8 acordes, e `variants:DEFAULT_VARIANTS.dupes`. `seeded()` = `openStore(tempFile(), { seed: products })`.

- [ ] **Step 2: Rode e confira a falha**

Run: `node --test test/store-db.test.mjs`
Expected: FAIL, "s.create is not a function".

- [ ] **Step 3: Implemente `validateProduct(input) -> normalized`, `create`, `update`, `setVariant`, `list` e `get`**

Regras de validação. O `field` do erro é o caminho, como `profile.top` e `variants.2.priceCents`.
- **Identificação:**
  - `id`: `/^[a-z0-9-]{2,80}$/`, imutável no `update`;
  - `category` dentro de `CATEGORIES`;
  - `name`: 1–120;
  - `brand`: 1–80;
  - `group` dentro de `GROUPS`.
- **Família:** 1 a 3 termos de `FAMILY_TERMS`, sem diferenciar maiúsculas. Normalize para o primeiro termo com inicial maiúscula e os demais em minúsculas, unidos por `' · '`.
- **Opcionais:**
  - `reference`: até 160;
  - `concentration`: até 60;
  - `source`: `{ name: 1–120, url: https }`.
- **Imagem:**
  - `image`: `null`, ou `/^\/(assets\/[a-z0-9-]+\.(webp|png)|uploads\/[a-f0-9]{16}\.(webp|png|jpg))$/`;
  - `imageContain`: booleano.
- **Perfil:**
  - `top`, `heart` e `base` com 1–12 notas cada, cada nota com 1–60 caracteres;
  - `strengths` com os 8 eixos de `AXES`, inteiros de 0 a 100;
  - `url`: https, opcional;
  - `label`: até 160, opcional.
- **Par:** `counterpartId`, opcional, precisa existir no banco.
- **Formatos:** de 1 a 8.
  - `id`: `/^[a-z0-9]{1,12}$/`, únicos;
  - `label`: 1–30;
  - `priceCents`: `null` ou inteiro de 0 a 10.000.000;
  - `stock`: `null` ou inteiro de 0 a 100.000;
  - `active`: booleano;
  - `weightG`: `null` ou inteiro de 1 a 30.000.

Regras de gravação:
- `update` grava `data = { ...dataAtual, ...camposEditáveis }`, para preservar `video`, `comparison`, `sharedBottle`, `communityPosition` e `imageSource`. Depois troca todos os formatos do produto, tudo numa transação.
- `create` coloca o produto no fim (`max(position)+10`).
- `updatedAt` é `new Date().toISOString()`.
- Em `setVariant`, o `field` do erro é o nome simples (`priceCents`, `stock`, `active`, `weightG`). Cada gravação insere uma linha em `audit`. Em `setVariant`, o `detail` traz só os campos alterados, como `[antes, depois]`, além de `variant`. A gravação também incrementa `version`.

- [ ] **Step 4: Rode e confira que passa**

Run: `node --test test/store-db.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/store-db.mjs test/store-db.test.mjs
git commit -m "Validate and save products, variants and audit entries"
```

### Task 3: Loja lendo do banco

**Files:**
- Create: `test/helpers.mjs` (extraia `start()` de `test/store.test.mjs`)
- Modify:
  - `server.mjs`;
  - `test/store.test.mjs` (importar `start` do helper);
  - `Dockerfile`, `compose.yaml` e `.dockerignore`;
  - `public/i18n.js` (`'Esgotado':'Sold out'`).
- Test: `test/store.test.mjs`

**Interfaces:**
- Consumes: `openStore`, `Store.catalog()` e `Store.version`.
- Produces:
  - `start(t, preview, stripeMode='off') -> { get, origin, database, storeFile, uploadDir }` em `test/helpers.mjs`. Define `BOP_STORE_DB_FILE` e `BOP_UPLOAD_DIR` dentro da pasta temporária.
  - `Store.changeMark -> string` (`` `${version}:${data_version}` ``), que o servidor compara para saber se refaz o catálogo.
  - Variáveis de ambiente novas:
    - `BOP_STORE_DB_FILE`, padrão `data/store.sqlite`;
    - `BOP_UPLOAD_DIR`, padrão `data/uploads`.

- [ ] **Step 1: Escreva o teste que falha**

Em `test/store.test.mjs`:
```js
test('the store reads products and prices from the catalog database', async t => {
  const { get, storeFile } = await start(t, true);
  const s = openStore(storeFile, {});
  s.setVariant('aventus', '5', { priceCents: 8900 }, 'test@example.com');
  const p = s.get('aventus'); s.update('aventus', { ...p, name: 'Aventus Absolu' }, 'test@example.com'); s.close();
  const { products } = await (await get('/api/catalog')).json();
  assert.equal(products.find(p => p.id === 'aventus').variants.find(v => v.id === '5').priceCents, 8900);
  assert.match(await (await get('/perfume/aventus')).text(), /<title>Decante Aventus Absolu · Creed/);
});
```
A segunda conexão grava direto no arquivo. Como o servidor não vê o `version` dela, o servidor compara `PRAGMA data_version` além de `store.version`. Veja o Step 3.

- [ ] **Step 2: Rode e confira a falha**

Run: `node --test test/store.test.mjs`
Expected: FAIL, porque o preço continua `null`.

- [ ] **Step 3: Ligue o servidor ao banco**

No `server.mjs`:
- `const store = openStore(process.env.BOP_STORE_DB_FILE ?? <data/store.sqlite>, { seed: products })` em todos os modos, prévia inclusive.
- `mkdirSync(uploadDir, { recursive: true })`.
- `current()` devolve `{ products, byId, prepared }` e só refaz quando `store.version` ou `store.db.prepare('PRAGMA data_version').get().data_version` mudar. Nesse caso refaz o JSON com brotli 11 e chama `textFiles.clear()`.
- Troque todo uso de `products`, `byId` e `catalog` em `pageHead`, `order()` e na rota `/api/catalog` por `current()`.
- A Stripe de teste continua recebendo `store.catalog()` na partida. A unificação de preços é da fase 2.
- `order()` recusa um formato com `soldOut`, com a mesma mensagem de formato indisponível.
- `shutDown` fecha o `store`.

Para usar `data_version`, exponha em `store-db.mjs` um getter `changeMark` que devolve `` `${version}:${data_version}` ``. O servidor compara só esse valor.

No deploy:
- `Dockerfile`:
  - acrescente `ENV BOP_STORE_DB_FILE=/data/store.sqlite BOP_UPLOAD_DIR=/data/uploads`;
  - acrescente `RUN mkdir -p /data && chown node:node /data` antes de `USER node`.
- `compose.yaml`: volume nomeado `store-data:/data` no serviço `store`, mais a seção `volumes:` no fim.

- [ ] **Step 4: Rode a suíte inteira**

Run: `npm test`
Expected: PASS, com os 8 testes antigos e o novo. O limite de 14.000 bytes continua valendo.

- [ ] **Step 5: Commit**

```bash
git add server.mjs test/ Dockerfile compose.yaml .dockerignore public/i18n.js
git commit -m "Serve the catalog from the database and persist it in a volume"
```

### Task 4: Login do painel

**Files:**
- Create: `admin.mjs`, `scripts/admin-user.mjs`, `public/admin/index.html`
- Modify:
  - `server.mjs` (rotas `/admin`);
  - `package.json` (script `"admin:user": "node --disable-warning=ExperimentalWarning scripts/admin-user.mjs"`);
  - `.dockerignore` (`!admin.mjs`, `!scripts/admin-user.mjs`, `!scripts/backup-store.mjs`);
  - `Dockerfile` (`COPY admin.mjs` e os dois scripts).
- Test: `test/admin.test.mjs`, com o helper `createAdminUser(storeFile, email, password) -> Promise<exitCode>` em `test/helpers.mjs`. O helper roda o script com a senha no stdin.

**Interfaces:**
- Consumes: `Store.db` (tabelas `users`, `sessions` e `audit`).
- Produces:
  - `hashPassword(password) -> Promise<string>`, no formato `scrypt$131072$8$1$<saltB64>$<hashB64>`;
  - `verifyPassword(password, stored) -> Promise<boolean>`;
  - `createAdmin({ store, secure, json, readJsonBody }) -> { api(req, res, pathname, url) -> Promise, user(req) -> { id, email } | null }`.
- Rotas:
  - `POST /admin/api/login {email,password}`;
  - `POST /admin/api/logout`;
  - `GET /admin/api/me`.

- [ ] **Step 1: Escreva os testes que falham**

```js
test('admin login, session and logout', async t => {
  const { get, origin, storeFile } = await start(t, false);
  const post = (path, body, cookie) => get(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...(cookie && { Cookie: cookie }) }, body: JSON.stringify(body) });
  assert.equal(await createAdminUser(storeFile, 'dono@example.com', 'curta'), 1);
  assert.equal(await createAdminUser(storeFile, 'dono@example.com', 'uma senha longa o bastante'), 0);
  assert.equal((await post('/admin/api/login', { email: 'dono@example.com', password: 'errada errada errada' })).status, 401);
  const ok = await post('/admin/api/login', { email: 'Dono@Example.com', password: 'uma senha longa o bastante' });
  assert.equal(ok.status, 200);
  const setCookie = ok.headers.get('set-cookie');
  assert.match(setCookie, /^bop_admin=[A-Za-z0-9_-]{43}; Path=\/admin; HttpOnly; SameSite=Strict; Max-Age=43200$/);
  const cookie = setCookie.split(';')[0];
  assert.equal((await get('/admin/api/me')).status, 401);
  assert.equal((await get('/admin/api/me', { headers: { Cookie: cookie } })).status, 200);
  assert.equal((await get('/admin/api/logout', { method: 'POST', headers: { Cookie: cookie } })).status, 403); // sem Origin
  assert.equal((await post('/admin/api/logout', {}, cookie)).status, 200);
  assert.equal((await get('/admin/api/me', { headers: { Cookie: cookie } })).status, 401);
  const page = await get('/admin/produtos/aventus');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
});
test('login locks after 5 failures for the same e-mail', async t => {
  // 5 tentativas erradas respondem 401; a 6ª responde 429 com Retry-After, mesmo com a senha certa.
});
```

- [ ] **Step 2: Rode e confira a falha**

Run: `node --test test/admin.test.mjs`
Expected: FAIL, 404 em `/admin/api/login`.

- [ ] **Step 3: Implemente `admin.mjs`, o script e as rotas**

- **Senha:**
  - entre 15 e 128 caracteres, porque o login tem um fator só (NIST SP 800-63B);
  - hash com `scrypt` assíncrono e comparação com `timingSafeEqual`;
  - e-mail em minúsculas, validado com o mesmo regex de `order()`.
- **Login:**
  - e-mail inexistente também passa por `verifyPassword` contra um hash fixo, para o tempo de resposta não revelar o e-mail;
  - resposta de erro única: "E-mail ou senha incorretos.";
  - a cada login, apague as sessões expiradas.
- **Limite de tentativas:** um `Map` em memória com até 5 falhas em 15 minutos, por e-mail e por IP, responde 429 com `Retry-After`. O IP é `req.socket.remoteAddress`. No deploy, use o último item de `X-Forwarded-For`, que é o que o Traefik acrescenta. Deixe um comentário `ponytail:` dizendo que o limite se perde quando o processo reinicia.
- **Sessão e cookie:**
  - token = `randomBytes(32).toString('base64url')`, e o banco guarda só o SHA-256 dele;
  - validade de 12 horas;
  - cookie `bop_admin=<token>; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=43200`, com `; Secure` acrescentado quando `secure` (`BOP_DEPLOYMENT=1`);
  - o logout apaga a sessão e devolve o cookie com `Max-Age=0`.
- **Origem:** todo `/admin/api/*` que não seja GET exige `Origin === (secure ? 'https://' : 'http://') + req.headers.host`. Se `Sec-Fetch-Site` vier, precisa ser `same-origin`. Caso contrário, 403.
- **Páginas:**
  - `/admin`, `/admin/produtos/novo` e `/admin/produtos/<id>` servem `public/admin/index.html`, sem `pageHead` e sem a faixa da prévia;
  - cabeçalhos `Cache-Control: no-store` e `X-Robots-Tag: noindex, nofollow`;
  - `/admin/admin.js`, `/admin/admin.css` e `/admin/money.js` entram em `publicFiles`.
- **Script `scripts/admin-user.mjs <email>`:**
  - lê a senha do stdin, sem a quebra de linha final, e abre o banco com `openStore(path, {})`;
  - cria o usuário ou troca a senha, apagando as sessões dele;
  - escreve no `audit` e sai com 1 quando a entrada for inválida.

- [ ] **Step 4: Rode e confira que passa**

Run: `node --test test/admin.test.mjs && npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add admin.mjs scripts/admin-user.mjs public/admin/index.html server.mjs package.json Dockerfile .dockerignore test/
git commit -m "Add admin login with scrypt passwords and HttpOnly sessions"
```

### Task 5: API de produtos e upload de fotos

**Files:**
- Modify: `admin.mjs`, `server.mjs` (servir `/uploads/`)
- Test: `test/admin.test.mjs`

**Interfaces:**
- Consumes:
  - `Store.list`, `get`, `create`, `update` e `setVariant`;
  - `ValidationError` e `ConflictError`;
  - as constantes da Task 2.
- Produces. Todas as rotas exigem sessão (401 sem ela):
  - `GET /admin/api/meta` → `{ categories, groups, familyTerms, axes, defaultVariants }`;
  - `GET /admin/api/products` → `AdminProduct[]`;
  - `GET /admin/api/products/:id` → produto completo, ou 404;
  - `POST /admin/api/products` → 201;
  - `PUT /admin/api/products/:id` → 200;
  - `PATCH /admin/api/products/:id/variants/:variant` → 200;
  - `POST /admin/api/uploads` → 201 `{ path }`.
- Erros:
  - `ValidationError` → 400 `{ error, field }`;
  - `ConflictError` → 409 `{ error: 'Outra pessoa alterou este produto. Recarregue para ver a versão atual.' }`.

- [ ] **Step 1: Escreva os testes que falham**

```js
test('admin edits reach the store', async t => {
  const { get, origin, storeFile } = await start(t, false);
  const cookie = await loginAsAdmin(get, origin, storeFile); // helper em test/helpers.mjs
  const send = (method, path, body, type = 'application/json') => get(path, { method, headers: { 'Content-Type': type, Origin: origin, Cookie: cookie }, body: type === 'application/json' ? JSON.stringify(body) : body });
  assert.equal((await get('/admin/api/products')).status, 401);
  assert.equal((await (await get('/admin/api/products', { headers: { Cookie: cookie } })).json()).length, 162);
  assert.equal((await send('PATCH', '/admin/api/products/aventus/variants/5', { priceCents: 8900 })).status, 200);
  const { products } = await (await get('/api/catalog')).json();
  assert.equal(products.find(p => p.id === 'aventus').variants.find(v => v.id === '5').priceCents, 8900);
  const bad = await send('PATCH', '/admin/api/products/aventus/variants/5', { priceCents: 1.5 });
  assert.deepEqual([bad.status, (await bad.json()).field], [400, 'priceCents']);
  const p = await (await get('/admin/api/products/aventus', { headers: { Cookie: cookie } })).json();
  assert.equal((await send('PUT', '/admin/api/products/aventus', { ...p, published: false })).status, 200);
  assert.equal((await get('/perfume/aventus')).status, 404);
  assert.equal((await send('PUT', '/admin/api/products/aventus', { ...p, name: 'X' })).status, 409);
});
test('uploads accept only real images and are served back', async t => {
  // POST com 'image/webp' e corpo '<svg …>' → 400.
  // POST com 'image/webp' e corpo RIFF....WEBPVP8 + 20 bytes → 201, path casa /^\/uploads\/[a-f0-9]{16}\.webp$/.
  // GET path → 200, 'image/webp', Cache-Control 'public, max-age=31536000, immutable'.
  // POST com corpo de 5 MiB + 1 → 413.
});
```

- [ ] **Step 2: Rode e confira a falha**

Run: `node --test test/admin.test.mjs`
Expected: FAIL, 404 em `/admin/api/products`.

- [ ] **Step 3: Implemente as rotas e o upload**

- **Gravação:** o e-mail da sessão vai como `userEmail` em toda gravação.
- **Upload:**
  - `Content-Type` dentro de `image/webp`, `image/jpeg` ou `image/png`, com corpo de até 5 MiB lido com `readJsonBody` adaptado ou um leitor equivalente;
  - os primeiros bytes precisam bater com o tipo declarado: WebP `RIFF`…`WEBP`, PNG `89 50 4E 47 0D 0A 1A 0A`, JPEG `FF D8 FF`;
  - nome = `randomBytes(8).toString('hex')` + extensão;
  - grave com `writeFile(…, { flag: 'wx' })`.
  - Comentário `ponytail:` dizendo que a imagem não é decodificada nem redimensionada, e que `sharp` entra se as fotos ficarem pesadas.
- **Servir `/uploads/<16 hex>.(webp|png|jpg)`:** pelo mesmo `staticFile`, com `root` = `uploadDir` e a mesma verificação de `realpath`. Acrescente `'.jpg':'image/jpeg'` ao `mime`.

- [ ] **Step 4: Rode e confira que passa**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add admin.mjs server.mjs test/
git commit -m "Add the admin product API and image uploads"
```

### Task 6: Interface do painel

**Files:**
- Create: `public/admin/admin.js`, `public/admin/admin.css`, `public/admin/money.js`
- Modify: `public/admin/index.html`
- Test: `test/admin.test.mjs` (só `money.js`; a interface é verificada no navegador)

**Interfaces:**
- Consumes: as rotas da Task 5.
- Produces:
  - `parsePrice(text: string) -> number | null`, que lança `RangeError` quando o texto é inválido;
  - `formatPrice(cents: number | null) -> string`, que devolve `'189,90'`, ou `''` para `null`.

- [ ] **Step 1: Escreva o teste que falha**

```js
test('prices typed the Brazilian way', () => {
  for (const [text, cents] of [['189,90',18990],['189.90',18990],['1.234,56',123456],['1.234',123400],['12',1200],['12,5',1250],['R$ 49,00',4900],['',null],['  ',null]])
    assert.equal(parsePrice(text), cents, text);
  for (const text of ['12,345','abc','-5','1,2,3']) assert.throws(() => parsePrice(text), RangeError, text);
  assert.equal(formatPrice(123456), '1.234,56');
  assert.equal(formatPrice(null), '');
});
```

- [ ] **Step 2: Rode e confira a falha**

Run: `node --test test/admin.test.mjs`
Expected: FAIL, o módulo `money.js` não existe.

- [ ] **Step 3: Implemente `money.js` e a interface**

`parsePrice`:
- remove `R$` e espaços;
- com vírgula: os pontos são milhar e a vírgula é o decimal;
- só com ponto: `/^\d+\.\d{1,2}$/` é decimal, e `/^\d{1,3}(\.\d{3})+$/` é milhar;
- no máximo 2 casas.

Telas de `admin.js`. É uma SPA com `history.pushState`. Todo texto entra por `textContent` ou por um `html()` com escape, igual ao de `store.js`.
1. **Login.** Formulário com e-mail e senha e o botão "Entrar". Erros aparecem numa região `aria-live`. Qualquer 401 depois disso volta para esta tela.
2. **Produtos (`/admin`).**
   - Filtros:
     - categoria;
     - busca por nome e marca;
     - caixa "Só formatos sem preço";
     - contador "N formatos sem preço".
   - Uma linha por formato, com:
     - produto (link para editar);
     - formato;
     - preço (`inputmode="decimal"`, prefixo R$);
     - estoque (vazio = sem controle);
     - ativo;
     - peso em gramas.
   - Ao sair de um campo alterado, o painel envia `PATCH` e mostra "Salvo" ou o erro naquela linha.
   - Botões "Cadastrar produto" e "Sair".
3. **Produto (`/admin/produtos/novo` e `/admin/produtos/<id>`).**
   - Identificação:
     - campos da Task 2;
     - família com até 3 opções de `familyTerms`;
     - grupo e categoria como `select`.
   - Perfil olfativo:
     - notas de saída, coração e fundo em `textarea`, uma por linha;
     - 8 campos de 0 a 100 com os rótulos de `axes`.
   - Formatos:
     - os da categoria vêm de `defaultVariants` num produto novo;
     - é possível acrescentar e remover formatos.
   - Foto: "Enviar foto" (`input type=file`), que mostra a prévia e grava o `path` em `image`.
   - Publicação: caixa "Publicado na loja".
   - Gravação:
     - "Salvar produto" envia o `updatedAt` carregado;
     - um 409 mostra a mensagem e o botão "Recarregar produto";
     - um 400 leva o foco ao campo indicado em `field`.

`admin.css` usa as cores e fontes de `style.css`, sem `style=` inline.

- [ ] **Step 4: Verifique**

Run: `npm test`
Expected: PASS.

No navegador, com `npm run admin:user -- voce@exemplo.com` e `npm start`, abra `http://127.0.0.1:4173/admin`:
- entre;
- filtre "Só formatos sem preço";
- dê o preço "189,90" a Aventus 5 ml e veja "Salvo";
- abra a ficha em `/perfume/aventus` e veja R$ 189,90;
- cadastre um produto novo com foto e veja que ele aparece em `/dupes`;
- despublique o produto e veja o 404;
- confira que o console não tem erro de CSP;
- repita em 390 px de largura.

- [ ] **Step 5: Commit**

```bash
git add public/admin/ test/admin.test.mjs
git commit -m "Add the admin interface for products, prices and stock"
```

### Task 7: Esgotado na loja, backup e documentação

**Files:**
- Create: `scripts/backup-store.mjs`
- Modify:
  - `public/store.js`;
  - `README.md`, `DOKPLOY.md` e `PENDENCIAS.md`;
  - `package.json` (`"backup": "node --disable-warning=ExperimentalWarning scripts/backup-store.mjs"`).
- Test: `test/store.test.mjs`

**Interfaces:**
- Consumes: `soldOut` nos formatos do catálogo (Task 1).

- [ ] **Step 1: Escreva o teste que falha**

```js
test('backup writes a readable copy of the catalog database', async t => {
  // Rode scripts/backup-store.mjs com BOP_STORE_DB_FILE semeado e argumento <pasta>/copia.sqlite.
  // Saída 0; openStore(copia, {}).catalog().length === 162.
});
```

- [ ] **Step 2: Rode e confira a falha**

Run: `node --test test/store.test.mjs`
Expected: FAIL, o script não existe.

- [ ] **Step 3: Implemente**

- **Backup:** `backup-store.mjs <destino>` roda `VACUUM INTO ?` no banco de `BOP_STORE_DB_FILE` e recusa um destino que já exista.
- **Esgotado em `store.js`:**
  - na ficha, um formato com `soldOut` aparece como "<rótulo> · Esgotado", com o `radio` desabilitado, e o primeiro formato disponível vem marcado;
  - o "+" do cartão usa o primeiro formato disponível e some quando todos estão esgotados;
  - `add()` recusa um formato com `soldOut`;
  - na abertura, a sacola descarta linhas com formato `soldOut`.
- **Documentação:**
  - `README.md`: seção "Painel admin", que troca o parágrafo de `data/prices.json`. Os JSONs passam a ser só a semente de um banco vazio.
  - `DOKPLOY.md`:
    - volume `store-data`;
    - criação do usuário com `read -rs P; printf '%s\n' "$P" | docker compose exec -T store node scripts/admin-user.mjs <email>`;
    - backup com `docker compose exec store node scripts/backup-store.mjs /data/backup-<data>.sqlite` e cópia da pasta `/data/uploads`.
  - `PENDENCIAS.md`: marque "Preços" como resolvido pelo painel (preencher pelo `/admin`) e aponte para `docs/ECOMMERCE.md` nas fases 2 a 4.

- [ ] **Step 4: Verifique**

Run: `npm test`
Expected: PASS.

No navegador:
- marque estoque 0 em YB Promise 1 ml pelo painel;
- abra `/perfume/decant-yb-promise` e veja "1 ml · Esgotado" desabilitado e 2 ml selecionado.

- [ ] **Step 5: Commit**

```bash
git add scripts/backup-store.mjs public/store.js README.md DOKPLOY.md PENDENCIAS.md package.json test/
git commit -m "Show sold-out formats, add the catalog backup and document the admin"
```
