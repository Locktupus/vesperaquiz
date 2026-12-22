// Componentes do Kumo (kumo-ui.com) em DOM simples, sem React.
// As classes vêm de js/kumo-classes.js, geradas a partir dos componentes React
// do próprio Kumo; o CSS está em assets/kumo/kumo.css. Aqui só se monta a
// mesma marcação e se liga o comportamento.
import { KUMO as K } from './kumo-classes.js';
import { h, icon } from './ui.js';

export { K };
// Barra do ícone de abrir e fechar a barra lateral (desliza com o estado).
export const TRIGGER_BAR = 'transition-transform duration-(--sidebar-animation-duration) ease-(--sidebar-easing)';
const cx = (...a) => a.filter(Boolean).join(' ');

/* ---------- Button ---------- */
const EMPHASIS = new Set(['primary', 'destructive']);

/**
 * Botão do Kumo. Com href, sai um <a> com o mesmo aspeto.
 *   button({ variant: 'primary', size: 'lg', icon: 'play', onclick }, 'Começar')
 *   button({ variant: 'ghost', square: true, icon: 'x', 'aria-label': 'Fechar' })
 * variant: primary | secondary | ghost | outline | destructive. size: sm | base | lg.
 */
export function button({ variant = 'secondary', size = 'base', square = false, icon: ic, iconEnd, class: extra, ...attrs } = {}, ...children) {
  const v = K.button[variant] || K.button.secondary;
  const s = v[size] || v.base;
  const tag = attrs.href ? 'a' : 'button';
  if (tag === 'button' && !attrs.type) attrs.type = 'button';
  const cls = cx(square ? s.square : s.cls, !square && ic ? s.iconExtra : '', 'kbtn', extra);
  const content = [ic ? icon(ic) : null, ...children, iconEnd ? icon(iconEnd) : null];
  const el = h(tag, { ...attrs, class: cls, 'data-kumo-component': 'Button', 'data-variant': variant, 'data-size': size }, ...(EMPHASIS.has(variant) && v.emphasis
    ? [h('span', { 'aria-hidden': 'true', class: v.emphasis.overlay }), h('span', { class: v.emphasis.content }, content)]
    : content));
  if (s.style) el.style.cssText += s.style;
  return el;
}

/* ---------- Badge ---------- */
export function badge(variant = 'secondary', ...children) {
  return h('span', { class: K.badge[variant] || K.badge.secondary, 'data-kumo-component': 'Badge' }, ...children);
}

/* ---------- LayerCard ---------- */
/** Cartão em camadas: cabeçalho discreto (opcional) e corpo branco por cima. */
export function layerCard({ title, actions, class: extra, bodyClass, tag = 'section', ...attrs } = {}, ...children) {
  return h(tag, { ...attrs, class: cx(K.layerCard.root, 'kcard', extra), 'data-kumo-component': 'LayerCard' },
    title ? h('div', { class: cx(K.layerCard.secondary, 'kcard-head') }, title, actions ? h('span', { class: 'kcard-actions' }, actions) : null) : null,
    h('div', { class: cx(K.layerCard.primary, 'kcard-body', bodyClass) }, ...children));
}

/* ---------- Meter ---------- */
export function meter({ value = 0, max = 100, label, valueText, showHead = true, class: extra } = {}) {
  const frac = max ? Math.max(0, Math.min(1, value / max)) : 0;
  return h('div', {
    class: cx(K.meter.root, extra), role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': value,
    'aria-label': label, 'aria-valuetext': valueText || null,
  },
  showHead && (label || valueText) ? h('div', { class: K.meter.head },
    h('span', { class: K.meter.label }, label), h('span', { class: K.meter.value }, valueText ?? `${Math.round(frac * 100)}%`)) : null,
  h('div', { class: K.meter.track }, h('div', { class: `${K.meter.fill} kfill`, style: { width: `${frac * 100}%` } })));
}

/* ---------- Switch ---------- */
export function switchControl({ checked = false, onChange, label, id }) {
  const thumb = h('div');
  const el = h('button', { type: 'button', role: 'switch', id, 'aria-label': label, 'data-kumo-component': 'Switch' }, thumb);
  const set = (on) => {
    checked = !!on;
    el.setAttribute('aria-checked', String(checked));
    el.className = checked ? K.switch.on : K.switch.off;
    thumb.className = checked ? K.switch.thumbOn : K.switch.thumbOff;
    if (checked) el.dataset.checked = ''; else delete el.dataset.checked;
  };
  set(checked);
  el.addEventListener('click', () => { set(!checked); onChange?.(checked); });
  el.setChecked = set;
  return el;
}

/* ---------- Checkbox ---------- */
const CHECK = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="currentColor" viewBox="0 0 256 256" aria-hidden="true"><path d="${K.checkbox.checkPath}"></path></svg>`;
const MIXED = K.checkbox.mixedSvg.replace('<svg ', '<svg aria-hidden="true" ');

/** Caixa de verificação com três estados ('checked' | 'unchecked' | 'mixed'). */
export function checkbox({ state = 'unchecked', label, onToggle, labelClass }) {
  const indicator = h('span', { class: K.checkbox.indicator });
  const box = h('span', { role: 'checkbox', tabindex: '0', class: K.checkbox.box, 'data-kumo-component': 'Checkbox' }, indicator);
  const set = (st) => {
    state = st;
    box.setAttribute('aria-checked', st === 'mixed' ? 'mixed' : String(st === 'checked'));
    delete box.dataset.checked; delete box.dataset.unchecked; delete box.dataset.indeterminate;
    delete indicator.dataset.checked; delete indicator.dataset.unchecked;
    if (st === 'checked') { box.dataset.checked = ''; indicator.dataset.checked = ''; indicator.innerHTML = CHECK; }
    else if (st === 'mixed') { box.dataset.indeterminate = ''; indicator.dataset.checked = ''; indicator.innerHTML = MIXED; }
    else { box.dataset.unchecked = ''; indicator.dataset.unchecked = ''; indicator.innerHTML = CHECK; }
  };
  set(state);
  const el = h('label', { class: cx(K.checkbox.label, 'kcheck', labelClass) }, box, h('span', { class: K.checkbox.text }, label));
  const toggle = (e) => { e.preventDefault(); onToggle?.(state); };
  el.addEventListener('click', toggle);
  box.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') toggle(e); });
  el.setState = set;
  el.box = box;
  return el;
}

/* ---------- Tabs (segmentados) usados como escolha única ---------- */
export function tabs({ options, value, onChange, label, class: extra }) {
  const T = K.tabs.segmented;
  const active = cx(T.tab, T.indicator.replace(/absolute|left-0|z-1|w-\(--active-tab-width\)|translate-x-\(--active-tab-left\)|transition-all|duration-200|top-\(--active-tab-top\)|h-\(--active-tab-height\)/g, ''), 'is-active');
  const list = h('div', { class: cx(T.list, 'ktabs-list'), role: 'radiogroup', 'aria-label': label });
  const btns = options.map(([v, text]) => {
    const b = h('button', { type: 'button', role: 'radio', 'data-kumo-component': 'Tabs', 'data-kumo-part': 'tab' }, text);
    b.dataset.value = v;
    return b;
  });
  const paint = (val) => btns.forEach((b) => {
    const on = b.dataset.value === String(val);
    b.className = on ? active : T.tab;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  btns.forEach((b, i) => b.addEventListener('click', () => { paint(options[i][0]); onChange(options[i][0]); }));
  list.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    const next = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length];
    next.focus(); next.click(); e.preventDefault();
  });
  list.append(...btns);
  paint(value);
  return h('div', { class: cx(T.root, 'ktabs', extra) }, h('div', { class: T.bg }), list);
}

/* ---------- Input, Label, Field ---------- */
export function input({ size = 'base', class: extra, ...attrs } = {}) {
  return h('input', { ...attrs, class: cx(K.input[size] || K.input.base, 'kinput', extra), 'data-kumo-component': 'Input' });
}

export function field({ label, description, control, id }) {
  if (id && control && !control.id) control.id = id;
  return h('div', { class: K.field.root },
    label ? h('label', { class: K.field.label, for: control?.id || null }, label) : null,
    control, description ? h('p', { class: K.field.description }, description) : null);
}

/* ---------- Banner ---------- */
export function banner({ variant = 'default', icon: ic = 'info', class: extra, ...attrs } = {}, ...children) {
  const v = K.banner[variant] || K.banner.default;
  return h('div', { ...attrs, class: cx(v.root, 'kbanner', extra), 'data-kumo-component': 'Banner' },
    icon(ic, v.icon), h('div', { class: 'kbanner-body' }, ...children));
}

/* ---------- Empty ---------- */
export function empty({ icon: ic = 'info', title, text, action, heading = 'h2' }) {
  return h('div', { class: cx(K.empty.root, 'kempty'), 'data-kumo-component': 'Empty' },
    icon(ic, 'kempty-icon'),
    h('div', { class: K.empty.inner }, h(heading, { class: K.empty.title }, title), text ? h('p', { class: K.empty.text }, text) : null),
    action || null);
}

/* ---------- Text ---------- */
export const text = (variant) => K.text[variant] || K.text.body;
