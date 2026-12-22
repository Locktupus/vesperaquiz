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

/* Tooltip do Kumo (Base UI) em DOM simples: as mesmas classes do popup e a
   mesma seta. Aparece ao passar o rato (depois de um instante; logo a seguir
   se outro acabou de fechar) e com o foco pelo teclado; nunca ao toque.
   O texto pode mudar com o estado: `text` pode ser uma função. */
const TIP_POPUP = 'flex origin-[var(--transform-origin)] flex-col rounded-md bg-kumo-base px-2.5 py-1.5 text-sm text-kumo-default shadow-md outline outline-kumo-line transition-[transform,scale,opacity] duration-150 data-[starting-style]:scale-90 data-[starting-style]:opacity-0 data-[ending-style]:scale-90 data-[ending-style]:opacity-0 data-[instant]:duration-0 kumo-tooltip-popup';
const TIP_ARROW = '<svg width="20" height="10" viewBox="0 0 20 10" fill="none"><path d="M9.66437 2.60207L4.80758 6.97318C4.07308 7.63423 3.11989 8 2.13172 8H0V10H20V8H18.5349C17.5468 8 16.5936 7.63423 15.8591 6.97318L11.0023 2.60207C10.622 2.2598 10.0447 2.25979 9.66437 2.60207Z" class="fill-kumo-base"/><path d="M8.99542 1.85876C9.75604 1.17425 10.9106 1.17422 11.6713 1.85878L16.5281 6.22989C17.0789 6.72568 17.7938 7.00001 18.5349 7.00001L15.89 7L11.0023 2.60207C10.622 2.2598 10.0447 2.2598 9.66436 2.60207L4.77734 7L2.13171 7.00001C2.87284 7.00001 3.58774 6.72568 4.13861 6.22989L8.99542 1.85876Z" class="fill-kumo-arrow-edge"/><path d="M10.3333 3.34539L5.47654 7.71648C4.55842 8.54279 3.36693 9 2.13172 9H0V8H2.13172C3.11989 8 4.07308 7.63423 4.80758 6.97318L9.66437 2.60207C10.0447 2.25979 10.622 2.2598 11.0023 2.60207L15.8591 6.97318C16.5936 7.63423 17.5468 8 18.5349 8H20V9H18.5349C17.2998 9 16.1083 8.54278 15.1901 7.71648L10.3333 3.34539Z" class="fill-kumo-arrow-stroke"/></svg>';
let tipOpen = null, tipClosedAt = 0;
/**
 * Põe um tooltip do Kumo num controlo. `text` (texto ou função), `key` (tecla
 * de atalho, numa caixa à direita), `side` ('bottom', 'top', 'right',
 * 'left') e `when` (função: só aparece quando devolve verdadeiro, por exemplo
 * com a barra recolhida). Fecha ao clicar, ao sair, com Esc e se o controlo
 * desaparecer da página.
 */
export function tooltip(trigger, text, { key, side = 'bottom', when } = {}) {
  let timer = 0;
  const show = (instant) => {
    clearTimeout(timer);
    if (when && !when()) return;
    if (tipOpen) tipOpen.hide(true);
    const label = typeof text === 'function' ? text() : text;
    if (!label) return;
    const keys = typeof key === 'function' ? key() : key;
    const pop = h('div', { class: TIP_POPUP, role: 'tooltip', dataset: { side } },
      h('span', { class: 'tip-text' }, h('span', null, label), keys ? h('kbd', { class: 'kbd' }, keys) : null));
    const arrow = h('span', { class: 'tip-arrow', html: TIP_ARROW });
    const wrap = h('div', { class: 'kumo-tip', dataset: { side } }, pop);
    pop.append(arrow);
    document.body.append(wrap);
    const r = trigger.getBoundingClientRect(), w = wrap.offsetWidth, ht = wrap.offsetHeight, gap = 10;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const clampX = (x) => Math.max(8, Math.min(innerWidth - w - 8, x));
    const clampY = (y) => Math.max(8, Math.min(innerHeight - ht - 8, y));
    let left, top;
    if (side === 'right' || side === 'left') {
      left = side === 'right' ? r.right + gap : r.left - w - gap; top = clampY(cy - ht / 2);
      arrow.style.top = `${cy - top - 5}px`;
      pop.style.setProperty('--transform-origin', `${side === 'right' ? 0 : w}px ${cy - top}px`);
    } else {
      left = clampX(cx - w / 2); top = side === 'top' ? r.top - ht - gap : r.bottom + gap;
      arrow.style.left = `${cx - left - 10}px`;
      pop.style.setProperty('--transform-origin', `${cx - left}px ${side === 'top' ? ht : 0}px`);
    }
    wrap.style.left = `${left}px`; wrap.style.top = `${top}px`;
    if (instant) pop.dataset.instant = '';
    else { pop.dataset.startingStyle = ''; requestAnimationFrame(() => requestAnimationFrame(() => delete pop.dataset.startingStyle)); }
    const me = { trigger, hide: (now) => {
      if (tipOpen === me) { tipOpen = null; tipClosedAt = performance.now(); }
      if (now) { wrap.remove(); return; }
      pop.dataset.endingStyle = ''; setTimeout(() => wrap.remove(), 160);
    } };
    tipOpen = me;
    // o controlo pode ser desenhado de novo por baixo do tooltip
    const watch = () => { if (tipOpen !== me) return; if (!trigger.isConnected) me.hide(true); else requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
  };
  const hide = () => { clearTimeout(timer); if (tipOpen?.trigger === trigger) tipOpen.hide(); };
  trigger.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') return;
    const warm = performance.now() - tipClosedAt < 400;
    timer = setTimeout(() => show(warm), warm ? 0 : 450);
  });
  trigger.addEventListener('pointerleave', hide);
  trigger.addEventListener('pointerdown', hide);
  trigger.addEventListener('focus', () => { if (trigger.matches(':focus-visible')) show(); });
  trigger.addEventListener('blur', hide);
  trigger.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  return trigger;
}
// Um tooltip aberto fecha quando a página muda por baixo dele.
addEventListener('hashchange', () => tipOpen?.hide(true));
addEventListener('scroll', () => tipOpen?.hide(true), { passive: true, capture: true });
