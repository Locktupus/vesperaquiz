// Blocos de página partilhados, montados com componentes do Kumo.
import { h, icon } from '../ui.js';
import { K, layerCard } from '../kumo.js';
import { accentStyle } from '../color.js';

/** Cabeçalho de página: linha pequena, título, descrição e ações à direita. */
export function pageHeader({ kicker, title, sub, actions, tile, id }) {
  return h('header', { class: 'page-head' },
    tile || null,
    h('div', { class: 'page-head-text' },
      kicker ? h('p', { class: `${K.text.secondary} page-kicker` }, kicker) : null,
      h('h1', { class: `${K.text.heading1} page-title`, id: id || null }, title),
      sub ? h('p', { class: `${K.text.secondary} page-sub` }, sub) : null),
    actions ? h('div', { class: 'page-actions' }, actions) : null);
}

/** Cabeçalho de secção. */
export function sectionHead({ title, sub, id, actions, level = 'h2' }) {
  return h('div', { class: 'section-head' },
    h('div', null,
      h(level, { class: `${K.text.heading3} section-title`, id: id || null }, title),
      sub ? h('p', { class: `${K.text.secondary} section-sub` }, sub) : null),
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

/** Azulejo pequeno com gradiente para um ícone genérico na cor da marca ou de uma disciplina. */
export function iconTile(name, color, size = '') {
  return h('span', { class: `gtile ${size}`.trim(), style: color ? accentStyle(color) : null }, icon(name));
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
