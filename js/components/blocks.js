// Blocos de página partilhados, montados com componentes do Kumo.
import { h, icon } from '../ui.js';
import { K, layerCard } from '../kumo.js';
import { accentStyle, paintStyle } from '../color.js';

/**
 * Cabeçalho de página: linha pequena, título, descrição e ações à direita.
 * Com cover: { color, pattern }, leva por cima uma capa com o gradiente e o
 * padrão dessa cor, e o azulejo assenta na borda de baixo da capa.
 */
export function pageHeader({ kicker, title, sub, actions, tile, id, cover, coverExtra }) {
  const head = h('header', { class: `page-head${cover ? ' has-cover' : ''}` },
    tile || null,
    h('div', { class: 'page-head-text' },
      kicker ? h('p', { class: `${K.text.secondary} page-kicker` }, kicker) : null,
      h('h1', { class: `${K.text.heading1} page-title`, id: id || null }, title),
      sub ? h('p', { class: `${K.text.secondary} page-sub` }, sub) : null),
    actions ? h('div', { class: 'page-actions' }, actions) : null);
  if (!cover) return head;
  return h('div', { class: 'page-top' },
    h('div', { class: 'page-cover', style: paintStyle(cover.color, cover.pattern, true), 'aria-hidden': 'true' }, coverExtra || null),
    head);
}

/** Cabeçalho de secção. */
/**
 * Cabeçalho de secção: azulejo com o gradiente do sítio (marca ou disciplina),
 * título forte e descrição. As secções separam-se por uma linha no CSS.
 */
export function sectionHead({ title, sub, id, actions, level = 'h2', icon: ic }) {
  return h('div', { class: 'section-head' },
    h('div', { class: 'section-head-main' },
      ic ? h('span', { class: 'gtile xs', 'aria-hidden': 'true' }, icon(ic)) : null,
      h('div', null,
        h(level, { class: `${K.text.heading3} section-title`, id: id || null }, title),
        sub ? h('p', { class: `${K.text.secondary} section-sub` }, sub) : null)),
    actions ? h('div', { class: 'section-actions' }, actions) : null);
}

/** Número em destaque num cartão em camadas: rótulo em cima, valor por baixo. */
export function statCard({ label, value, sub, icon: ic, onclick, href }) {
  const body = [
    h('b', { class: 'stat-value' }, value),
    sub ? h('span', { class: 'stat-sub' }, sub) : null,
  ];
  const card = layerCard({ title: h('span', { class: 'stat-label' }, ic ? icon(ic) : null, label), class: 'stat-card', tag: 'div' }, ...body);
  if (href || onclick) {
    const link = h(href ? 'a' : 'button', { class: 'stat-link', href: href || null, type: href ? null : 'button', onclick: onclick || null, 'aria-label': `${label}: ${value}${sub ? `, ${sub}` : ''}` });
    card.append(link);
    card.classList.add('is-link');
  }
  return card;
}

/** Azulejo com gradiente e padrão para um ícone genérico, na cor da marca ou de uma disciplina. */
export function iconTile(name, color, pattern, size = '') {
  return h('span', { class: `gtile ${size}`.trim(), style: paintStyle(color, pattern, false) }, icon(name));
}

/** Lista simples dentro de um cartão (linhas com separador do Kumo). */
export function list(items, cls = '') {
  return h('div', { class: `klist ${cls}`.trim() }, items);
}

export function listRow({ href, onclick, lead, title, sub, trail, chevron = !!(href || onclick), cls = '' }) {
  const tag = href ? 'a' : onclick ? 'button' : 'div';
  return h(tag, { class: `klist-row ${cls}`.trim(), href: href || null, type: tag === 'button' ? 'button' : null, onclick: onclick || null },
    lead || null,
    h('span', { class: 'grow' }, h('span', { class: 'row-title' }, title), sub ? h('span', { class: 'row-sub' }, sub) : null),
    trail ?? null,
    chevron ? icon('caret-right', 'chev') : null);
}

/* Cartão de progresso: um anel com a parte do banco já respondida e até três
   números que dizem alguma coisa. À direita na horizontal, no topo na vertical. */
/**
 * Cartão de progresso. Com `headline` ({ icon, value, label }) mostra um número
 * em destaque num azulejo (o início: quantas questões o site tem); sem ele, o
 * anel com a parte respondida (a disciplina).
 */
export function progressPanel({ seen, total, headline, cells = [], empty, link, title = 'O seu progresso' }) {
  const cell = ([ic, value, label, tone]) => h('div', { class: `prog-cell${tone ? ` ${tone}` : ''}` }, icon(ic), h('b', null, value), h('span', null, label));
  let top;
  if (headline) {
    top = h('div', { class: 'prog-top' }, iconTile(headline.icon, null, null),
      h('div', { class: 'prog-main' }, h('b', null, headline.value), h('span', null, headline.label)));
  } else {
    const share = total ? seen / total : 0;
    const pctTxt = `${Math.round(share * 100)}%`;
    const ring = h('div', { class: 'prog-ring', style: { '--p': Math.round(share * 100) }, role: 'img', 'aria-label': `${pctTxt} respondidas` },
      h('b', null, pctTxt));
    top = h('div', { class: 'prog-top' }, ring,
      h('div', { class: 'prog-main' },
        h('b', null, `${seen.toLocaleString('pt-PT')} de ${total.toLocaleString('pt-PT')}`),
        h('span', null, 'questões já respondidas')));
  }
  return layerCard({ title: h('span', { class: 'kcard-title' }, icon('chart-bar'), title), class: 'prog-card', tag: 'section', 'aria-label': title },
    top,
    cells.length ? h('div', { class: 'prog-cells' }, cells.map(cell)) : (empty ? h('p', { class: 'prog-empty' }, empty) : null),
    link || null);
}
