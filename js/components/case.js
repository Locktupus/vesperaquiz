// Caso clínico: doente, valores clínicos e análises destacados a partir do texto.
// Os valores lidos do texto (índice em clinical.js) aparecem só com o valor. Nas análises, um valor fora do
// intervalo de referência é assinalado com seta e texto, nunca só pela cor.
import { h, icon, esc } from '../ui.js';
import { K } from '../kumo.js';
import { md } from '../md.js';
import { findMetrics, GROUPS } from './clinical.js';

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

/** Pequeno infográfico de um valor: ícone, sigla, valor e unidade (e nota, se houver). */
export function metricTile(m) {
  return h('div', { class: `vital g-${m.group}` },
    icon(m.ic),
    h('dt', null, h('abbr', { title: m.label }, m.key)),
    h('dd', null, m.value, m.unit ? h('small', null, m.unit) : null),
    m.note ? h('span', { class: 'vital-note' }, m.note) : null);
}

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

export function caseCard(q) {
  const vitals = vitalsOf(q.case);
  const who = patientOf(q.case);
  const body = h('div', { class: `${K.layerCard.primary} case-body` });

  if (vitals.length) {
    const groups = GROUPS.map((g) => ({ ...g, items: vitals.filter((v) => v.group === g.id) })).filter((g) => g.items.length);
    body.append(h('div', { class: 'metrics' }, groups.map((g) => h('div', { class: 'metric-group' },
      groups.length > 1 ? h('p', { class: 'metric-group-label' }, g.label) : null,
      h('dl', { class: 'vitals', 'aria-label': g.label }, g.items.map(metricTile))))));
  }
  if (q.case) body.append(h('div', { class: 'case-text md', html: caseHTML(q.case, vitals) }));

  if (q.labs?.length) {
    const rows = q.labs.map((r) => ({ r, st: labState(r) }));
    const anyRange = rows.some((x) => x.st && x.st.lo != null && x.st.hi != null);
    body.append(h('div', { class: 'labs-card' },
      h('div', { class: 'labs-title' }, icon('test-tube'), 'Análises'),
      h('table', { class: `${K.table.table} labs` },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'Parâmetro'), h('th', { scope: 'col' }, 'Valor'),
          anyRange ? h('th', { scope: 'col', class: 'col-range' }, 'Intervalo de referência') : h('th', { scope: 'col' }, 'Referência'))),
        h('tbody', null, rows.map(({ r, st }) => h('tr', { class: `${K.table.row} ${st?.state || ''}` },
          h('td', { class: 'param' }, r.param),
          h('td', { class: 'val' }, h('b', null, r.value ?? ''), ' ', st ? flag(st.state) : null),
          anyRange
            ? h('td', { class: 'col-range' }, rangeBar(st), h('span', { class: 'range-txt' }, r.ref ?? ''))
            : h('td', null, r.ref ?? '')))))));
  }

  return h('section', { class: `${K.layerCard.root} case`, 'aria-label': 'Caso clínico', 'data-kumo-component': 'LayerCard' },
    h('header', { class: `${K.layerCard.secondary} case-head` },
      icon('stethoscope'),
      h('span', null, 'Caso clínico'),
      who ? h('span', { class: 'who' }, icon('user'), who) : null),
    body);
}
