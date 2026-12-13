// Pequenas ferramentas de interface partilhadas por todas as vistas.

const SVG = 'http://www.w3.org/2000/svg';

/* Só movemos o foco por código quando a pessoa está a usar o teclado.
   Depois de um clique ou toque, mover o foco faz o Safari desenhar o anel azul
   à volta do botão seguinte. */
let keyboardMode = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey) keyboardMode = true; }, true);
  window.addEventListener('pointerdown', () => { keyboardMode = false; }, true);
}
export function usingKeyboard() { return keyboardMode; }
export function focusIfKeyboard(el, opts = { preventScroll: true }) { if (el && keyboardMode) el.focus(opts); }

/** Cria elementos: h('button', { class: 'btn', onclick }, 'Texto', filho, [lista]) */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [prop, val] of Object.entries(v)) {
          if (prop.startsWith('--')) el.style.setProperty(prop, val); else el.style[prop] = val;
        }
      }
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Ícone do sprite Lucide (assets/icons.svg, injetado no arranque). Decorativo por omissão. */
export function icon(name, cls = '', label) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('class', `icon ${cls}`.trim());
  if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); }
  else s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVG, 'use');
  u.setAttribute('href', `#i-${name}`);
  s.append(u);
  return s;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function plural(n, one, many) { return `${n.toLocaleString('pt-PT')} ${n === 1 ? one : many}`; }
export function pct(x) { return `${Math.round(x * 100)}%`; }
export function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  if (m >= 60) return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function fmtDuration(sec) {
  const m = Math.round(sec / 60);
  if (m < 1) return 'menos de 1 min';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
export function fmtDate(ts) {
  const d = new Date(ts), now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  const time = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Hoje, ${time}`;
  if (d.toDateString() === yest.toDateString()) return `Ontem, ${time}`;
  return d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

/* ---------- toast ---------- */
let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ---------- sheets and alerts (dialog nativo) ---------- */
export function sheet({ title, body, foot, grouped = false, closeLabel = 'Fechar', onClose, wide = false }) {
  const titleId = `sh-${Math.random().toString(36).slice(2, 8)}`;
  const dlg = h('dialog', { class: 'sheet', 'aria-labelledby': titleId, style: wide ? { width: 'min(760px, 100%)' } : null });
  const close = () => dlg.close();
  dlg.append(...[
    h('div', { class: 'sheet-head' },
      h('span'),
      h('h2', { id: titleId }, title),
      h('button', { class: 'btn btn-plain end', onclick: close }, closeLabel)),
    h('div', { class: `sheet-body${grouped ? ' grouped' : ''}` }, body),
    foot ? h('div', { class: 'sheet-foot' }, foot) : null,
  ].filter(Boolean));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => { onClose?.(); dlg.remove(); });
  document.body.append(dlg);
  dlg.showModal();
  return { el: dlg, close };
}

/** Alerta ao estilo iOS. Devolve uma Promise com true (confirmar) ou false. */
export function confirmDialog({ title, message, confirm = 'OK', cancel = 'Cancelar', destructive = false }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'alert', role: 'alertdialog', 'aria-label': title });
    let answer = false;
    const done = (v) => { answer = v; dlg.close(); };
    const actions = h('div', { class: `alert-actions${cancel ? ' two' : ''}` },
      cancel ? h('button', { onclick: () => done(false) }, cancel) : null,
      h('button', { class: destructive ? 'destructive strong' : 'strong', onclick: () => done(true) }, confirm));
    dlg.append(h('div', { class: 'alert-body' }, h('h2', null, title), message ? h('p', null, message) : null), actions);
    dlg.addEventListener('close', () => { dlg.remove(); resolve(answer); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/* ---------- ficheiros ---------- */
export function download(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickFile(accept = '.json,application/json') {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, style: { display: 'none' } });
    input.addEventListener('change', () => { resolve(input.files[0] || null); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }, text);
    document.body.append(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}

/* ---------- controlos ---------- */
export function segmented({ options, value, onChange, label }) {
  const wrap = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
  const btns = options.map(([v, text]) => {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === value) }, text);
    b.addEventListener('click', () => {
      btns.forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      onChange(v);
    });
    return b;
  });
  wrap.append(...btns);
  wrap.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    const next = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length];
    next.focus(); next.click(); e.preventDefault();
  });
  return wrap;
}

export function toggleSwitch({ checked, onChange, label }) {
  const input = h('input', { type: 'checkbox', role: 'switch', 'aria-label': label });
  input.checked = !!checked;
  input.addEventListener('change', () => onChange(input.checked));
  return h('span', { class: 'switch' }, input, h('span'));
}

export function stepper({ value, min = 1, max = 999, step = 1, onChange, label, format = (v) => v }) {
  const out = h('output', { 'aria-live': 'polite' }, format(value));
  const minus = h('button', { type: 'button', 'aria-label': `Menos (${label})` }, icon('minus'));
  const plus = h('button', { type: 'button', 'aria-label': `Mais (${label})` }, icon('plus'));
  const set = (v) => {
    value = Math.min(max, Math.max(min, v));
    out.textContent = format(value);
    minus.disabled = value <= min; plus.disabled = value >= max;
    onChange(value);
  };
  minus.addEventListener('click', () => set(value - step));
  plus.addEventListener('click', () => set(value + step));
  minus.disabled = value <= min; plus.disabled = value >= max;
  const el = h('div', { class: 'stepper', role: 'group', 'aria-label': label }, minus, h('span', { class: 'sep' }), out, h('span', { class: 'sep' }), plus);
  el.setMax = (m) => { max = m; if (value > max) set(max); plus.disabled = value >= max; };
  el.setValue = (v) => set(v);
  return el;
}

export function bar(frac, cls = '') {
  return h('div', { class: `bar ${cls}`, role: 'presentation' }, h('i', { style: { width: `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%` } }));
}

export function emptyState({ iconName = 'info', title, text, action, heading = 'h3' }) {
  return h('div', { class: 'empty' }, icon(iconName), h(heading, { class: heading === 'h1' ? 'section-title' : null }, title), text ? h('p', null, text) : null, action || null);
}

export function subjectTile(subject, large = false) {
  return h('span', { class: `tile${large ? ' lg' : ''}`, style: { background: subject.color } }, icon(subject.icon));
}
