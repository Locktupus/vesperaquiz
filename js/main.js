// Arranque, navegação e moldura da aplicação.
import { h, icon, toast, emptyState, subjectTile, button, applyTextSize, applyTheme } from './ui.js';
import { K, input as kinput, TRIGGER_BAR, tooltip } from './kumo.js';
import { applyAccent, paintStyle, BRAND, BRAND_PATTERN } from './color.js';
import { groupSubjects, yearLabel, semesterShort } from './curriculum.js';
import * as store from './store.js';
import { loadCatalog, loadCurriculum } from './data.js';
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
  [/^\/valores\/?$/, () => import('./views/clinical.js'), 'settings'],
  [/^\/partilha\/?$/, () => import('./views/share.js'), 'home'],
];

const NAV = [
  ['#/', 'house', 'Início', 'home'],
  ['#/questoes', 'magnifying-glass', 'Questões', 'browse'],
  ['#/estatisticas', 'chart-bar', 'Estatísticas', 'stats'],
  ['#/definicoes', 'gear-six', 'Definições', 'settings'],
];

const app = document.getElementById('app');
const main = document.getElementById('main');
let keyHandler = null;
let cleanup = [];
let renderToken = 0;

/* ---------- cor da disciplina aberta ---------- */
// Pintar a página toda obriga o browser a recalcular os estilos: só quando a cor muda.
let accentKey = '';
function setAccent(color) {
  const c = color && typeof color === 'object' ? `${color.id}:${color.color}:${(color.gradient || []).join()}` : String(color ?? '');
  const key = `${c}|${document.documentElement.dataset.mode || ''}`;
  if (key === accentKey) return;
  accentKey = key;
  applyAccent(document.documentElement, color);
}

/* ---------- moldura: barra lateral do Kumo, recolhível ---------- */
const SB = K.sidebar;

const collapsed = () => app.dataset.state === 'collapsed';
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ B' : 'Ctrl B';

function menuButton({ href, ic, text, key, color }) {
  const iconEl = icon(ic, SB.buttonIcon);
  if (color) { iconEl.classList.add('subject-icon'); iconEl.style.color = color; }
  const a = tooltip(h('a', {
    href, class: SB.button, dataset: { nav: key || '', sidebar: 'menu-button', kumoComponent: 'Sidebar', kumoPart: 'menu-button' },
  }, h('div', { class: SB.buttonInner }, iconEl, h('span', { class: SB.buttonText }, h('span', { class: SB.buttonTextInner }, text)))),
  // com a barra recolhida só se veem os ícones: o nome aparece ao lado
  () => a.dataset.tip || text, { side: 'right', when: () => collapsed() || !!a.dataset.tip });
  return h('li', { class: SB.menuItem, dataset: { sidebar: 'menu-item' } }, a);
}

function group(label, items, id) {
  return h('div', { class: SB.group, dataset: { sidebar: 'group' } },
    label ? h('div', { class: SB.groupLabel, dataset: { sidebar: 'group-label' } },
      h('div', { class: SB.groupLabelInner }, h('div', { class: SB.groupLabelText, id: id ? `${id}-label` : null }, label))) : null,
    h('ul', { class: SB.menu, dataset: { sidebar: 'menu' }, id: id || null, 'aria-labelledby': id ? `${id}-label` : null }, items));
}

/* Grupos de ano e semestre recolhíveis. O estado escolhido fica em
   settings.sideGroups ({ 'a1s2': true|false }); sem escolha, abre-se o grupo
   que tem questões e fecha-se o que só tem disciplinas em preparação. */
function subjectGroup(label, items, id, key, defaultOpen) {
  const saved = store.settings().sideGroups?.[key];
  const open = saved == null ? defaultOpen : !!saved;
  const list = h('ul', { class: SB.menu, dataset: { sidebar: 'menu' }, id, 'aria-labelledby': `${id}-label` }, items);
  const toggle = h('button', {
    type: 'button', class: 'side-group-toggle', id: `${id}-label`, 'aria-expanded': String(open), 'aria-controls': id,
  }, h('span', null, label), icon('caret-down', 'chev'));
  const g = h('div', { class: `${SB.group} side-group${open ? '' : ' is-closed'}`, dataset: { sidebar: 'group', key } },
    h('div', { class: SB.groupLabel, dataset: { sidebar: 'group-label' } },
      h('div', { class: SB.groupLabelInner }, h('div', { class: SB.groupLabelText }, toggle))),
    h('div', { class: 'side-collapse' }, list));
  toggle.addEventListener('click', () => setGroup(g, g.classList.contains('is-closed'), true));
  return g;
}

function setGroup(g, open, save) {
  g.classList.toggle('is-closed', !open);
  g.querySelector('.side-group-toggle').setAttribute('aria-expanded', String(open));
  if (save) store.setSetting('sideGroups', { ...(store.settings().sideGroups || {}), [g.dataset.key]: open });
}

function sidebarState() { return store.settings().sidebar === 'collapsed' ? 'collapsed' : 'expanded'; }

/* A página muda de largura de uma só vez (um desenho) e depois desliza até
   ao sítio com transform, que não obriga a desenhar de novo. Animar a margem
   refazia a página e os padrões em cada fotograma. Desliza cada bloco da
   página, e não a página inteira: um transform no pai tiraria as barras fixas
   (rodapé do teste, «Começar» do construtor) do fundo do ecrã. */
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function slideMain(change) {
  const page = document.querySelector('.main > .page');
  if (!page || reduceMotion.matches) { change(); return; }
  const before = page.getBoundingClientRect().left;
  app.classList.add('sb-anim');
  change();
  const dx = before - page.getBoundingClientRect().left;
  const opts = { duration: 170, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
  const slide = (el) => el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], opts);
  // Um bloco que tenha lá dentro uma barra fixa não pode levar transform (a barra
  // deixava de estar presa ao fundo do ecrã): desce-se aos filhos dele.
  const FIXED = '.runner-foot, .action-bar, .qrail';
  const blocks = (box) => [...box.children].flatMap((el) => {
    if (el.matches(FIXED)) return el.matches('.qrail') ? [] : [el];
    if (el.querySelector(FIXED)) return blocks(el);
    return getComputedStyle(el).position === 'fixed' ? [] : [el];
  });
  const anims = dx ? blocks(page).map(slide) : [];
  const done = () => app.classList.remove('sb-anim');
  if (anims.length) Promise.all(anims.map((a) => a.finished.catch(() => null))).then(done);
  else setTimeout(done, 200);
}

function setSidebar(state, save = true, animate = save) {
  const aside = document.getElementById('sidebar');
  if (!aside) return;
  const open = state !== 'collapsed';
  if (animate) { slideMain(() => setSidebar(state, save, false)); return; }
  for (const el of [aside, app]) el.dataset.state = open ? 'expanded' : 'collapsed';
  aside.style.width = open ? 'var(--sidebar-width)' : 'var(--sidebar-width-icon)';
  aside.querySelector('[data-sidebar="content-container"]').style.width = aside.style.width;
  const trigger = aside.querySelector('[data-sidebar="trigger"]');
  trigger.setAttribute('aria-expanded', String(open));
  trigger.setAttribute('aria-label', open ? 'Recolher a barra lateral' : 'Expandir a barra lateral');
  trigger.querySelector('path:last-child')?.setAttribute('class', `${TRIGGER_BAR} ${open ? 'translate-x-px' : 'translate-x-[10.5px]'}`);
  if (save) store.setSetting('sidebar', open ? 'expanded' : 'collapsed');
}

function buildShell() {
  const trigger = tooltip(h('button', {
    type: 'button', class: SB.trigger, dataset: { sidebar: 'trigger', kumoComponent: 'Sidebar', kumoPart: 'trigger' },
    'aria-controls': 'sidebar', html: SB.triggerSvg,
    onclick: () => setSidebar(app.dataset.state === 'collapsed' ? 'expanded' : 'collapsed'),
  }), () => (collapsed() ? 'Expandir a barra lateral' : 'Recolher a barra lateral'), { key: MOD, side: 'right' });
  const search = h('form', {
    class: 'side-search', role: 'search',
    onsubmit: (e) => { e.preventDefault(); const v = e.target.q.value.trim(); location.hash = `#/questoes${v ? `?q=${encodeURIComponent(v)}` : ''}`; },
  }, h('label', { class: 'sr-only', for: 'side-q' }, 'Pesquisar questões'),
  icon('magnifying-glass', 'side-search-icon'),
  kinput({ id: 'side-q', name: 'q', type: 'search', placeholder: 'Pesquisar questões', autocomplete: 'off' }));

  const sidebar = h('aside', {
    id: 'sidebar', class: `${SB.aside} app-sidebar`, 'aria-label': 'Navegação principal',
    dataset: { side: 'left', variant: 'sidebar', collapsible: 'icon', sidebar: 'sidebar' },
  }, h('div', { class: SB.container, dataset: { sidebar: 'content-container' } },
    h('div', { class: SB.header, dataset: { sidebar: 'header' } },
      h('a', { class: 'side-brand', href: '#/', 'aria-label': 'Véspera, início' },
        h('span', { class: 'brand-mark gtile sm', style: paintStyle(BRAND, BRAND_PATTERN, false) }, icon('book-open')), h('b', null, 'Véspera')),
      trigger),
    h('div', { class: SB.content, dataset: { sidebar: 'content' } },
      h('div', { class: `${SB.viewport} side-scroll`, dataset: { sidebar: 'viewport' } },
        h('div', { class: SB.viewportInner },
          search,
          group(null, NAV.map(([href, ic, text, key]) => menuButton({ href, ic, text, key }))),
          h('div', { id: 'side-subjects' })))),
    h('div', { class: `${SB.footer} side-foot`, dataset: { sidebar: 'footer' } },
      tooltip(h('a', {
        href: '#/definicoes', class: `${SB.button} bar-row`, dataset: { sidebar: 'menu-button' }, 'aria-label': 'Guardado neste browser: abrir as Definições',
      }, h('div', { class: SB.buttonInner }, icon('hard-drives', SB.buttonIcon),
        h('span', { class: SB.buttonText }, h('span', { class: SB.buttonTextInner }, 'Guardado neste browser')))),
      'O progresso fica neste browser. Em Definições pode guardar uma cópia ou apagá-lo.', { side: 'right' }))));

  const tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Navegação principal' },
    NAV.map(([href, ic, text, key]) => h('a', { href, dataset: { nav: key } }, icon(ic), h('span', null, text))));
  const offline = h('div', { class: 'offline', id: 'offline', hidden: navigator.onLine }, icon('wifi-slash', 'sm'), 'Sem ligação. As disciplinas já abertas continuam disponíveis.');
  app.prepend(offline, sidebar);
  app.append(tabbar);
  setSidebar(sidebarState(), false);
  addEventListener('online', () => { offline.hidden = true; });
  addEventListener('offline', () => { offline.hidden = false; });
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      setSidebar(app.dataset.state === 'collapsed' ? 'expanded' : 'collapsed');
    }
  });
}

async function fillSidebarSubjects(currentId) {
  const box = document.getElementById('side-subjects');
  if (!box) return;
  try {
    const [list, curriculum] = await Promise.all([loadCatalog(), loadCurriculum()]);
    box.replaceChildren(...groupSubjects(curriculum, list).map((g, i) => subjectGroup(
      g.year ? `${yearLabel(g.year)} · ${semesterShort(g.semester)}` : g.label,
      g.subjects.map((s) => {
        const li = menuButton({ href: `#/d/${s.id}`, ic: s.icon, text: s.name, key: `subject:${s.id}`, color: s.color });
        if (s.count === 0 && !s.local) { li.classList.add('is-draft'); li.firstChild.dataset.tip = `${s.name}: em preparação, ainda sem questões`; }
        return li;
      }),
      `side-g${i}`,
      g.year ? `a${g.year}s${g.semester ?? 0}` : `x-${i}`,
      g.subjects.some((s) => s.count > 0 || s.local))));
    markNav(currentNav, currentId);
  } catch { box.replaceChildren(); }
}

let currentNav = null;
function markNav(key, subjectId) {
  currentNav = key;
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === key || (subjectId && a.dataset.nav === `subject:${subjectId}`);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    if (a.dataset.sidebar === 'menu-button') {
      a.className = on ? SB.buttonActive : SB.button;
      if (on) a.dataset.active = ''; else delete a.dataset.active;
      // a disciplina aberta nunca fica escondida num grupo fechado
      const g = on && a.closest('.side-group.is-closed');
      if (g) setGroup(g, true, false);
    }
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

/* Posição da página por entrada do histórico: «Voltar» devolve-a, uma página nova
   abre no topo. Cada entrada recebe uma chave (vk) no seu history.state. */
const scrollMemory = new Map();
let currentKey = null;
function entryKey() {
  const st = history.state || {};
  if (st.vk) return { key: st.vk, fresh: false };
  const key = Math.random().toString(36).slice(2, 10);
  history.replaceState({ ...st, vk: key }, '', location.href);
  return { key, fresh: true };
}

async function render() {
  const token = ++renderToken;
  if (currentKey) scrollMemory.set(currentKey, window.scrollY);
  const entry = entryKey();
  currentKey = entry.key;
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
  const subjectId = route && route[2] === 'subject' ? ctx.params[0] : null;
  markNav(route ? route[2] : null, subjectId);
  fillSidebarSubjects(subjectId);

  const page = h('div', { class: 'page' });
  if (!route) {
    ctx.setTitle('Página não encontrada');
    page.append(emptyState({ heading: 'h1', iconName: 'question', title: 'Esta página não existe', text: 'O endereço pode estar incompleto ou ser de uma versão antiga do site.', action: button({ variant: 'primary', href: '#/', icon: 'house' }, 'Ir para o início') }));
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
    const home = button({ variant: err?.notFound ? 'primary' : 'ghost', href: '#/', icon: 'house' }, 'Ir para o início');
    if (err?.notFound) {
      // Endereço antigo ou teste apagado: não é uma falha, por isso não vai para a consola.
      ctx.setTitle('Não encontrado');
      page.append(emptyState({ heading: 'h1', iconName: 'question', title: 'Não encontrámos esta página', text: err.message, action: home }));
    } else {
      console.error(err);
      ctx.setTitle('Erro');
      const offline = !navigator.onLine;
      page.append(emptyState({
        heading: 'h1', iconName: offline ? 'wifi-slash' : 'warning',
        title: offline ? 'Sem ligação à internet' : 'Não foi possível abrir esta página',
        text: offline ? 'Ligue-se à internet para carregar as questões. O progresso guardado não se perde.' : `Pode ser uma falha momentânea da ligação. (${err?.message || err})`,
        action: h('div', { class: 'card-actions center' },
          button({ variant: 'primary', icon: 'arrows-clockwise', onclick: render }, 'Tentar de novo'), home),
      }));
    }
    main.replaceChildren(page);
  }
  const saved = entry.fresh ? null : scrollMemory.get(entry.key);
  if (saved != null) window.scrollTo(0, saved);
  else if (!history.state?.keepScroll) window.scrollTo(0, 0);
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

/* Sem ligação: o service worker (sw.js) guarda uma cópia do que o site pede.
   Quando o browser está livre, pede também os outros ecrãs, para abrirem sem
   rede mesmo que ainda não tenham sido visitados. */
function offlineReady() {
  if (!('serviceWorker' in navigator) || !/^https:|^http:\/\/localhost|^http:\/\/127\./.test(location.href)) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.connection?.saveData) return;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 2500));
  idle(() => ROUTES.forEach(([, load]) => load().catch(() => {})), { timeout: 8000 });
}

async function boot() {
  loadCatalog().catch(() => {}); // o catálogo chega enquanto os ícones carregam
  await injectIcons();
  applyTextSize(store.settings().textSize);
  applyTheme(store.settings().theme);
  buildShell();
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('hashchange', render);
  addEventListener('keydown', (e) => {
    if (!keyHandler || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (document.querySelector('dialog[open]')) return;
    keyHandler(e);
  });
  await render();
  offlineReady();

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
