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
        root.append(group(facet.label, h('div', { class: 'chips' }, vals.map(({ v, n }) => chip(v.label, n, f.area.includes(v.id), (e) => toggle('area', v.id, e, vals.map((x) => x.v.id)))))));
      } else {
        root.append(group(facet.label, vals.map(({ v, n }) => h('div', { class: 'row-wrap' }, checkRow(v.label, n, f[facet.id].includes(v.id) ? 'true' : 'false', (e) => toggle(facet.id, v.id, e, vals.map((x) => x.v.id)))))));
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
          .map(({ k, text, n }, _, all) => chip(text, n, f.format.includes(k), (e) => toggle('format', k, e, all.map((x) => x.k)))))));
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
  /* Shift+clique, como num explorador de ficheiros: marca (ou desmarca, se a
     clicada estava marcada) tudo entre a última clicada sem Shift e esta, na
     ordem em que aparecem. `anchors` guarda a última de cada lista. */
  const anchors = {};
  const range = (key, ids, id, e) => {
    const a = anchors[key];
    if (!e?.shiftKey || a == null || a === id || !ids.includes(a) || !ids.includes(id)) { anchors[key] = id; return null; }
    getSelection()?.removeAllRanges(); // o Shift+clique não seleciona texto
    const [i, j] = [ids.indexOf(a), ids.indexOf(id)].sort((x, y) => x - y);
    return ids.slice(i, j + 1);
  };
  const toggle = (key, v, e, ids = [v]) => {
    const sel = new Set(f[key]);
    const span = range(key, ids, v, e);
    const on = !sel.has(v);
    for (const x of span || [v]) on ? sel.add(x) : sel.delete(x);
    f[key] = [...sel];
    changed();
  };

  function topicTree(facet) {
    const sel = new Set(f.topic);
    const rows = [];
    const parentIds = [], kidsOf = new Map(); // ordem à vista, para o Shift+clique
    for (const node of facet.values) {
      const kids = (node.children || []).slice();
      const exactKey = `${node.id}=`;
      const nOwn = countWith({ topic: [exactKey] });
      if (kids.length && nOwn) kids.push({ id: exactKey, label: `Outras de ${node.label.toLowerCase()}` });
      const n = countWith({ topic: [node.id] });
      if (!n && !sel.has(node.id) && !kids.some((k) => sel.has(k.id))) continue;
      const state = sel.has(node.id) ? 'true' : kids.some((k) => sel.has(k.id)) ? 'mixed' : 'false';
      parentIds.push(node.id); kidsOf.set(node.id, kids);
      const isOpen = expanded.has(node.id) ? true : expanded.has(`closed:${node.id}`) ? false : state === 'mixed';
      const parentRow = checkRow(node.label, n, state, (e) => {
        const on = state === 'false';
        for (const pid of range('topic', parentIds, node.id, e) || [node.id]) {
          (kidsOf.get(pid) || []).forEach((k) => sel.delete(k.id));
          on ? sel.add(pid) : sel.delete(pid);
        }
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
          return h('div', { class: 'row-wrap' }, checkRow(k.label, kn, kState, (e) => {
            const on = kState === 'false';
            // o pai marcado é o mesmo que todos os filhos marcados: abre-se em filhos
            if (sel.has(node.id)) { sel.delete(node.id); kids.forEach((x) => sel.add(x.id)); }
            const span = range('topic', kids.map((x) => x.id), k.id, e) || [k.id];
            for (const id of span) on ? sel.add(id) : sel.delete(id);
            if (kids.every((x) => sel.has(x.id))) { kids.forEach((x) => sel.delete(x.id)); sel.add(node.id); }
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

// Shift+clique é para escolher um intervalo, não para selecionar texto.
const noShiftSelect = (e) => { if (e.shiftKey) e.preventDefault(); };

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
  return h('button', { type: 'button', class: 'klist-row check-row', role: 'checkbox', 'aria-checked': state, onclick, onmousedown: noShiftSelect, title },
    checkVisual(state),
    h('span', { class: 'grow' }, text),
    h('span', { class: 'count' }, n));
}

function chip(text, n, on, onclick) {
  return button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(on), onclick, onmousedown: noShiftSelect },
    text, h('span', { class: 'count' }, n));
}
