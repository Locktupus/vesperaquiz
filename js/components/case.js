// Caso clínico: doente e todos os valores numa só tabela, em grupos.
// Os valores lidos do texto (índice em clinical.js) e as análises do campo labs
// ficam juntos. As referências mostram-se ou não com um interruptor; quando
// aparecem, uma análise fora do intervalo leva seta e texto, nunca só cor.
import { h, icon, esc } from '../ui.js';
import { K, switchControl } from '../kumo.js';
import * as store from '../store.js';
import { md } from '../md.js';
import { findMetrics, GROUPS, SOURCES } from './clinical.js';

const num = (s) => parseFloat(String(s).replace(',', '.'));

const PATIENT = /\b(?:um|uma)\s+(homem|mulher|rapaz|rapariga|criança|menino|menina|jovem|adolescente|lactente|recém-nascido|recém-nascida|idoso|idosa|doente)\s+(?:de\s+)?(\d{1,3})\s+(anos|meses|semanas|dias)\b/i;
const PATIENT2 = /sexo\s+(masculino|feminino)[^.]{0,20}?(\d{1,3})\s+anos/i;

export function patientOf(text) {
  let m = String(text || '').match(PATIENT);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}, ${m[2]} ${m[3].toLowerCase()}`;
  m = String(text || '').match(PATIENT2);
  if (m) return `${m[1].toLowerCase() === 'masculino' ? 'Homem' : 'Mulher'}, ${m[2]} anos`;
  return null;
}

/** Valores clínicos lidos do texto (ver js/components/clinical.js). */
export const vitalsOf = (text) => findMetrics(String(text || ''));

/** Lê "N: 7–20", "7-20", "< 5", "> 60". */
export function parseRange(ref) {
  const t = String(ref || '').replace(/^\s*N\s*:\s*/i, '').trim();
  let m = t.match(/^(-?\d+(?:[.,]\d+)?)\s*[–—-]\s*(-?\d+(?:[.,]\d+)?)/);
  if (m) return { lo: num(m[1]), hi: num(m[2]) };
  m = t.match(/^[<≤]\s*(-?\d+(?:[.,]\d+)?)/);
  if (m) return { lo: null, hi: num(m[1]) };
  m = t.match(/^[>≥]\s*(-?\d+(?:[.,]\d+)?)/);
  if (m) return { lo: num(m[1]), hi: null };
  return null;
}

export function labState(row) {
  const v = num(String(row.value ?? '').match(/-?\d+(?:[.,]\d+)?/)?.[0]);
  const r = parseRange(row.ref);
  if (!r || Number.isNaN(v)) return null;
  const state = r.hi != null && v > r.hi ? 'high' : r.lo != null && v < r.lo ? 'low' : 'ok';
  return { v, ...r, state };
}

function flag(state) {
  if (state === 'high') return h('span', { class: 'flag' }, icon('arrow-up'), 'Alto');
  if (state === 'low') return h('span', { class: 'flag' }, icon('arrow-down'), 'Baixo');
  if (state === 'ok') return h('span', { class: 'flag' }, icon('check'), 'Normal');
  return null;
}

function rangeBar(st) {
  if (!st || st.lo == null || st.hi == null) return null;
  const span = st.hi - st.lo || 1;
  const min = Math.min(st.lo - span * 0.6, st.v - span * 0.15);
  const max = Math.max(st.hi + span * 0.6, st.v + span * 0.15);
  const pos = (x) => `${((x - min) / (max - min)) * 100}%`;
  return h('div', { class: 'range', 'aria-hidden': 'true' },
    h('i', { style: { left: pos(st.lo), width: `calc(${pos(st.hi)} - ${pos(st.lo)})` } }),
    h('b', { style: { left: pos(st.v) } }));
}

/** Texto do caso com os sinais vitais realçados no próprio parágrafo. */
function caseHTML(text, vitals) {
  let html = md(text);
  for (const v of vitals) {
    const safe = esc(v.raw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp(safe), (m) => `<span class="vital-inline">${m}</span>`);
  }
  return html;
}

/* ---------- tabela única de valores ---------- */
/** Linhas da tabela: valores lidos do texto mais as análises do campo labs. */
export function valueRows(q, metrics = vitalsOf(q.case)) {
  const rows = metrics.map((m) => ({
    group: m.group, ic: m.ic, key: m.key, label: m.label, value: m.value, unit: m.unit, note: m.note,
    ref: m.ref?.short || null, src: m.ref ? SOURCES[m.ref.src]?.short : null, st: null,
  }));
  for (const r of q.labs || []) {
    rows.push({ group: 'analises', ic: 'test-tube', key: r.param, label: null, value: r.value ?? '', unit: '', note: null, ref: r.ref ?? null, src: null, st: labState(r), lab: true });
  }
  return rows;
}

/**
 * Tabela com todos os valores do caso, em grupos separados por uma linha
 * discreta. A coluna de referência (e o «alto/baixo» das análises) só aparece
 * com o interruptor ligado; a escolha fica guardada.
 */
export function valuesTable(rows, { toggle = true, title = 'Valores', compact = false } = {}) {
  if (!rows.length) return null;
  let refs = toggle ? store.settings().caseRefs !== false : true;
  const groups = GROUPS.map((g) => ({ ...g, items: rows.filter((r) => r.group === g.id) })).filter((g) => g.items.length);
  const many = groups.length > 1;
  const table = h('table', { class: `${K.table.table} values` },
    h('thead', null, h('tr', null,
      h('th', { scope: 'col' }, 'Parâmetro'),
      h('th', { scope: 'col' }, 'Valor'),
      h('th', { scope: 'col', class: 'col-ref' }, 'Referência'))),
    ...groups.map((g) => h('tbody', null,
      many ? h('tr', { class: 'sep' }, h('th', { scope: 'rowgroup', colspan: 3 }, g.label)) : null,
      g.items.map((r) => h('tr', { class: `${K.table.row} ${r.st?.state || ''}` },
        h('th', { scope: 'row', class: 'param' },
          h('span', { class: 'param-in' }, icon(r.ic), r.label ? h('abbr', { title: r.label }, r.key) : h('span', null, r.key))),
        h('td', { class: 'val' },
          h('span', { class: 'val-num' }, h('b', null, r.value), r.unit ? h('small', null, r.unit) : null),
          r.note ? h('span', { class: 'val-note' }, r.note) : null,
          r.st ? h('span', { class: 'col-ref flag-wrap' }, flag(r.st.state)) : null),
        h('td', { class: 'col-ref refcell' },
          r.lab && r.st?.lo != null && r.st?.hi != null ? rangeBar(r.st) : null,
          h('span', { class: 'range-txt' }, r.ref || '—'),
          r.src ? h('span', { class: 'ref-src' }, r.src) : null))))));
  const wrap = h('div', { class: `values-card${refs ? '' : ' no-refs'}${compact ? ' compact' : ''}` });
  const sw = toggle ? switchControl({
    checked: refs, label: 'Mostrar valores de referência',
    onChange: (on) => { refs = on; wrap.classList.toggle('no-refs', !on); store.setSetting('caseRefs', on); },
  }) : null;
  wrap.append(
    title ? h('div', { class: 'values-head' }, icon('list-checks'), h('span', null, title),
      sw ? h('label', { class: 'ref-toggle' }, h('span', null, 'Referências'), sw) : null) : null,
    h('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Valores do caso clínico' }, table));
  return wrap;
}

export function caseCard(q) {
  const metrics = vitalsOf(q.case);
  const who = patientOf(q.case);
  const body = h('div', { class: `${K.layerCard.primary} case-body` });
  if (q.case) body.append(h('div', { class: 'case-text md', html: caseHTML(q.case, metrics) }));
  const table = valuesTable(valueRows(q, metrics));
  if (table) body.append(table);

  return h('section', { class: `${K.layerCard.root} case`, 'aria-label': 'Caso clínico', 'data-kumo-component': 'LayerCard' },
    h('header', { class: `${K.layerCard.secondary} case-head` },
      icon('stethoscope'),
      h('span', null, 'Caso clínico'),
      who ? h('span', { class: 'who' }, icon('user'), who) : null),
    body);
}
