import { formatPrice, parsePrice } from './money.js';

const main = document.querySelector('#main');
const header = document.querySelector('#admin-header');
const toast = document.querySelector('#admin-toast');

const CATEGORY_LABELS = {
  decantes: 'Decantes',
  dupes: 'Dupes',
  nichos: 'Nichos',
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const MAX_VARIANTS = 8;

const html = value =>
  String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));

const normalizeText = value =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

class UnauthorizedError extends Error {
  constructor() {
    super('Unauthorized');
    this.name = 'UnauthorizedError';
  }
}

const state = {
  user: null,
  meta: null,
  products: [],
  filters: {
    category: '',
    search: '',
    onlyUnpriced: false,
  },
  form: null,
  renderSeq: 0,
  patchSeq: new Map(),
  toastTimer: null,
  pendingBanner: null,
};

function flash(text) {
  clearTimeout(state.toastTimer);
  toast.textContent = text;
  toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3500);
}

function normalizeCategories(raw) {
  if (!Array.isArray(raw)) {
    return Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ id, label }));
  }
  return raw.map(item => {
    if (typeof item === 'string') {
      return { id: item, label: CATEGORY_LABELS[item] ?? item };
    }
    if (Array.isArray(item)) {
      return { id: String(item[0]), label: String(item[1] ?? CATEGORY_LABELS[item[0]] ?? item[0]) };
    }
    const id = String(item?.id ?? '');
    return { id, label: String(item?.label ?? item?.title ?? CATEGORY_LABELS[id] ?? id) };
  });
}

function categoryLabel(id) {
  const found = state.meta?.categories?.find(c => c.id === id);
  return found?.label ?? CATEGORY_LABELS[id] ?? id;
}

function parseRoute(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin') return { view: 'list' };
  if (clean === '/admin/produtos/novo') return { view: 'new' };
  const match = /^\/admin\/produtos\/([^/]+)$/.exec(clean);
  if (match) {
    try {
      return { view: 'edit', id: decodeURIComponent(match[1]) };
    } catch {
      return { view: 'not-found' };
    }
  }
  return { view: 'not-found' };
}

function formatRetryAfter(headerValue) {
  const seconds = Number(headerValue);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  }
  if (seconds < 60) {
    return `Muitas tentativas. Aguarde ${Math.ceil(seconds)} segundos e tente novamente.`;
  }
  const minutes = Math.ceil(seconds / 60);
  return `Muitas tentativas. Aguarde ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'} e tente novamente.`;
}

async function api(path, options = {}) {
  const headers = {};
  let body;

  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.json);
  } else if (options.body !== undefined) {
    if (options.contentType) headers['Content-Type'] = options.contentType;
    body = options.body;
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers,
    body,
  });

  const data = await response.json().catch(() => null);

  if (response.status === 401 && !options.allowUnauthorized) {
    handleUnauthorized();
    throw new UnauthorizedError();
  }

  return { response, data };
}

function handleUnauthorized(message = 'Sua sessão expirou. Entre novamente.', isError = true) {
  state.user = null;
  state.form = null;
  renderLogin({ message, isError });
}

async function ensureMeta() {
  if (state.meta) return state.meta;
  const { response, data } = await api('/admin/api/meta');
  if (!response.ok || !data) {
    throw new Error(data?.error ?? 'Não foi possível carregar os metadados do catálogo.');
  }
  state.meta = {
    categories: normalizeCategories(data.categories),
    groups: Array.isArray(data.groups) ? data.groups : [],
    familyTerms: Array.isArray(data.familyTerms) ? data.familyTerms : [],
    axes: Array.isArray(data.axes) ? data.axes : [],
    defaultVariants: data.defaultVariants ?? {},
  };
  return state.meta;
}

function renderHeader() {
  if (!state.user) {
    header.hidden = true;
    header.replaceChildren();
    return;
  }
  header.hidden = false;
  header.innerHTML = `<div class="wrap admin-header-inner">
    <a class="admin-brand" href="/admin" data-admin-route>
      <img src="/assets/marca-header.webp" width="34" height="37" alt="">
      <span>Best of <strong>Perfumary</strong></span>
      <span class="admin-brand-tag">Painel</span>
    </a>
    <nav class="admin-nav" aria-label="Ações do painel">
      ${state.user.email ? `<span class="admin-user" title="${html(state.user.email)}">${html(state.user.email)}</span>` : ''}
      <a class="button" href="/" target="_blank" rel="noopener noreferrer">Ver loja <span aria-hidden="true">↗</span></a>
      <button type="button" class="button gold" data-new-product>Cadastrar produto</button>
      <button type="button" class="button" data-logout>Sair</button>
    </nav>
  </div>`;
}

function renderLogin({ message = '', isError = true } = {}) {
  state.renderSeq++;
  renderHeader();
  document.title = 'Entrar · Painel · Best of Perfumary';
  main.innerHTML = `<section class="login-shell" aria-labelledby="login-title">
    <div class="login-brand">
      <img src="/assets/marca-header.webp" width="34" height="37" alt="">
      <span>Best of <strong>Perfumary</strong></span>
    </div>
    <h1 id="login-title">Entrar no painel</h1>
    <p>Acesse com seu e-mail e senha para gerenciar produtos, preços, estoque e fotos.</p>
    <form id="login-form" class="login-form" novalidate>
      <div class="field-group">
        <label for="login-email">E-mail</label>
        <input id="login-email" name="email" type="email" class="field" autocomplete="username" required maxlength="254">
      </div>
      <div class="field-group">
        <label for="login-password">Senha</label>
        <input id="login-password" name="password" type="password" class="field" autocomplete="current-password" required maxlength="128">
      </div>
      <div id="login-status" class="${isError ? 'form-error' : 'form-notice'}" role="alert" aria-live="assertive" ${message ? '' : 'hidden'}>${html(message)}</div>
      <button type="submit" class="button gold">Entrar</button>
    </form>
  </section>`;
  main.querySelector('#login-email')?.focus();
}

function renderFatalError(message) {
  renderHeader();
  main.innerHTML = `<div class="wrap">
    <div class="banner banner-error" role="alert" aria-live="assertive">
      <span>${html(message)}</span>
      <button type="button" class="button" data-retry-view>Tentar novamente</button>
    </div>
  </div>`;
}

function getScopedRows() {
  const { category, search } = state.filters;
  const needle = normalizeText(search);
  const rows = [];
  for (const product of state.products) {
    if (category && product.category !== category) continue;
    if (needle && !normalizeText(`${product.name} ${product.brand}`).includes(needle)) continue;
    for (const variant of product.variants ?? []) {
      rows.push({ product, variant });
    }
  }
  return rows;
}

function updateListCounters(scopedRows, visibleCount) {
  const unpricedEl = main.querySelector('#unpriced-count');
  const shownEl = main.querySelector('#shown-count');
  const rows = scopedRows ?? getScopedRows();
  const unpriced = rows.filter(({ variant }) => variant.priceCents === null || variant.priceCents === undefined).length;
  if (unpricedEl) {
    unpricedEl.textContent = `${unpriced} ${unpriced === 1 ? 'formato sem preço' : 'formatos sem preço'}`;
  }
  if (shownEl && typeof visibleCount === 'number') {
    shownEl.textContent = `${visibleCount} ${visibleCount === 1 ? 'formato exibido' : 'formatos exibidos'} de ${rows.length}`;
  }
}

function renderListRows() {
  const container = main.querySelector('#variants-container');
  if (!container) return;

  const scopedRows = getScopedRows();
  const filteredRows = state.filters.onlyUnpriced
    ? scopedRows.filter(({ variant }) => variant.priceCents === null || variant.priceCents === undefined)
    : scopedRows;

  updateListCounters(scopedRows, filteredRows.length);

  if (!filteredRows.length) {
    container.innerHTML = `<div class="table-shell"><p class="empty-state">Nenhum formato encontrado para os filtros atuais.</p></div>`;
    return;
  }

  const bodyMarkup = filteredRows
    .map(({ product, variant }, index) => {
      const rid = `row-${index}`;
      const productHref = `/admin/produtos/${encodeURIComponent(product.id)}`;
      const priceValue = formatPrice(variant.priceCents);
      const stockValue = variant.stock === null || variant.stock === undefined ? '' : String(variant.stock);
      const weightValue = variant.weightG === null || variant.weightG === undefined ? '' : String(variant.weightG);
      const activeChecked = variant.active !== false;
      const ariaContext = `${product.name} (${variant.label})`;

      return `<tr data-product-id="${html(product.id)}" data-variant-id="${html(variant.id)}">
        <td class="col-product">
          <a class="product-cell-link" href="${productHref}" data-admin-route>${html(product.name)}</a>
          <div class="product-cell-meta">
            <span>${html(product.brand)}</span>
            <span>·</span>
            <span>${html(categoryLabel(product.category))}</span>
            ${product.published === false ? '<span class="draft-badge">Rascunho</span>' : ''}
          </div>
        </td>
        <td class="col-format">
          <span class="cell-mobile-label">Formato</span>
          <span>${html(variant.label)}</span>
        </td>
        <td class="col-price">
          <label class="cell-mobile-label" for="${rid}-price">Preço · ${html(ariaContext)}</label>
          <div class="money-input">
            <span class="money-prefix" aria-hidden="true">R$</span>
            <input id="${rid}-price" class="field" type="text" inputmode="decimal" placeholder="Sob consulta" value="${html(priceValue)}" data-patch-field="priceCents" data-product-id="${html(product.id)}" data-variant-id="${html(variant.id)}">
          </div>
        </td>
        <td class="col-stock">
          <label class="cell-mobile-label" for="${rid}-stock">Estoque · ${html(ariaContext)}</label>
          <input id="${rid}-stock" class="field table-field" type="number" inputmode="numeric" min="0" max="100000" step="1" placeholder="Sem controle" value="${html(stockValue)}" data-patch-field="stock" data-product-id="${html(product.id)}" data-variant-id="${html(variant.id)}">
        </td>
        <td class="col-active">
          <label class="active-toggle" for="${rid}-active">
            <input id="${rid}-active" type="checkbox" ${activeChecked ? 'checked' : ''} data-patch-field="active" data-product-id="${html(product.id)}" data-variant-id="${html(variant.id)}">
            <span class="cell-mobile-label">Ativo</span>
            <span class="sr-only">Ativo · ${html(ariaContext)}</span>
          </label>
        </td>
        <td class="col-weight">
          <label class="cell-mobile-label" for="${rid}-weight">Peso (g) · ${html(ariaContext)}</label>
          <input id="${rid}-weight" class="field table-field" type="number" inputmode="numeric" min="1" max="30000" step="1" placeholder="g" value="${html(weightValue)}" data-patch-field="weightG" data-product-id="${html(product.id)}" data-variant-id="${html(variant.id)}">
        </td>
        <td class="col-status">
          <span class="row-status" role="status" aria-live="polite" data-row-status></span>
        </td>
      </tr>`;
    })
    .join('');

  container.innerHTML = `<div class="table-shell">
    <table class="variants-table">
      <thead>
        <tr>
          <th scope="col">Produto</th>
          <th scope="col">Formato</th>
          <th scope="col">Preço</th>
          <th scope="col">Estoque</th>
          <th scope="col">Ativo</th>
          <th scope="col">Peso (g)</th>
          <th scope="col">Situação</th>
        </tr>
      </thead>
      <tbody>${bodyMarkup}</tbody>
    </table>
  </div>`;
}

async function renderList(seq) {
  document.title = 'Produtos · Painel · Best of Perfumary';
  renderHeader();
  main.innerHTML = `<div class="wrap loading-state"><p>Carregando produtos…</p></div>`;

  try {
    const meta = await ensureMeta();
    const { response, data } = await api('/admin/api/products');
    if (seq !== state.renderSeq) return;
    if (!response.ok || !Array.isArray(data)) {
      renderFatalError(data?.error ?? 'Não foi possível carregar os produtos.');
      return;
    }
    state.products = data;
    state.form = null;

    const notice = state.pendingBanner;
    state.pendingBanner = null;

    main.innerHTML = `<div class="wrap">
      ${notice ? `<div class="banner ${notice.type === 'error' ? 'banner-error' : 'banner-ok'}" role="status" aria-live="polite">${html(notice.text)}</div>` : ''}
      <div class="page-head">
        <div class="page-head-copy">
          <h1>Produtos e formatos</h1>
          <p>Edite preço, estoque, disponibilidade e peso direto na grade. As alterações salvam ao sair do campo.</p>
        </div>
      </div>
      <section class="filter-panel" aria-label="Filtros da grade">
        <div class="filter-controls">
          <div class="field-group">
            <label for="filter-category">Categoria</label>
            <select id="filter-category" class="field">
              <option value="">Todas as categorias</option>
              ${meta.categories.map(c => `<option value="${html(c.id)}" ${state.filters.category === c.id ? 'selected' : ''}>${html(c.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field-group">
            <label for="filter-search">Buscar por nome ou marca</label>
            <input id="filter-search" class="field" type="search" placeholder="Ex.: Aventus, Creed, Yusuf Bhai" value="${html(state.filters.search)}">
          </div>
          <label class="checkbox-label">
            <input id="filter-unpriced" type="checkbox" ${state.filters.onlyUnpriced ? 'checked' : ''}>
            <span>Só formatos sem preço</span>
          </label>
        </div>
        <div class="filter-summary">
          <span id="unpriced-count" class="unpriced-counter" role="status" aria-live="polite"></span>
          <span id="shown-count" class="muted" aria-live="polite"></span>
        </div>
      </section>
      <div id="variants-container"></div>
    </div>`;

    renderListRows();
  } catch (err) {
    if (err instanceof UnauthorizedError) return;
    if (seq !== state.renderSeq) return;
    renderFatalError(err.message || 'Não foi possível carregar o painel.');
  }
}

function parseOptionalNonNegInt(raw, min, max, label) {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: `${label} deve ser um número inteiro.` };
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { ok: false, error: `${label} deve ficar entre ${min} e ${max.toLocaleString('pt-BR')}.` };
  }
  return { ok: true, value: num };
}

function findVariant(productId, variantId) {
  const product = state.products.find(p => p.id === productId);
  const variant = product?.variants?.find(v => v.id === variantId);
  return { product, variant };
}

function setRowStatus(row, text, stateName = '') {
  const statusEl = row?.querySelector('[data-row-status]');
  if (!statusEl) return;
  statusEl.textContent = text;
  if (stateName) statusEl.dataset.state = stateName;
  else delete statusEl.dataset.state;
}

async function commitVariantField(input) {
  const field = input.dataset.patchField;
  const productId = input.dataset.productId;
  const variantId = input.dataset.variantId;
  const row = input.closest('tr');
  const { product, variant } = findVariant(productId, variantId);
  if (!product || !variant) return;

  let nextValue;
  if (field === 'priceCents') {
    try {
      nextValue = parsePrice(input.value);
    } catch {
      input.setAttribute('aria-invalid', 'true');
      setRowStatus(row, 'Preço inválido (ex.: 189,90).', 'error');
      return;
    }
    if (nextValue !== null && nextValue > 10_000_000) {
      input.setAttribute('aria-invalid', 'true');
      setRowStatus(row, 'Preço acima do limite permitido.', 'error');
      return;
    }
  } else if (field === 'stock') {
    if (input.validity?.badInput) {
      input.setAttribute('aria-invalid', 'true');
      setRowStatus(row, 'Estoque deve ser um número inteiro.', 'error');
      return;
    }
    const parsed = parseOptionalNonNegInt(input.value, 0, 100_000, 'Estoque');
    if (!parsed.ok) {
      input.setAttribute('aria-invalid', 'true');
      setRowStatus(row, parsed.error, 'error');
      return;
    }
    nextValue = parsed.value;
  } else if (field === 'weightG') {
    if (input.validity?.badInput) {
      input.setAttribute('aria-invalid', 'true');
      setRowStatus(row, 'Peso deve ser um número inteiro.', 'error');
      return;
    }
    const parsed = parseOptionalNonNegInt(input.value, 1, 30_000, 'Peso');
    if (!parsed.ok) {
      input.setAttribute('aria-invalid', 'true');
      setRowStatus(row, parsed.error, 'error');
      return;
    }
    nextValue = parsed.value;
  } else if (field === 'active') {
    nextValue = Boolean(input.checked);
  } else {
    return;
  }

  const currentValue = field === 'active' ? variant.active !== false : (variant[field] ?? null);
  if (nextValue === currentValue) {
    if (input.getAttribute('aria-invalid') === 'true') {
      input.removeAttribute('aria-invalid');
      setRowStatus(row, '');
    }
    if (field === 'priceCents') input.value = formatPrice(currentValue);
    return;
  }

  input.removeAttribute('aria-invalid');
  setRowStatus(row, 'Salvando…');

  const key = `${productId}:${variantId}:${field}`;
  const reqId = (state.patchSeq.get(key) ?? 0) + 1;
  state.patchSeq.set(key, reqId);

  try {
    const { response, data } = await api(
      `/admin/api/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
      { method: 'PATCH', json: { [field]: nextValue } },
    );

    if (state.patchSeq.get(key) !== reqId) return;

    if (!response.ok) {
      input.setAttribute('aria-invalid', 'true');
      if (field === 'active') input.checked = currentValue;
      setRowStatus(row, data?.error ?? 'Não foi possível salvar.', 'error');
      return;
    }

    if (data && typeof data === 'object') {
      if ('priceCents' in data) variant.priceCents = data.priceCents;
      if ('stock' in data) variant.stock = data.stock;
      if ('active' in data) variant.active = data.active;
      if ('weightG' in data) variant.weightG = data.weightG;
    } else {
      variant[field] = nextValue;
    }

    if (field === 'priceCents' && document.activeElement !== input) {
      input.value = formatPrice(variant.priceCents);
    }

    input.removeAttribute('aria-invalid');
    setRowStatus(row, 'Salvo', 'saved');
    updateListCounters();
  } catch (err) {
    if (err instanceof UnauthorizedError) return;
    if (state.patchSeq.get(key) !== reqId) return;
    input.setAttribute('aria-invalid', 'true');
    if (field === 'active') input.checked = currentValue;
    setRowStatus(row, 'Erro de conexão. Tente novamente.', 'error');
  }
}

function defaultVariantsFor(category) {
  const list = state.meta?.defaultVariants?.[category];
  if (Array.isArray(list) && list.length) {
    return list.map(v => ({
      id: String(v.id ?? ''),
      label: String(v.label ?? ''),
      priceText: formatPrice(v.priceCents ?? null),
      stockText: v.stock === null || v.stock === undefined ? '' : String(v.stock),
      weightText: v.weightG === null || v.weightG === undefined ? '' : String(v.weightG),
      active: v.active !== false,
    }));
  }
  return [{ id: 'bottle', label: 'Frasco', priceText: '', stockText: '', weightText: '', active: true }];
}

function parseFamilyTerms(familyStr, allowedTerms) {
  if (!familyStr || typeof familyStr !== 'string') return [];
  const lookup = new Map(allowedTerms.map(term => [term.toLowerCase(), term]));
  const picked = [];
  for (const part of familyStr.split('·')) {
    const match = lookup.get(part.trim().toLowerCase());
    if (match && !picked.includes(match) && picked.length < 3) {
      picked.push(match);
    }
  }
  return picked;
}

function formatFamilySelection(terms) {
  return terms.map((term, i) => (i === 0 ? term : term.toLowerCase())).join(' · ');
}

function syncVariantsFromDom() {
  if (!state.form) return;
  const cards = [...main.querySelectorAll('[data-variant-card]')];
  if (!cards.length) return;
  state.form.variants = cards.map(card => ({
    id: card.querySelector('[data-v-id]')?.value ?? '',
    label: card.querySelector('[data-v-label]')?.value ?? '',
    priceText: card.querySelector('[data-v-price]')?.value ?? '',
    stockText: card.querySelector('[data-v-stock]')?.value ?? '',
    weightText: card.querySelector('[data-v-weight]')?.value ?? '',
    active: Boolean(card.querySelector('[data-v-active]')?.checked),
  }));
}

function renderVariantsEditor() {
  const container = main.querySelector('#variants-editor');
  const addButton = main.querySelector('[data-add-variant]');
  if (!container || !state.form) return;

  const variants = state.form.variants;
  if (addButton) addButton.disabled = variants.length >= MAX_VARIANTS;

  container.innerHTML = variants
    .map((v, i) => `<div class="variant-card" data-variant-card="${i}">
      <div class="variant-card-head">
        <span class="variant-card-title">Formato ${i + 1}</span>
        <button type="button" class="button button-danger button-small" data-remove-variant="${i}" ${variants.length <= 1 ? 'disabled' : ''}>Remover formato</button>
      </div>
      <div class="variant-card-grid">
        <div class="field-group">
          <label for="variant-${i}-id">Código do formato</label>
          <input id="variant-${i}-id" class="field" type="text" maxlength="12" placeholder="Ex.: 5, travel, bottle" value="${html(v.id)}" data-v-id data-field-path="variants.${i}.id">
        </div>
        <div class="field-group">
          <label for="variant-${i}-label">Rótulo</label>
          <input id="variant-${i}-label" class="field" type="text" maxlength="30" placeholder="Ex.: 5 ml, Frasco" value="${html(v.label)}" data-v-label data-field-path="variants.${i}.label">
        </div>
        <div class="field-group">
          <label for="variant-${i}-price">Preço</label>
          <div class="money-input">
            <span class="money-prefix" aria-hidden="true">R$</span>
            <input id="variant-${i}-price" class="field" type="text" inputmode="decimal" placeholder="Sob consulta" value="${html(v.priceText)}" data-v-price data-field-path="variants.${i}.priceCents">
          </div>
        </div>
        <div class="field-group">
          <label for="variant-${i}-stock">Estoque (vazio = sem controle)</label>
          <input id="variant-${i}-stock" class="field" type="number" inputmode="numeric" min="0" max="100000" step="1" placeholder="Sem controle" value="${html(v.stockText)}" data-v-stock data-field-path="variants.${i}.stock">
        </div>
        <div class="field-group">
          <label for="variant-${i}-weight">Peso em gramas</label>
          <input id="variant-${i}-weight" class="field" type="number" inputmode="numeric" min="1" max="30000" step="1" placeholder="Opcional" value="${html(v.weightText)}" data-v-weight data-field-path="variants.${i}.weightG">
        </div>
        <div class="field-group">
          <label class="checkbox-label" for="variant-${i}-active">
            <input id="variant-${i}-active" type="checkbox" ${v.active ? 'checked' : ''} data-v-active data-field-path="variants.${i}.active">
            <span>Formato ativo na loja</span>
          </label>
        </div>
      </div>
    </div>`)
    .join('');
}

function renderPhotoPreview() {
  const previewEl = main.querySelector('#photo-preview');
  const removeBtn = main.querySelector('[data-remove-photo]');
  const pathInfo = main.querySelector('#photo-path-info');
  if (!previewEl || !state.form) return;

  const image = state.form.image;
  const contain = Boolean(main.querySelector('#field-imageContain')?.checked ?? state.form.imageContain);

  if (image) {
    previewEl.innerHTML = `<img src="${html(image)}" alt="Prévia da foto do produto"${contain ? ' data-portrait' : ''}>`;
    if (removeBtn) removeBtn.hidden = false;
    if (pathInfo) pathInfo.textContent = `Arquivo atual: ${image}`;
  } else {
    previewEl.innerHTML = '<span>Nenhuma foto enviada.</span>';
    if (removeBtn) removeBtn.hidden = true;
    if (pathInfo) pathInfo.textContent = 'Aceita WebP, PNG ou JPG até 5 MB.';
  }
}

function updateFamilyUi() {
  if (!state.form) return;
  const selected = state.form.selectedFamily;
  const summaryEl = main.querySelector('#family-summary');
  if (summaryEl) {
    summaryEl.textContent = selected.length
      ? `Selecionada: ${formatFamilySelection(selected)} (${selected.length}/3)`
      : 'Nenhuma selecionada (0/3)';
  }
  const atLimit = selected.length >= 3;
  for (const input of main.querySelectorAll('[data-family-term]')) {
    const isChecked = selected.includes(input.value);
    input.checked = isChecked;
    input.disabled = atLimit && !isChecked;
  }
}

function showProductAlert({ text = '', type = 'error', conflict = false } = {}) {
  const banner = main.querySelector('#product-alert');
  if (!banner) return;
  if (!text) {
    banner.hidden = true;
    banner.replaceChildren();
    return;
  }
  banner.hidden = false;
  banner.className = `banner ${type === 'ok' ? 'banner-ok' : 'banner-error'}`;
  banner.setAttribute('role', type === 'ok' ? 'status' : 'alert');
  banner.setAttribute('aria-live', type === 'ok' ? 'polite' : 'assertive');
  banner.innerHTML = `<span>${html(text)}</span>${conflict ? '<button type="button" class="button gold" data-reload-product>Recarregar produto</button>' : ''}`;
}

function focusField(fieldPath) {
  if (!fieldPath) return;
  const escaped = CSS.escape(String(fieldPath));
  let target = main.querySelector(`[data-field-path="${escaped}"]`);
  if (!target) {
    target = main.querySelector(`[data-field-path^="${escaped}."]`);
  }
  if (!target) return;

  let focusable = target;
  if (!focusable.matches('input, select, textarea, button')) {
    focusable = target.querySelector('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)') ?? target;
  }

  if (focusable.matches('input, select, textarea')) {
    focusable.setAttribute('aria-invalid', 'true');
  }
  focusable.scrollIntoView({ block: 'center', behavior: 'smooth' });
  focusable.focus({ preventScroll: true });
}

function renderProductFormMarkup(product, mode) {
  const meta = state.meta;
  const isEdit = mode === 'edit';
  const defaultCategory = product?.category ?? meta.categories[0]?.id ?? 'decantes';
  const defaultGroup = product?.group ?? meta.groups[0] ?? '';

  state.form = {
    mode,
    loaded: isEdit ? product : null,
    image: product?.image ?? null,
    imageContain: Boolean(product?.imageContain),
    selectedFamily: parseFamilyTerms(product?.family, meta.familyTerms),
    variants: isEdit && Array.isArray(product?.variants) && product.variants.length
      ? product.variants.map(v => ({
          id: String(v.id ?? ''),
          label: String(v.label ?? ''),
          priceText: formatPrice(v.priceCents ?? null),
          stockText: v.stock === null || v.stock === undefined ? '' : String(v.stock),
          weightText: v.weightG === null || v.weightG === undefined ? '' : String(v.weightG),
          active: v.active !== false,
        }))
      : defaultVariantsFor(defaultCategory),
    variantsTouched: isEdit,
    saving: false,
    uploading: false,
  };

  const topNotes = (product?.profile?.top ?? []).join('\n');
  const heartNotes = (product?.profile?.heart ?? []).join('\n');
  const baseNotes = (product?.profile?.base ?? []).join('\n');
  const published = isEdit ? product?.published !== false : true;
  const storeHref = isEdit ? `/perfume/${encodeURIComponent(product.id)}` : '';

  const notice = state.pendingBanner;
  state.pendingBanner = null;

  document.title = isEdit
    ? `${product.name} · Painel · Best of Perfumary`
    : 'Cadastrar produto · Painel · Best of Perfumary';

  const datalistOptions = state.products
    .filter(p => !isEdit || p.id !== product.id)
    .map(p => `<option value="${html(p.id)}">${html(p.name)} · ${html(p.brand)}</option>`)
    .join('');

  main.innerHTML = `<div class="wrap wrap-narrow">
    <div class="back-row">
      <a class="inline-link" href="/admin" data-admin-route>← Voltar para produtos</a>
    </div>
    <div class="page-head">
      <div class="page-head-copy">
        <h1>${isEdit ? 'Editar produto' : 'Cadastrar produto'}</h1>
        ${isEdit ? `<p id="product-subtitle">${html(product.name)} · ${html(product.brand)}</p>` : '<p>Preencha identificação, perfil olfativo, foto e formatos do produto.</p>'}
      </div>
      ${isEdit ? `<div class="page-head-actions">
        <a id="store-product-link" class="button" href="${storeHref}" target="_blank" rel="noopener noreferrer" ${published ? '' : 'hidden'}>Ver na loja <span aria-hidden="true">↗</span></a>
      </div>` : ''}
    </div>

    <div id="product-alert" class="banner ${notice ? (notice.type === 'error' ? 'banner-error' : 'banner-ok') : ''}" role="${notice?.type === 'ok' ? 'status' : 'alert'}" aria-live="${notice?.type === 'ok' ? 'polite' : 'assertive'}" ${notice ? '' : 'hidden'}>${notice ? `<span>${html(notice.text)}</span>` : ''}</div>

    <form id="product-form" class="product-form" novalidate>
      <section class="form-section" aria-labelledby="sec-id">
        <div class="form-section-head">
          <h2 id="sec-id">Identificação</h2>
        </div>

        <div class="form-grid-2">
          <div class="field-group">
            <label for="field-id">Identificador (URL)</label>
            <input id="field-id" name="id" type="text" class="field" maxlength="80" placeholder="Ex.: aventus-absolu" value="${html(product?.id ?? '')}" ${isEdit ? 'readonly' : 'required'} data-field-path="id">
            <span class="field-hint">${isEdit ? 'O identificador não pode ser alterado após o cadastro.' : '2 a 80 caracteres: letras minúsculas, números e hífen.'}</span>
          </div>
          <div class="field-group">
            <label for="field-category">Categoria</label>
            <select id="field-category" name="category" class="field" data-field-path="category">
              ${meta.categories.map(c => `<option value="${html(c.id)}" ${defaultCategory === c.id ? 'selected' : ''}>${html(c.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field-group">
            <label for="field-name">Nome</label>
            <input id="field-name" name="name" type="text" class="field" maxlength="120" required value="${html(product?.name ?? '')}" data-field-path="name">
          </div>
          <div class="field-group">
            <label for="field-brand">Marca</label>
            <input id="field-brand" name="brand" type="text" class="field" maxlength="80" required value="${html(product?.brand ?? '')}" data-field-path="brand">
          </div>
          <div class="field-group">
            <label for="field-group">Grupo</label>
            <select id="field-group" name="group" class="field" data-field-path="group">
              ${meta.groups.map(g => `<option value="${html(g)}" ${defaultGroup === g ? 'selected' : ''}>${html(g)}</option>`).join('')}
            </select>
          </div>
          <div class="field-group">
            <label for="field-concentration">Concentração (opcional)</label>
            <input id="field-concentration" name="concentration" type="text" class="field" maxlength="60" placeholder="Ex.: Eau de Parfum" value="${html(product?.concentration ?? '')}" data-field-path="concentration">
          </div>
          <div class="field-group">
            <label for="field-reference">Referência olfativa (opcional)</label>
            <input id="field-reference" name="reference" type="text" class="field" maxlength="160" placeholder="Ex.: Aventus · Creed" value="${html(product?.reference ?? '')}" data-field-path="reference">
          </div>
          <div class="field-group">
            <label for="field-counterpartId">Par no catálogo (ID opcional)</label>
            <input id="field-counterpartId" name="counterpartId" type="text" class="field" maxlength="80" list="product-ids-list" placeholder="ID do frasco ou decante correspondente" value="${html(product?.counterpartId ?? '')}" data-field-path="counterpartId">
            <datalist id="product-ids-list">${datalistOptions}</datalist>
          </div>
          <div class="field-group">
            <label for="field-source-name">Nome da fonte (opcional)</label>
            <input id="field-source-name" name="sourceName" type="text" class="field" maxlength="120" placeholder="Ex.: Ficha oficial da marca" value="${html(product?.source?.name ?? '')}" data-field-path="source.name">
          </div>
          <div class="field-group">
            <label for="field-source-url">URL da fonte (opcional, https)</label>
            <input id="field-source-url" name="sourceUrl" type="url" class="field" placeholder="https://…" value="${html(product?.source?.url ?? '')}" data-field-path="source.url">
          </div>
        </div>

        <fieldset class="family-fieldset" data-field-path="family">
          <legend>Família olfativa (escolha de 1 a 3)</legend>
          <p id="family-summary" class="family-summary" aria-live="polite"></p>
          <div class="family-grid">
            ${meta.familyTerms.map((term, idx) => `<label class="family-option" for="family-term-${idx}">
              <input id="family-term-${idx}" type="checkbox" value="${html(term)}" data-family-term>
              <span>${html(term)}</span>
            </label>`).join('')}
          </div>
        </fieldset>
      </section>

      <section class="form-section" aria-labelledby="sec-photo">
        <div class="form-section-head">
          <h2 id="sec-photo">Foto</h2>
        </div>
        <div class="photo-layout">
          <div id="photo-preview" class="photo-preview"></div>
          <div class="photo-controls">
            <label for="product-photo-file" class="sr-only">Arquivo da foto</label>
            <input id="product-photo-file" type="file" accept="image/webp,image/png,image/jpeg" class="sr-only" tabindex="-1">
            <div class="photo-actions">
              <button type="button" class="button" data-upload-photo data-field-path="image">Enviar foto</button>
              <button type="button" class="button button-danger" data-remove-photo hidden>Remover foto</button>
            </div>
            <p id="photo-path-info" class="field-hint"></p>
            <p id="photo-status" class="field-status" role="status" aria-live="polite"></p>
            <label class="checkbox-label" for="field-imageContain">
              <input id="field-imageContain" name="imageContain" type="checkbox" ${state.form.imageContain ? 'checked' : ''} data-field-path="imageContain">
              <span>Mostrar frasco inteiro sem recorte</span>
            </label>
          </div>
        </div>
      </section>

      <section class="form-section" aria-labelledby="sec-profile">
        <div class="form-section-head">
          <h2 id="sec-profile">Perfil olfativo</h2>
        </div>

        <div class="form-grid-3">
          <div class="field-group">
            <label for="field-profile-top">Notas de saída (uma por linha)</label>
            <textarea id="field-profile-top" name="profileTop" class="field" rows="4" placeholder="Bergamota&#10;Maçã" data-field-path="profile.top">${html(topNotes)}</textarea>
          </div>
          <div class="field-group">
            <label for="field-profile-heart">Notas de coração (uma por linha)</label>
            <textarea id="field-profile-heart" name="profileHeart" class="field" rows="4" placeholder="Jasmim&#10;Patchouli" data-field-path="profile.heart">${html(heartNotes)}</textarea>
          </div>
          <div class="field-group">
            <label for="field-profile-base">Notas de fundo (uma por linha)</label>
            <textarea id="field-profile-base" name="profileBase" class="field" rows="4" placeholder="Almíscar&#10;Ambroxan" data-field-path="profile.base">${html(baseNotes)}</textarea>
          </div>
        </div>

        <fieldset class="strengths-fieldset" data-field-path="profile.strengths">
          <legend>Intensidade dos acordes (0 a 100)</legend>
          <div class="strengths-grid">
            ${meta.axes.map(([key, label]) => {
              const val = product?.profile?.strengths?.[key];
              const display = Number.isInteger(val) ? String(val) : '0';
              return `<div class="field-group">
                <label for="field-strength-${html(key)}">${html(label)}</label>
                <input id="field-strength-${html(key)}" type="number" inputmode="numeric" min="0" max="100" step="1" class="field" value="${html(display)}" data-strength-key="${html(key)}" data-field-path="profile.strengths.${html(key)}">
              </div>`;
            }).join('')}
          </div>
        </fieldset>

        <div class="form-grid-2">
          <div class="field-group">
            <label for="field-profile-label">Observação das notas (opcional)</label>
            <input id="field-profile-label" name="profileLabel" type="text" class="field" maxlength="160" placeholder="Ex.: Notas selecionadas da ficha da marca." value="${html(product?.profile?.label ?? '')}" data-field-path="profile.label">
          </div>
          <div class="field-group">
            <label for="field-profile-url">URL da fonte das notas (opcional, https)</label>
            <input id="field-profile-url" name="profileUrl" type="url" class="field" placeholder="https://…" value="${html(product?.profile?.url ?? '')}" data-field-path="profile.url">
          </div>
        </div>
      </section>

      <section class="form-section" aria-labelledby="sec-variants" data-field-path="variants">
        <div class="form-section-head">
          <h2 id="sec-variants">Formatos (1 a 8)</h2>
          <button type="button" class="button" data-add-variant>Adicionar formato</button>
        </div>
        <div id="variants-editor" class="variants-editor"></div>
      </section>

      <div class="save-bar">
        <label class="checkbox-label" for="field-published">
          <input id="field-published" name="published" type="checkbox" ${published ? 'checked' : ''} data-field-path="published">
          <span>Publicado na loja</span>
        </label>
        <div class="save-actions">
          <a class="button" href="/admin" data-admin-route>Cancelar</a>
          <button type="submit" class="button gold">Salvar produto</button>
        </div>
      </div>
    </form>
  </div>`;

  updateFamilyUi();
  renderPhotoPreview();
  renderVariantsEditor();
}

async function renderProductPage(mode, id, seq) {
  renderHeader();
  main.innerHTML = `<div class="wrap wrap-narrow loading-state"><p>${mode === 'edit' ? 'Carregando produto…' : 'Preparando formulário…'}</p></div>`;

  try {
    await ensureMeta();
    if (seq !== state.renderSeq) return;

    if (!state.products.length) {
      api('/admin/api/products')
        .then(({ response, data }) => {
          if (!response.ok || !Array.isArray(data)) return;
          state.products = data;
          const datalist = main.querySelector('#product-ids-list');
          if (datalist) {
            datalist.innerHTML = data
              .filter(p => !id || p.id !== id)
              .map(p => `<option value="${html(p.id)}">${html(p.name)} · ${html(p.brand)}</option>`)
              .join('');
          }
        })
        .catch(() => {});
    }

    if (mode === 'new') {
      renderProductFormMarkup(null, 'new');
      return;
    }

    const { response, data } = await api(`/admin/api/products/${encodeURIComponent(id)}`);
    if (seq !== state.renderSeq) return;

    if (response.status === 404) {
      document.title = 'Produto não encontrado · Painel · Best of Perfumary';
      main.innerHTML = `<div class="wrap wrap-narrow">
        <div class="banner banner-error" role="alert">
          <span>Produto não encontrado.</span>
          <a class="button" href="/admin" data-admin-route>Voltar para produtos</a>
        </div>
      </div>`;
      return;
    }

    if (!response.ok || !data) {
      renderFatalError(data?.error ?? 'Não foi possível carregar este produto.');
      return;
    }

    renderProductFormMarkup(data, 'edit');
  } catch (err) {
    if (err instanceof UnauthorizedError) return;
    if (seq !== state.renderSeq) return;
    renderFatalError(err.message || 'Não foi possível abrir o formulário.');
  }
}

async function handlePhotoSelected(fileInput) {
  if (!state.form || state.form.uploading) return;
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;

  const statusEl = main.querySelector('#photo-status');
  const uploadBtn = main.querySelector('[data-upload-photo]');

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    statusEl.textContent = 'Formato inválido. Envie uma imagem WebP, PNG ou JPG.';
    statusEl.dataset.state = 'error';
    return;
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    statusEl.textContent = 'Imagem grande demais. O limite é 5 MB.';
    statusEl.dataset.state = 'error';
    return;
  }

  state.form.uploading = true;
  if (uploadBtn) {
    uploadBtn.disabled = true;
    uploadBtn.textContent = 'Enviando foto…';
  }
  statusEl.textContent = 'Enviando foto…';
  delete statusEl.dataset.state;

  try {
    const { response, data } = await api('/admin/api/uploads', {
      method: 'POST',
      contentType: file.type,
      body: file,
    });

    if (!response.ok || !data?.path) {
      statusEl.textContent = data?.error ?? 'Não foi possível enviar a foto.';
      statusEl.dataset.state = 'error';
      return;
    }

    state.form.image = data.path;
    renderPhotoPreview();
    statusEl.textContent = 'Foto enviada. Salve o produto para confirmar.';
    statusEl.dataset.state = 'saved';
  } catch (err) {
    if (err instanceof UnauthorizedError) return;
    statusEl.textContent = 'Erro de conexão ao enviar a foto. Tente novamente.';
    statusEl.dataset.state = 'error';
  } finally {
    if (state.form) state.form.uploading = false;
    if (uploadBtn) {
      uploadBtn.disabled = false;
      uploadBtn.textContent = 'Enviar foto';
    }
  }
}

async function handleProductSubmit(formEl) {
  if (!state.form || state.form.saving) return;

  for (const invalid of formEl.querySelectorAll('[aria-invalid="true"]')) {
    invalid.removeAttribute('aria-invalid');
  }
  showProductAlert();
  syncVariantsFromDom();

  const variants = [];
  const variantCards = [...formEl.querySelectorAll('[data-variant-card]')];
  for (let i = 0; i < state.form.variants.length; i++) {
    const row = state.form.variants[i];
    const card = variantCards[i];
    let priceCents;
    try {
      priceCents = parsePrice(row.priceText);
    } catch {
      showProductAlert({
        text: `Preço inválido no formato ${i + 1}. Use vírgula para centavos (ex.: 189,90).`,
        type: 'error',
      });
      focusField(`variants.${i}.priceCents`);
      return;
    }

    if (card?.querySelector('[data-v-stock]')?.validity?.badInput) {
      showProductAlert({ text: `Estoque do formato ${i + 1} deve ser um número inteiro.`, type: 'error' });
      focusField(`variants.${i}.stock`);
      return;
    }
    const stockParsed = parseOptionalNonNegInt(row.stockText, 0, 100_000, `Estoque do formato ${i + 1}`);
    if (!stockParsed.ok) {
      showProductAlert({ text: stockParsed.error, type: 'error' });
      focusField(`variants.${i}.stock`);
      return;
    }

    if (card?.querySelector('[data-v-weight]')?.validity?.badInput) {
      showProductAlert({ text: `Peso do formato ${i + 1} deve ser um número inteiro.`, type: 'error' });
      focusField(`variants.${i}.weightG`);
      return;
    }
    const weightParsed = parseOptionalNonNegInt(row.weightText, 1, 30_000, `Peso do formato ${i + 1}`);
    if (!weightParsed.ok) {
      showProductAlert({ text: weightParsed.error, type: 'error' });
      focusField(`variants.${i}.weightG`);
      return;
    }

    variants.push({
      id: row.id.trim(),
      label: row.label.trim(),
      priceCents,
      stock: stockParsed.value,
      active: Boolean(row.active),
      weightG: weightParsed.value,
    });
  }

  const strengths = {};
  for (const [key] of state.meta.axes) {
    const input = formEl.querySelector(`[data-strength-key="${CSS.escape(key)}"]`);
    if (input?.validity?.badInput) {
      showProductAlert({ text: 'A intensidade dos acordes deve ser um número inteiro de 0 a 100.', type: 'error' });
      focusField(`profile.strengths.${key}`);
      return;
    }
    const raw = input?.value?.trim() ?? '';
    strengths[key] = raw === '' ? null : Number(raw);
  }

  const readLines = selector =>
    (formEl.querySelector(selector)?.value ?? '')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);

  const id = state.form.mode === 'edit'
    ? state.form.loaded.id
    : (formEl.querySelector('#field-id')?.value ?? '').trim();
  const category = formEl.querySelector('#field-category')?.value ?? '';
  const name = (formEl.querySelector('#field-name')?.value ?? '').trim();
  const brand = (formEl.querySelector('#field-brand')?.value ?? '').trim();
  const group = formEl.querySelector('#field-group')?.value ?? '';
  const family = formatFamilySelection(state.form.selectedFamily);
  const reference = (formEl.querySelector('#field-reference')?.value ?? '').trim();
  const concentration = (formEl.querySelector('#field-concentration')?.value ?? '').trim();
  const counterpartId = (formEl.querySelector('#field-counterpartId')?.value ?? '').trim();
  const sourceName = (formEl.querySelector('#field-source-name')?.value ?? '').trim();
  const sourceUrl = (formEl.querySelector('#field-source-url')?.value ?? '').trim();
  const profileLabel = (formEl.querySelector('#field-profile-label')?.value ?? '').trim();
  const profileUrl = (formEl.querySelector('#field-profile-url')?.value ?? '').trim();
  const imageContain = Boolean(formEl.querySelector('#field-imageContain')?.checked);
  const published = Boolean(formEl.querySelector('#field-published')?.checked);

  const profile = {
    top: readLines('#field-profile-top'),
    heart: readLines('#field-profile-heart'),
    base: readLines('#field-profile-base'),
    strengths,
    ...(profileLabel ? { label: profileLabel } : {}),
    ...(profileUrl ? { url: profileUrl } : {}),
  };

  const payload = {
    id,
    category,
    name,
    brand,
    group,
    family,
    image: state.form.image,
    imageContain,
    published,
    profile,
    variants,
    ...(reference ? { reference } : {}),
    ...(concentration ? { concentration } : {}),
    ...(counterpartId ? { counterpartId } : {}),
    ...(sourceName || sourceUrl ? { source: { name: sourceName, url: sourceUrl } } : {}),
    ...(state.form.mode === 'edit' ? { updatedAt: state.form.loaded.updatedAt } : {}),
  };

  const submitBtn = formEl.querySelector('button[type="submit"]');
  state.form.saving = true;
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Salvando…';
  }

  try {
    const isEdit = state.form.mode === 'edit';
    const endpoint = isEdit
      ? `/admin/api/products/${encodeURIComponent(state.form.loaded.id)}`
      : '/admin/api/products';

    const { response, data } = await api(endpoint, {
      method: isEdit ? 'PUT' : 'POST',
      json: payload,
    });

    if (response.status === 409) {
      showProductAlert({
        text: data?.error ?? 'Outra pessoa alterou este produto. Recarregue para ver a versão atual.',
        type: 'error',
        conflict: true,
      });
      main.querySelector('[data-reload-product]')?.focus();
      return;
    }

    if (response.status === 400) {
      showProductAlert({
        text: data?.error ?? 'Confira os campos destacados antes de salvar.',
        type: 'error',
      });
      if (data?.field) focusField(data.field);
      return;
    }

    if (!response.ok) {
      showProductAlert({
        text: data?.error ?? 'Não foi possível salvar o produto. Tente novamente.',
        type: 'error',
      });
      return;
    }

    if (!isEdit) {
      const createdId = data?.id ?? id;
      state.pendingBanner = { type: 'ok', text: 'Produto cadastrado.' };
      navigate(`/admin/produtos/${encodeURIComponent(createdId)}`);
      return;
    }

    if (data && typeof data === 'object') {
      state.form.loaded = { ...state.form.loaded, ...data };
      if (Array.isArray(data.variants)) {
        state.form.variants = data.variants.map(v => ({
          id: String(v.id ?? ''),
          label: String(v.label ?? ''),
          priceText: formatPrice(v.priceCents ?? null),
          stockText: v.stock === null || v.stock === undefined ? '' : String(v.stock),
          weightText: v.weightG === null || v.weightG === undefined ? '' : String(v.weightG),
          active: v.active !== false,
        }));
        renderVariantsEditor();
      }
    }
    const subtitle = main.querySelector('#product-subtitle');
    if (subtitle) subtitle.textContent = `${name} · ${brand}`;
    document.title = `${name} · Painel · Best of Perfumary`;
    const storeLink = main.querySelector('#store-product-link');
    if (storeLink) storeLink.hidden = !published;
    showProductAlert({ text: 'Produto salvo.', type: 'ok' });
    flash('Produto salvo.');
  } catch (err) {
    if (err instanceof UnauthorizedError) return;
    showProductAlert({
      text: 'Erro de conexão ao salvar o produto. Tente novamente.',
      type: 'error',
    });
  } finally {
    if (state.form) state.form.saving = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Salvar produto';
    }
  }
}

async function handleLoginSubmit(formEl) {
  const emailInput = formEl.querySelector('#login-email');
  const passwordInput = formEl.querySelector('#login-password');
  const statusEl = formEl.querySelector('#login-status');
  const submitBtn = formEl.querySelector('button[type="submit"]');

  const email = (emailInput?.value ?? '').trim();
  const password = passwordInput?.value ?? '';

  if (!email || !password) {
    statusEl.className = 'form-error';
    statusEl.textContent = 'Informe o e-mail e a senha.';
    statusEl.hidden = false;
    (!email ? emailInput : passwordInput)?.focus();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Entrando…';
  statusEl.hidden = true;

  try {
    const { response, data } = await api('/admin/api/login', {
      method: 'POST',
      json: { email, password },
      allowUnauthorized: true,
    });

    if (response.status === 429) {
      statusEl.className = 'form-error';
      statusEl.textContent = data?.error ?? formatRetryAfter(response.headers.get('Retry-After'));
      statusEl.hidden = false;
      return;
    }

    if (!response.ok) {
      statusEl.className = 'form-error';
      statusEl.textContent = data?.error ?? 'E-mail ou senha incorretos.';
      statusEl.hidden = false;
      passwordInput?.focus();
      return;
    }

    if (data?.email) {
      state.user = data;
    } else {
      const me = await api('/admin/api/me', { allowUnauthorized: true });
      state.user = me.response.ok && me.data ? me.data : { email };
    }

    await renderRoute();
  } catch {
    statusEl.className = 'form-error';
    statusEl.textContent = 'Não foi possível conectar ao servidor. Tente novamente.';
    statusEl.hidden = false;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Entrar';
  }
}

async function handleLogout() {
  try {
    await api('/admin/api/logout', { method: 'POST', json: {}, allowUnauthorized: true });
  } catch {}
  state.user = null;
  state.products = [];
  state.form = null;
  if (location.pathname !== '/admin') {
    history.pushState(null, '', '/admin');
  }
  renderLogin({ message: 'Você saiu do painel.', isError: false });
}

async function renderRoute() {
  const seq = ++state.renderSeq;
  if (!state.user) {
    renderLogin();
    return;
  }

  const route = parseRoute(location.pathname);
  if (route.view === 'list') {
    await renderList(seq);
  } else if (route.view === 'new') {
    await renderProductPage('new', null, seq);
  } else if (route.view === 'edit') {
    await renderProductPage('edit', route.id, seq);
  } else {
    renderHeader();
    document.title = 'Página não encontrada · Painel · Best of Perfumary';
    main.innerHTML = `<div class="wrap wrap-narrow">
      <div class="banner banner-error" role="alert">
        <span>Página não encontrada no painel.</span>
        <a class="button" href="/admin" data-admin-route>Voltar para produtos</a>
      </div>
    </div>`;
  }
}

function navigate(path) {
  if (path !== location.pathname) {
    history.pushState(null, '', path);
  }
  renderRoute();
  main.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// Event listeners
document.addEventListener('click', event => {
  const link = event.target.closest('a[data-admin-route]');
  if (link && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(new URL(link.href).pathname);
    return;
  }

  const button = event.target.closest('button');
  if (!button) return;

  if (button.hasAttribute('data-logout')) {
    handleLogout();
  } else if (button.hasAttribute('data-new-product')) {
    navigate('/admin/produtos/novo');
  } else if (button.hasAttribute('data-retry-view')) {
    renderRoute();
  } else if (button.hasAttribute('data-reload-product')) {
    state.pendingBanner = { type: 'ok', text: 'Produto recarregado com a versão atual.' };
    renderRoute();
  } else if (button.hasAttribute('data-upload-photo')) {
    main.querySelector('#product-photo-file')?.click();
  } else if (button.hasAttribute('data-remove-photo')) {
    if (!state.form) return;
    state.form.image = null;
    renderPhotoPreview();
    const statusEl = main.querySelector('#photo-status');
    if (statusEl) {
      statusEl.textContent = 'Foto removida. Salve o produto para confirmar.';
      delete statusEl.dataset.state;
    }
  } else if (button.hasAttribute('data-add-variant')) {
    if (!state.form) return;
    syncVariantsFromDom();
    if (state.form.variants.length >= MAX_VARIANTS) return;
    state.form.variants.push({
      id: '',
      label: '',
      priceText: '',
      stockText: '',
      weightText: '',
      active: true,
    });
    state.form.variantsTouched = true;
    renderVariantsEditor();
    main.querySelector(`#variant-${state.form.variants.length - 1}-id`)?.focus();
  } else if (button.hasAttribute('data-remove-variant')) {
    if (!state.form) return;
    syncVariantsFromDom();
    const index = Number(button.dataset.removeVariant);
    if (state.form.variants.length <= 1 || !Number.isInteger(index)) return;
    state.form.variants.splice(index, 1);
    state.form.variantsTouched = true;
    renderVariantsEditor();
    main.querySelector('[data-add-variant]')?.focus();
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (target.getAttribute('aria-invalid') === 'true') {
    target.removeAttribute('aria-invalid');
  }

  if (target.id === 'filter-search') {
    state.filters.search = target.value;
    renderListRows();
    return;
  }

  if (state.form && target.closest('[data-variant-card]')) {
    state.form.variantsTouched = true;
  }
});

document.addEventListener('change', event => {
  const target = event.target;

  if (target.id === 'filter-category') {
    state.filters.category = target.value;
    renderListRows();
  } else if (target.id === 'filter-unpriced') {
    state.filters.onlyUnpriced = target.checked;
    renderListRows();
  } else if (target.dataset.patchField === 'active') {
    commitVariantField(target);
  } else if (target.id === 'product-photo-file') {
    handlePhotoSelected(target);
  } else if (target.id === 'field-imageContain' && state.form) {
    state.form.imageContain = target.checked;
    renderPhotoPreview();
  } else if (target.id === 'field-category' && state.form?.mode === 'new' && !state.form.variantsTouched) {
    state.form.variants = defaultVariantsFor(target.value);
    renderVariantsEditor();
  } else if (target.hasAttribute('data-family-term') && state.form) {
    const term = target.value;
    const selected = state.form.selectedFamily;
    if (target.checked) {
      if (!selected.includes(term) && selected.length < 3) selected.push(term);
    } else {
      const idx = selected.indexOf(term);
      if (idx !== -1) selected.splice(idx, 1);
    }
    updateFamilyUi();
  } else if (state.form && target.closest('[data-variant-card]')) {
    state.form.variantsTouched = true;
  }
});

document.addEventListener('focusout', event => {
  const target = event.target;
  const field = target.dataset?.patchField;
  if (field && field !== 'active') {
    commitVariantField(target);
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.dataset?.patchField && event.target.dataset.patchField !== 'active') {
    event.preventDefault();
    event.target.blur();
  }
});

document.addEventListener('submit', event => {
  if (event.target.id === 'login-form') {
    event.preventDefault();
    handleLoginSubmit(event.target);
  } else if (event.target.id === 'product-form') {
    event.preventDefault();
    handleProductSubmit(event.target);
  }
});

window.addEventListener('popstate', () => {
  if (state.user) renderRoute();
});

// Boot
(async function boot() {
  try {
    const { response, data } = await api('/admin/api/me', { allowUnauthorized: true });
    if (response.status === 401) {
      renderLogin();
      return;
    }
    if (!response.ok) {
      renderFatalError(data?.error ?? 'Não foi possível verificar a sessão.');
      return;
    }
    state.user = data ?? {};
    await renderRoute();
  } catch {
    renderFatalError('Não foi possível conectar ao servidor. Tente novamente.');
  }
})();
