// Painel de filtros partilhado pelo construtor de testes e pelo explorador.
import { h, icon, button } from '../ui.js';
import { K, layerCard, badge } from '../kumo.js';
import { FORMATS, formatOf } from '../data.js';
import { matches, EMPTY_FILTERS } from '../engine.js';

/**
 * @param o.subject  disciplina carregada (ou null no explorador com várias disciplinas)
 * @param o.questions conjunto de questões a filtrar
 * @param o.filters  estado atual (mutado)
 * @param o.onChange chamado depois de cada alteração
 * @param o.showStatus mostrar o filtro de estado (novas, erradas, marcadas)
 */
export function filterPanel(o) {
  const root = h('div', { class: 'filters' });
  const expanded = new Set();
  const f = o.filters;

  /* Quantas questões ficam se a faceta mudar para o valor dado. As outras
     facetas filtram uma vez por desenho (pools), e cada valor só testa a sua
     faceta: com 800 questões e 100 tópicos, era a parte lenta do painel. */
  let pools = new Map();
  const without = (key) => {
    if (!pools.has(key)) pools.set(key, o.questions.filter((q) => matches(q, { ...f, [key]: EMPTY_FILTERS[key] })));
    return pools.get(key);
  };
  const countWith = (patch) => {
    const [key] = Object.keys(patch);
    const only = { ...EMPTY_FILTERS, [key]: patch[key] };
    let n = 0;
    for (const q of without(key)) if (matches(q, only)) n++;
    return n;
  };

  const draw = () => {
    pools = new Map();
    const scroller = root.closest('aside, .kdialog-body');
    const top = scroller?.scrollTop;
    root.replaceChildren();
    const facets = o.subject?.taxonomy?.facets || [];

    /* tópicos em árvore */
    const topic = facets.find((x) => x.id === 'topic');
    if (topic) root.append(group('Tópicos', topicTree(topic)));

    /* área e origem */
    for (const facet of facets.filter((x) => x.id !== 'topic')) {
      const vals = facet.values.map((v) => ({ v, n: countWith({ [facet.id]: [v.id] }) })).filter((x) => x.n > 0 || f[facet.id]?.includes(x.v.id));
      if (vals.length < 2 && !f[facet.id]?.length) continue;
      if (facet.id === 'area') {
        root.append(group(facet.label, h('div', { class: 'chips' }, vals.map(({ v, n }) => chip(v.label, n, f.area.includes(v.id), () => toggle('area', v.id))))));
      } else {
        root.append(group(facet.label, vals.map(({ v, n }) => h('div', { class: 'row-wrap' }, checkRow(v.label, n, f[facet.id].includes(v.id) ? 'true' : 'false', () => toggle(facet.id, v.id))))));
      }
    }

    /* questões que voltaram a sair noutros exames (uma por grupo) */
    const most = o.questions.reduce((m, q) => Math.max(m, q._rep?.n || 0), 0);
    if (most >= 2) {
      const levels = [];
      for (let k = 2; k <= most; k++) levels.push(k);
      root.append(group('Saiu em vários exames', h('div', { class: 'chips' },
        levels.map((k) => chip(`${k} ou mais exames`, countWith({ repeat: k }), f.repeat === k, () => { f.repeat = f.repeat === k ? 0 : k; changed(); })))));
    }

    /* formato */
    const present = new Set(o.questions.map(formatOf));
    if (o.questions.some((q) => q.case)) present.add('case');
    const formats = Object.entries(FORMATS).filter(([k]) => present.has(k));
    if (formats.length > 1) {
      root.append(group('Formato', h('div', { class: 'chips' },
        formats.map(([k, text]) => ({ k, text, n: countWith({ format: [k] }) })).filter((x) => x.n > 0 || f.format.includes(x.k))
          .map(({ k, text, n }) => chip(text, n, f.format.includes(k), () => toggle('format', k))))));
    }

    /* estado: um de cada vez; nenhum escolhido é «todas» */
    if (o.showStatus !== false) {
      const states = [['new', 'Novas'], ['due', 'Rever hoje'], ['wrong', 'Erradas'], ['starred', 'Marcadas']]
        .map(([v, text]) => ({ v, text, n: countWith({ status: v }) })).filter((x) => x.n > 0 || f.status === x.v);
      if (states.length) {
        root.append(group('Estado', h('div', { class: 'chips' },
          states.map(({ v, text, n }) => chip(text, n, f.status === v, () => { f.status = f.status === v ? 'all' : v; changed(); })))));
      }
    }

    const any = ['topic', 'area', 'source', 'format'].some((k) => f[k]?.length) || (f.status && f.status !== 'all') || f.repeat >= 2;
    if (any) root.append(button({ variant: 'ghost', icon: 'x', class: 'clear-filters', onclick: () => { Object.assign(f, structuredClone({ ...EMPTY_FILTERS, q: f.q })); changed(); } }, 'Limpar filtros'));
    if (scroller && top != null) scroller.scrollTop = top;
  };

  const changed = () => { o.onChange(); draw(); };
  const toggle = (key, v) => {
    const arr = f[key];
    const i = arr.indexOf(v);
    i >= 0 ? arr.splice(i, 1) : arr.push(v);
    changed();
  };

  function topicTree(facet) {
    const sel = new Set(f.topic);
    const rows = [];
    for (const node of facet.values) {
      const kids = (node.children || []).slice();
      const exactKey = `${node.id}=`;
      const nOwn = countWith({ topic: [exactKey] });
      if (kids.length && nOwn) kids.push({ id: exactKey, label: `Outras de ${node.label.toLowerCase()}` });
      const n = countWith({ topic: [node.id] });
      if (!n && !sel.has(node.id) && !kids.some((k) => sel.has(k.id))) continue;
      const state = sel.has(node.id) ? 'true' : kids.some((k) => sel.has(k.id)) ? 'mixed' : 'false';
      const isOpen = expanded.has(node.id) ? true : expanded.has(`closed:${node.id}`) ? false : state === 'mixed';
      const parentRow = checkRow(node.label, n, state, () => {
        if (state === 'false') { kids.forEach((k) => sel.delete(k.id)); sel.add(node.id); }
        else { sel.delete(node.id); kids.forEach((k) => sel.delete(k.id)); }
        f.topic = [...sel]; changed();
      }, node.description);
      if (!kids.length) { rows.push(h('div', { class: 'row-wrap' }, parentRow)); continue; }
      const kidsId = `kids-${node.id}`;
      const exp = button({
        variant: 'ghost', square: true, size: 'sm', class: 'expander', icon: 'caret-down', 'aria-expanded': String(isOpen), 'aria-controls': kidsId,
        'aria-label': `${isOpen ? 'Esconder' : 'Mostrar'} subtópicos de ${node.label}`,
        onclick: () => {
          if (isOpen) { expanded.delete(node.id); expanded.add(`closed:${node.id}`); }
          else { expanded.add(node.id); expanded.delete(`closed:${node.id}`); }
          draw();
        },
      });
      rows.push(h('div', { class: 'row-wrap tree-row' }, parentRow, exp));
      if (isOpen) {
        rows.push(h('div', { class: 'tree-kids', id: kidsId }, kids.map((k) => {
          const kn = countWith({ topic: [k.id] });
          const kState = sel.has(node.id) || sel.has(k.id) ? 'true' : 'false';
          return h('div', { class: 'row-wrap' }, checkRow(k.label, kn, kState, () => {
            if (sel.has(node.id)) { sel.delete(node.id); kids.forEach((x) => { if (x.id !== k.id) sel.add(x.id); }); }
            else if (sel.has(k.id)) sel.delete(k.id);
            else {
              sel.add(k.id);
              if (kids.every((x) => sel.has(x.id))) { kids.forEach((x) => sel.delete(x.id)); sel.add(node.id); }
            }
            f.topic = [...sel]; changed();
          }, k.description));
        })));
      }
    }
    return rows;
  }

  draw();
  return root;
}

function group(title, content) {
  const id = `g-${Math.random().toString(36).slice(2, 7)}`;
  return layerCard({ tag: 'div', class: 'filter-card', bodyClass: 'flush', title: h('span', { id }, title), role: 'group', 'aria-labelledby': id }, content);
}

/** Aspeto da caixa de verificação do Kumo; o papel de checkbox fica na linha inteira. */
function checkVisual(state) {
  const on = state === 'true', mixed = state === 'mixed';
  const box = h('span', { class: K.checkbox.box, 'aria-hidden': 'true', 'data-kumo-component': 'Checkbox' },
    h('span', { class: K.checkbox.indicator, dataset: on || mixed ? { checked: '' } : { unchecked: '' } }, icon(mixed ? 'minus' : 'check')));
  if (on) box.dataset.checked = ''; else if (mixed) box.dataset.indeterminate = ''; else box.dataset.unchecked = '';
  return box;
}

function checkRow(text, n, state, onclick, title = null) {
  // title: a descrição do tópico na taxonomia, se houver (aparece ao passar o rato)
  return h('button', { type: 'button', class: 'klist-row check-row', role: 'checkbox', 'aria-checked': state, onclick, title },
    checkVisual(state),
    h('span', { class: 'grow' }, text),
    h('span', { class: 'count' }, n));
}

function chip(text, n, on, onclick) {
  return button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(on), onclick },
    text, h('span', { class: 'count' }, n));
}
