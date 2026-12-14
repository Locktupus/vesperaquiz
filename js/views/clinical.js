// Índice de valores clínicos: o que o cartão do caso clínico reconhece no texto.
import { h, icon, button } from '../ui.js';
import { K, layerCard, badge } from '../kumo.js';
import { BRAND, BRAND_PATTERN } from '../color.js';
import { pageHeader, sectionHead, iconTile } from '../components/blocks.js';
import { METRICS, GROUPS, SOURCES, readExample } from '../components/clinical.js';
import { valuesTable } from '../components/case.js';

export default async function clinicalIndex(ctx) {
  ctx.setTitle('Valores clínicos');
  const root = h('div');
  root.append(button({ variant: 'ghost', size: 'sm', icon: 'caret-left', href: '#/definicoes', class: 'backlink' }, 'Definições'));
  root.append(pageHeader({
    tile: iconTile('stethoscope', BRAND, BRAND_PATTERN, 'lg'),
    kicker: 'Para quem escreve questões',
    title: 'Valores clínicos',
    sub: 'Os valores que o caso clínico reconhece no texto, as formas de os escrever e como aparecem na tabela de valores, junto com as análises. Nas questões, a coluna de referência aparece com «Mostrar referências».',
  }));

  for (const g of GROUPS) {
    const items = METRICS.filter((m) => m.group === g.id);
    root.append(h('section', { class: 'section', 'aria-labelledby': `h-${g.id}` },
      sectionHead({ title: g.label, id: `h-${g.id}`, icon: 'list-checks', actions: badge('secondary', `${items.length} parâmetros`) }),
      h('div', { class: 'metric-index' }, items.map((m) => {
        const ex = readExample(m, m.writes[0]) || { value: '–', unit: m.unit };
        return layerCard({ tag: 'article', class: 'metric-card', title: h('span', { class: 'kcard-title' }, icon(m.ic), m.label) },
          valuesTable([{ group: m.group, ic: m.ic, key: m.key, label: m.label, value: ex.value, unit: ex.unit, note: ex.note, ref: m.ref?.short || null, src: m.ref ? SOURCES[m.ref.src].short : null }], { toggle: false, title: null, compact: true }),
          h('div', { class: 'metric-writes' },
            h('p', { class: 'metric-sub' }, 'Pode estar escrito assim'),
            h('ul', null, m.writes.map((w) => h('li', null, h('code', null, w))))),
          m.ref ? h('p', { class: 'metric-ref' }, icon('info'), h('span', null, m.ref.text, ' ',
            h('a', { href: SOURCES[m.ref.src].url, target: '_blank', rel: 'noopener', title: SOURCES[m.ref.src].title }, `(${SOURCES[m.ref.src].short})`))) : null);
      }))));
  }

  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-src' },
    sectionHead({ title: 'Fontes', id: 'h-src', icon: 'book-open', sub: 'As referências servem só para este índice. Nas análises, os intervalos dependem do laboratório: ponha-os no campo labs da questão.' }),
    layerCard({ tag: 'div' }, h('ul', { class: 'source-list' }, Object.values(SOURCES).map((s) =>
      h('li', null, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title), icon('arrow-square-out', 'sm')))))));
  return root;
}
