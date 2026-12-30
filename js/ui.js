// Pequenas ferramentas de interface partilhadas por todas as vistas.
import { K, button, tabs, switchControl, empty, input as kinput } from './kumo.js';
import { paintStyle } from './color.js';

export { button };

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

/** Ícone do sprite Phosphor (assets/icons.svg, injetado no arranque). Decorativo por omissão. */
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

/* ---------- aviso (Toast do Kumo) ---------- */
let toastTimer;
/** Aviso curto em baixo. Com `action`, leva um botão (por exemplo «Desfazer») e fica mais tempo. */
export function toast(msg, { action, onAction } = {}) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.className = `${K.toast.root} toast${action ? ' has-action' : ''}`;
  t.replaceChildren(h('p', { class: K.toast.title }, msg));
  if (action) t.append(button({ variant: 'ghost', size: 'sm', class: 'toast-action', onclick: () => { t.classList.remove('show'); onAction?.(); } }, action));
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6000 : 3200);
}

/* ---------- diálogos (Dialog do Kumo sobre <dialog> nativo) ---------- */
function kdialog({ size = 'base', role = 'dialog', labelledby, label }) {
  const dlg = h('dialog', {
    class: `${K.dialog.popup} ${K.dialog.size[size] || K.dialog.size.base} kdialog`,
    role: role === 'alertdialog' ? 'alertdialog' : null,
    'aria-labelledby': labelledby || null, 'aria-label': label || null,
    'data-kumo-component': 'Dialog',
  });
  return dlg;
}

/** Folha com título, corpo e rodapé opcional. Fecha com Esc, com o botão ou fora dela. */
export function sheet({ title, body, foot, grouped = false, closeLabel = 'Fechar', onClose, wide = false }) {
  const titleId = `sh-${Math.random().toString(36).slice(2, 8)}`;
  const dlg = kdialog({ size: wide ? 'xl' : 'lg', labelledby: titleId });
  const close = () => dlg.close();
  dlg.append(...[
    h('div', { class: 'kdialog-head' },
      h('h2', { id: titleId, class: K.text.heading3 }, title),
      button({ variant: 'ghost', square: true, icon: 'x', 'aria-label': closeLabel, onclick: close })),
    h('div', { class: `kdialog-body${grouped ? ' grouped' : ''}` }, body),
    foot ? h('div', { class: 'kdialog-foot' }, foot) : null,
  ].filter(Boolean));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => { onClose?.(); dlg.remove(); });
  document.body.append(dlg);
  dlg.showModal();
  return { el: dlg, close };
}

/** Confirmação. Devolve uma Promise com true (confirmar) ou false. */
export function confirmDialog({ title, message, confirm = 'OK', cancel = 'Cancelar', destructive = false }) {
  return new Promise((resolve) => {
    const titleId = `al-${Math.random().toString(36).slice(2, 8)}`;
    const dlg = kdialog({ size: 'sm', role: 'alertdialog', labelledby: titleId });
    let answer = false;
    const done = (v) => { answer = v; dlg.close(); };
    dlg.append(
      h('div', { class: 'kdialog-alert' },
        h('h2', { id: titleId, class: K.text.heading3 }, title),
        message ? h('p', { class: K.text.secondary }, message) : null),
      h('div', { class: 'kdialog-foot' },
        cancel ? button({ variant: 'secondary', onclick: () => done(false) }, cancel) : null,
        button({ variant: destructive ? 'destructive' : 'primary', onclick: () => done(true) }, confirm)));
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

/** Tamanho do texto: m (normal), l, xl. Tudo está em rem; muda-se só a raiz. */
export function applyTextSize(v) {
  const el = document.documentElement;
  if (!v || v === 'm') delete el.dataset.text; else el.dataset.text = v;
}

/** Modo claro (padrão) ou escuro. O index.html aplica-o antes de desenhar, para não piscar. */
export function applyTheme(v) {
  const dark = v === 'dark';
  document.documentElement.dataset.mode = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0E1014' : '#F1F3F8');
}

/* ---------- controlos ---------- */
/** Escolha única em separadores segmentados do Kumo. */
export function segmented({ options, value, onChange, label }) {
  return tabs({ options, value, onChange, label });
}

/** Interruptor do Kumo. */
export function toggleSwitch({ checked, onChange, label }) {
  return switchControl({ checked, onChange, label });
}

/** Contador com − e + (botões do Kumo). */
/**
 * Número que se escreve à mão (com teclado numérico no telemóvel). Fora do
 * foco mostra o valor formatado («40», «30 min», «Sem limite»); ao entrar
 * mostra só o número, selecionado. Enter ou sair do campo confirma, Esc
 * desfaz, setas sobem e descem. Valores fora do intervalo ficam no limite.
 */
export function numberInput({ value, min = 1, max = 999, step = 1, label, format = (v) => String(v), emptyValue = null, onCommit, class: extra }) {
  let current = value;
  const el = kinput({
    type: 'text', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'done', spellcheck: 'false',
    class: `num-input${extra ? ` ${extra}` : ''}`, 'aria-label': label, value: format(value),
  });
  const raw = (v) => (v === emptyValue && emptyValue === 0 ? '' : String(v));
  const clamp = (v) => Math.min(max, Math.max(min, v));
  // Ao entrar, o número fica todo selecionado: escrever substitui-o. O clique
  // que dá o foco termina com um mouseup que desfaria a seleção; ignora-se esse.
  let justFocused = false;
  el.addEventListener('focus', () => { el.value = raw(current); el.select(); justFocused = true; setTimeout(() => { justFocused = false; }, 400); });
  el.addEventListener('mouseup', (e) => { if (justFocused) { e.preventDefault(); justFocused = false; } });
  el.addEventListener('input', () => { el.value = el.value.replace(/\D/g, '').slice(0, 4); });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
    else if (e.key === 'Escape') { el.value = raw(current); el.blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const n = parseInt(el.value, 10);
      el.value = String(clamp((Number.isFinite(n) ? n : current) + (e.key === 'ArrowUp' ? step : -step)));
    }
  });
  el.addEventListener('blur', () => {
    const t = el.value.trim();
    const n = t === '' ? (emptyValue ?? current) : parseInt(t, 10);
    const v = clamp(Number.isFinite(n) ? n : current);
    const changed = v !== current;
    current = v;
    el.value = format(v);
    if (changed) onCommit?.(v);
  });
  /** Mostra outro valor sem avisar (não mexe enquanto a pessoa escreve). */
  el.show = (v) => { current = v; if (document.activeElement !== el) el.value = format(v); };
  el.setLimits = (lo, hi) => { min = lo; max = hi; };
  return el;
}

/** − número + : o número também se escreve à mão (numberInput). */
export function stepper({ value, min = 1, max = 999, step = 1, onChange, label, format = (v) => v }) {
  const out = numberInput({ value, min, max, step, label, format: (v) => String(format(v)), onCommit: (v) => set(v) });
  const minus = button({ variant: 'secondary', square: true, size: 'base', icon: 'minus', 'aria-label': `Menos (${label})` });
  const plus = button({ variant: 'secondary', square: true, size: 'base', icon: 'plus', 'aria-label': `Mais (${label})` });
  // silent: só mostra o valor, sem avisar quem usa o seletor.
  const set = (v, silent = false) => {
    value = Math.min(max, Math.max(min, v));
    out.show(value);
    minus.disabled = value <= min; plus.disabled = value >= max;
    if (!silent) onChange(value);
  };
  minus.addEventListener('click', () => set(value - step));
  plus.addEventListener('click', () => set(value + step));
  minus.disabled = value <= min; plus.disabled = value >= max;
  const el = h('div', { class: 'stepper', role: 'group', 'aria-label': label }, minus, out, plus);
  el.setMax = (m, silent = false) => { max = m; out.setLimits(min, m); if (value > max) set(max, silent); plus.disabled = value >= max; };
  el.setValue = (v, silent = false) => set(v, silent);
  return el;
}

/** Barra de progresso simples (pista e preenchimento do Meter do Kumo). */
export function bar(frac, cls = '') {
  return h('div', { class: `${K.meter.track} bar ${cls}`.trim(), role: 'presentation' },
    h('div', { class: `${K.meter.fill} kfill`, style: { width: `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%` } }));
}

/** Erro de «não existe» (endereço antigo, teste apagado): mostra-se sem «Tentar de novo». */
export function notFound(message) {
  const err = new Error(message);
  err.notFound = true;
  return err;
}

export function emptyState({ iconName = 'info', title, text, action, heading = 'h3' }) {
  return empty({ icon: iconName, title, text, action, heading });
}

/** Azulejo com o ícone da disciplina: o gradiente da sua cor com o padrão associado. */
export function subjectTile(subject, size = '') {
  return h('span', { class: `gtile ${size === true ? 'lg' : size || ''}`.trim(), style: paintStyle(subject, subject.pattern, false) }, icon(subject.icon));
}

/* Atalhos de teclado do teste: em Definições e na folha que «?» abre no teste. */
export const SHORTCUTS = [
  ['1 a 5 ou A a E', 'Escolher uma opção'],
  ['Enter', 'Confirmar ou passar à seguinte'],
  ['← →', 'Questão anterior ou seguinte'],
  ['S', 'Marcar a questão (fica em «Questões marcadas»)'],
  ['F', 'Assinalar a questão só neste teste'],
  ['H', 'Realçar o texto selecionado'],
  ['R', 'Repor a questão: apaga a resposta, os riscos e os realces'],
  ['M', 'Abrir ou recolher a lista de questões'],
  ['P', 'Pausar ou retomar o teste (o tempo para)'],
  ['?', 'Mostrar estes atalhos'],
  ['Ctrl B', 'Recolher ou expandir a barra lateral'],
];
