// Caso clínico: doente, sinais vitais e análises destacados a partir do texto.
// Os valores só são sinalizados quando o número se lê sem ambiguidade; o texto
// original aparece sempre completo.
import { h, icon, esc } from '../ui.js';
import { md } from '../md.js';

const num = (s) => parseFloat(String(s).replace(',', '.'));

/* Limites habituais no adulto em repouso. */
const VITALS = [
  { key: 'PA', label: 'Pressão arterial', ic: 'gauge', re: /\bPA\s*(?:de\s*)?(\d{2,3})\s*\/\s*(\d{2,3})\s*(?:mmHg)?/i,
    show: (m) => [`${m[1]}/${m[2]}`, 'mmHg'], flag: (m) => (+m[1] >= 140 || +m[2] >= 90 ? 'high' : +m[1] < 90 ? 'low' : null) },
  { key: 'FC', label: 'Freq. cardíaca', ic: 'heart-pulse', re: /\bFC\s*(?:de\s*)?(\d{2,3})\s*(?:\/\s*min|bpm|b\.?p\.?m\.?)?/i,
    show: (m) => [m[1], '/min'], flag: (m) => (+m[1] > 100 ? 'high' : +m[1] < 60 ? 'low' : null) },
  { key: 'FR', label: 'Freq. respiratória', ic: 'wind', re: /\bFR\s*(?:de\s*)?(\d{1,2})\s*(?:\/\s*min|cpm)?/i,
    show: (m) => [m[1], '/min'], flag: (m) => (+m[1] > 20 ? 'high' : +m[1] < 12 ? 'low' : null) },
  { key: 'T', label: 'Temperatura', ic: 'thermometer', re: /\bT\s*(?:de\s*)?(\d{2}(?:[.,]\d)?)\s*[ºo°]\s*C/i,
    show: (m) => [m[1], '°C'], flag: (m) => (num(m[1]) >= 38 ? 'high' : num(m[1]) < 36 ? 'low' : null) },
  { key: 'SpO₂', label: 'Saturação O₂', ic: 'activity', re: /\bSp\s?O[₂2]\s*(?:de\s*)?(\d{2,3})\s*%/i,
    show: (m) => [m[1], '%'], flag: (m) => (+m[1] < 94 ? 'low' : null) },
];

const PATIENT = /\b(?:um|uma)\s+(homem|mulher|rapaz|rapariga|criança|menino|menina|jovem|adolescente|lactente|recém-nascido|recém-nascida|idoso|idosa|doente)\s+(?:de\s+)?(\d{1,3})\s+(anos|meses|semanas|dias)\b/i;
const PATIENT2 = /sexo\s+(masculino|feminino)[^.]{0,20}?(\d{1,3})\s+anos/i;

export function patientOf(text) {
  let m = String(text || '').match(PATIENT);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}, ${m[2]} ${m[3].toLowerCase()}`;
  m = String(text || '').match(PATIENT2);
  if (m) return `${m[1].toLowerCase() === 'masculino' ? 'Homem' : 'Mulher'}, ${m[2]} anos`;
  return null;
}

export function vitalsOf(text) {
  const out = [];
  for (const v of VITALS) {
    const m = String(text || '').match(v.re);
    if (m) { const [value, unit] = v.show(m); out.push({ ...v, value, unit, state: v.flag(m), raw: m[0] }); }
  }
  return out;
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
  const body = h('div', { class: 'case-body' });

  if (vitals.length) {
    body.append(h('div', { class: 'vitals', role: 'list', 'aria-label': 'Sinais vitais' }, vitals.map((v) => {
      const stateTxt = v.state === 'high' ? ', acima do habitual' : v.state === 'low' ? ', abaixo do habitual' : '';
      return h('div', { class: `vital${v.state ? ` ${v.state}` : ''}`, role: 'listitem', 'aria-label': `${v.label}: ${v.value} ${v.unit}${stateTxt}` },
        icon(v.ic),
        h('small', null, v.key, ' ', v.state ? flag(v.state) : null),
        h('b', null, v.value, h('em', null, v.unit)));
    })));
  }
  if (q.case) body.append(h('div', { class: 'case-text md', html: caseHTML(q.case, vitals) }));

  if (q.labs?.length) {
    const rows = q.labs.map((r) => ({ r, st: labState(r) }));
    const anyRange = rows.some((x) => x.st && x.st.lo != null && x.st.hi != null);
    body.append(h('div', { class: 'labs-card' },
      h('div', { class: 'labs-title' }, icon('test-tube-diagonal'), 'Análises'),
      h('table', { class: 'labs' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'Parâmetro'), h('th', { scope: 'col' }, 'Valor'),
          anyRange ? h('th', { scope: 'col', class: 'col-range' }, 'Intervalo de referência') : h('th', { scope: 'col' }, 'Referência'))),
        h('tbody', null, rows.map(({ r, st }) => h('tr', { class: st?.state || '' },
          h('td', { class: 'param' }, r.param),
          h('td', { class: 'val' }, h('b', null, r.value ?? ''), ' ', st ? flag(st.state) : null),
          anyRange
            ? h('td', { class: 'col-range' }, rangeBar(st), h('span', { class: 'range-txt' }, r.ref ?? ''))
            : h('td', null, r.ref ?? '')))))));
  }

  return h('section', { class: 'case', 'aria-label': 'Caso clínico' },
    h('header', { class: 'case-head' },
      h('span', { class: 'gtile' }, icon('stethoscope')),
      h('div', null, h('b', null, 'Caso clínico'), who ? h('span', { class: 'who' }, icon('user-round'), who) : null)),
    body);
}
