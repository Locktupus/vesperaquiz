// Arranque, navegação e moldura da aplicação.
import { h, icon, toast, emptyState, subjectTile } from './ui.js';
import * as store from './store.js';
import { loadCatalog } from './data.js';
import { migrateOldProgress } from './legacy.js';

const ROUTES = [
  [/^\/?$/, () => import('./views/home.js'), 'home'],
  [/^\/d\/([\w-]+)\/?$/, () => import('./views/subject.js'), 'subject'],
  [/^\/d\/([\w-]+)\/novo\/?$/, () => import('./views/builder.js'), 'subject'],
  [/^\/questoes\/?$/, () => import('./views/browse.js'), 'browse'],
  [/^\/teste\/([\w-]+)\/?$/, () => import('./views/quiz.js'), 'quiz'],
  [/^\/resultado\/([\w-]+)\/?$/, () => import('./views/results.js'), 'results'],
  [/^\/estatisticas\/?$/, () => import('./views/stats.js'), 'stats'],
  [/^\/definicoes\/?$/, () => import('./views/settings.js'), 'settings'],
];

const NAV = [
  ['#/', 'house', 'Início', 'home'],
  ['#/questoes', 'search', 'Questões', 'browse'],
  ['#/estatisticas', 'chart-column', 'Estatísticas', 'stats'],
  ['#/definicoes', 'settings', 'Definições', 'settings'],
];

const app = document.getElementById('app');
const main = document.getElementById('main');
let keyHandler = null;
let cleanup = [];
let renderToken = 0;

/* ---------- cor da disciplina aberta ---------- */
function setAccent(color) {
  const root = document.documentElement.style;
  if (color) root.setProperty('--accent', color); else root.removeProperty('--accent');
}

/* ---------- moldura ---------- */
function buildShell() {
  const sidebar = h('nav', { class: 'sidebar', 'aria-label': 'Navegação principal' },
    h('a', { class: 'brand', href: '#/', 'aria-label': 'Véspera, início' },
      h('span', { class: 'brand-mark' }, icon('book-open')),
      h('span', { class: 'brand-text' }, h('b', null, 'Véspera'), h('span', null, 'Banco de questões'))),
    h('form', {
      class: 'side-search', role: 'search',
      onsubmit: (e) => { e.preventDefault(); const v = e.target.q.value.trim(); location.hash = `#/questoes${v ? `?q=${encodeURIComponent(v)}` : ''}`; },
    }, h('label', { class: 'search' }, icon('search', 'sm'), h('span', { class: 'sr-only' }, 'Pesquisar questões'),
      h('input', { name: 'q', type: 'search', placeholder: 'Pesquisar questões', autocomplete: 'off' }))),
    h('div', { class: 'side-nav' }, NAV.map(([href, ic, text, key]) => h('a', { href, dataset: { nav: key } }, icon(ic), text))),
    h('div', { class: 'side-label', id: 'side-subjects-label' }, 'Disciplinas'),
    h('div', { class: 'side-nav', id: 'side-subjects', 'aria-labelledby': 'side-subjects-label' }),
    h('p', { class: 'side-foot' }, 'O progresso fica guardado neste browser.'));
  const tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Navegação principal' },
    NAV.map(([href, ic, text, key]) => h('a', { href, dataset: { nav: key } }, icon(ic), text)));
  const offline = h('div', { class: 'offline', id: 'offline', hidden: navigator.onLine }, icon('wifi-off', 'sm'), 'Sem ligação. As disciplinas já abertas continuam disponíveis.');
  app.prepend(offline, sidebar);
  app.append(tabbar);
  addEventListener('online', () => { offline.hidden = true; });
  addEventListener('offline', () => { offline.hidden = false; });
}

async function fillSidebarSubjects(currentId) {
  const box = document.getElementById('side-subjects');
  if (!box) return;
  try {
    const list = await loadCatalog();
    box.replaceChildren(...list.map((s) => h('a', { class: 'subject-link', href: `#/d/${s.id}`, 'aria-current': s.id === currentId ? 'page' : null },
      h('span', { class: 'dot', style: { background: s.color } }, icon(s.icon)), s.name)));
  } catch { box.replaceChildren(); }
}

function markNav(key) {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

/* ---------- router ---------- */
function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path, query: new URLSearchParams(qs) };
}

export function navigate(hash, { replace = false } = {}) {
  if (replace) { history.replaceState(null, '', hash); render(); }
  else location.hash = hash;
}

async function render() {
  const token = ++renderToken;
  const { path, query } = parseHash();
  cleanup.forEach((fn) => { try { fn(); } catch { /* ignorar */ } });
  cleanup = []; keyHandler = null;
  document.body.classList.remove('focus-mode', 'has-action-bar');
  setAccent(null);

  const route = ROUTES.find(([re]) => re.test(path));
  const ctx = {
    params: route ? path.match(route[0]).slice(1) : [], query, path,
    navigate,
    setTitle: (t) => { document.title = t ? `${t} | Véspera` : 'Véspera'; },
    setKeys: (fn) => { keyHandler = fn; },
    onLeave: (fn) => cleanup.push(fn),
    focusMode: (on) => document.body.classList.toggle('focus-mode', on),
    actionBar: (on) => document.body.classList.toggle('has-action-bar', on),
    setAccent,
    isCurrent: () => token === renderToken,
  };
  markNav(route ? route[2] : null);
  fillSidebarSubjects(route && route[2] === 'subject' ? ctx.params[0] : null);

  const page = h('div', { class: 'page' });
  if (!route) {
    ctx.setTitle('Página não encontrada');
    page.append(emptyState({ heading: 'h1', iconName: 'circle-help', title: 'Esta página não existe', text: 'O endereço pode estar incompleto.', action: h('a', { class: 'btn btn-tinted', href: '#/' }, 'Ir para o início') }));
    main.replaceChildren(page);
    return;
  }

  const slow = setTimeout(() => { if (token === renderToken) main.replaceChildren(h('div', { class: 'page' }, h('div', { class: 'skeleton', 'aria-label': 'A carregar' }), h('div', { class: 'skeleton', style: { marginTop: '12px', minHeight: '160px' } }))); }, 180);
  try {
    const mod = await route[1]();
    const node = await mod.default(ctx);
    if (token !== renderToken) return;
    clearTimeout(slow);
    page.append(node);
    main.replaceChildren(page);
  } catch (err) {
    clearTimeout(slow);
    if (token !== renderToken) return;
    console.error(err);
    ctx.setTitle('Erro');
    const offline = !navigator.onLine;
    page.append(emptyState({
      heading: 'h1', iconName: offline ? 'wifi-off' : 'triangle-alert',
      title: offline ? 'Sem ligação à internet' : 'Não foi possível abrir esta página',
      text: offline ? 'Ligue-se à internet para carregar as questões.' : String(err.message || err),
      action: h('button', { class: 'btn btn-tinted', onclick: render }, icon('refresh-cw', 'sm'), 'Tentar de novo'),
    }));
    main.replaceChildren(page);
  }
  if (!history.state?.keepScroll) window.scrollTo(0, 0);
  const heading = main.querySelector('h1');
  if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }
}

/* ---------- arranque ---------- */
async function injectIcons() {
  try {
    const res = await fetch('assets/icons.svg');
    const text = await res.text();
    const holder = document.createElement('div');
    holder.innerHTML = text;
    holder.firstElementChild?.setAttribute('aria-hidden', 'true');
    document.body.prepend(holder.firstElementChild);
  } catch { /* sem ícones, o texto continua legível */ }
}

async function boot() {
  await injectIcons();
  buildShell();
  addEventListener('hashchange', render);
  addEventListener('keydown', (e) => {
    if (!keyHandler || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (document.querySelector('dialog[open]')) return;
    keyHandler(e);
  });
  await render();

  if (!store.storageWorks()) toast('Este browser não deixa guardar dados. O progresso perde-se ao fechar a página.');
  const result = await migrateOldProgress();
  if (result && (result.answers || result.importedName)) {
    const parts = [];
    if (result.answers) parts.push(`${result.answers} respostas da versão anterior foram recuperadas`);
    if (result.importedName) parts.push(`o banco «${result.importedName}» foi mantido`);
    toast(`${parts.join(' e ')}.`.replace(/^./, (c) => c.toUpperCase()));
    if (parseHash().path === '/' || parseHash().path === '') render();
  }
}

boot();
export { subjectTile };
