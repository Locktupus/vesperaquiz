// Gera js/kumo-classes.js a partir dos componentes React do Kumo (renderizados no servidor).
import React from 'react';
import { renderToStaticMarkup as r } from 'react-dom/server';
import { parse } from 'node-html-parser';
const K = await import('@cloudflare/kumo');
const P = await import('@phosphor-icons/react');
const e = React.createElement;
const dom = (el) => parse(r(el));
const cls = (root, sel) => { const n = root.querySelector(sel); if (!n) throw new Error('missing ' + sel); return n.getAttribute('class') || ''; };
const out = {};

/* Button */
out.button = {};
for (const variant of ['primary', 'secondary', 'ghost', 'destructive', 'outline']) {
  out.button[variant] = {};
  for (const size of ['sm', 'base', 'lg']) {
    const plain = dom(e(K.Button, { variant, size }, 'X')).querySelector('button');
    const withIcon = dom(e(K.Button, { variant, size, icon: P.PlusIcon }, 'X')).querySelector('button');
    const square = dom(e(K.Button, { variant, size, shape: 'square', icon: P.PlusIcon, 'aria-label': 'x' })).querySelector('button');
    const extraIcon = withIcon.getAttribute('class').split(' ').filter((c) => !plain.getAttribute('class').split(' ').includes(c));
    out.button[variant][size] = { cls: plain.getAttribute('class'), iconExtra: extraIcon.join(' '), square: square.getAttribute('class'), style: plain.getAttribute('style') || '' };
  }
  const pr = dom(e(K.Button, { variant, icon: P.PlusIcon }, 'X'));
  const spans = pr.querySelectorAll('button > span');
  if (spans.length === 2) out.button[variant].emphasis = { overlay: spans[0].getAttribute('class'), content: spans[1].getAttribute('class') };
}

/* Badge */
out.badge = {};
for (const v of ['primary', 'secondary', 'destructive', 'outline', 'beta']) out.badge[v] = cls(dom(e(K.Badge, { variant: v }, 'x')), 'span');

/* Input e Label */
out.input = {};
for (const size of ['sm', 'base', 'lg']) out.input[size] = cls(dom(e(K.Input, { size, 'aria-label': 'x' })), 'input');
out.label = cls(dom(e(K.Label, null, 'x')), 'label');
const fieldDom = dom(e(K.Field, { label: 'L', description: 'D' }, e(K.Input, { 'aria-label': 'x' })));
out.field = { root: cls(fieldDom, 'div'), label: cls(fieldDom, 'label'), description: cls(fieldDom, 'p') };

/* Switch */
const swOn = dom(e(K.Switch, { checked: true, 'aria-label': 'x' })); const swOff = dom(e(K.Switch, { checked: false, 'aria-label': 'x' }));
out.switch = { on: cls(swOn, 'button'), off: cls(swOff, 'button'), thumbOn: cls(swOn, 'button > div'), thumbOff: cls(swOff, 'button > div') };

/* Checkbox */
const cb = dom(e(K.Checkbox, { checked: true, label: 'x' }));
const cbMixed = dom(e(K.Checkbox, { indeterminate: true, label: 'x' }));
out.checkbox = { label: cls(cb, 'label'), box: cls(cb, '[role=checkbox]'), indicator: cls(cb, '[role=checkbox] > span'), text: cls(cb, 'label > span:last-child'),
  checkPath: cb.querySelector('svg path').getAttribute('d'), mixedSvg: cbMixed.querySelector('[role=checkbox] svg')?.toString() || '' };

/* Tabs */
out.tabs = {};
for (const variant of ['segmented', 'underline']) {
  const t = dom(e(K.Tabs, { tabs: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], value: 'a', variant }));
  const root = t.querySelector('div');
  out.tabs[variant] = {
    root: root.getAttribute('class'),
    bg: variant === 'segmented' ? cls(t, 'div > div:first-child') : '',
    list: cls(t, '[role=tablist]'),
    tab: cls(t, '[role=tab]'),
    indicator: cls(t, '[role=tablist] > [role=presentation]'),
  };
}

/* Meter */
const m = dom(e(K.Meter, { value: 40, max: 100, label: 'x' }));
out.meter = { root: cls(m, '[role=meter]'), head: cls(m, '[role=meter] > div:first-child'), label: cls(m, '[role=meter] > div:first-child > span:first-child'),
  value: cls(m, '[role=meter] > div:first-child > span:last-child'), track: cls(m, '[role=meter] > div:nth-child(2)'), fill: cls(m, '[role=meter] > div:nth-child(2) > div') };

/* LayerCard */
const lc = dom(e(K.LayerCard, null, e(K.LayerCard.Secondary, null, 's'), e(K.LayerCard.Primary, null, 'p')));
out.layerCard = { root: cls(lc, 'div'), secondary: cls(lc, 'div > div:first-child'), primary: cls(lc, 'div > div:last-child') };

/* Banner */
out.banner = {};
for (const v of ['default', 'alert', 'error']) { const b = dom(e(K.Banner, { variant: v, icon: e(P.InfoIcon) }, 'x')); out.banner[v] = { root: cls(b, 'div'), icon: cls(b, 'div > span') }; }

/* Empty */
const em = dom(e(K.Empty, { title: 't', description: 'd', icon: e(P.InfoIcon) }));
out.empty = { root: cls(em, 'div'), title: cls(em, 'h2'), text: cls(em, 'p'), inner: cls(em, 'div > div') };

/* Table */
const tb = dom(e(K.Table, null, e(K.Table.Header, null, e(K.Table.Row, null, e(K.Table.Head, null, 'h'))), e(K.Table.Body, null, e(K.Table.Row, null, e(K.Table.Cell, null, 'c')))));
out.table = { table: cls(tb, 'table'), row: cls(tb, 'tbody tr'), head: cls(tb, 'th') };

/* Text */
out.text = {};
for (const v of ['heading1', 'heading2', 'heading3', 'body', 'secondary', 'success', 'error', 'mono', 'mono-secondary']) out.text[v] = cls(dom(e(K.Text, { variant: v }, 'x')), '*');
out.link = cls(dom(e(K.Link, { href: '#' }, 'x')), 'a');

/* Sidebar (aberta e fechada) */
const sb = (open, active) => dom(e(K.Sidebar.Provider, { defaultOpen: open },
  e(K.Sidebar, null,
    e(K.Sidebar.Header, null, e('b', null, 'x'), e(K.Sidebar.Trigger)),
    e(K.Sidebar.Content, null, e(K.Sidebar.Group, null, e(K.Sidebar.GroupLabel, null, 'g'),
      e(K.Sidebar.Menu, null, e(K.Sidebar.MenuButton, { icon: P.HouseIcon, active }, 'item')))),
    e(K.Sidebar.Footer, null, 'f')), e('main', null, 'm')));
const so = sb(true, true), sc = sb(false, false), si = sb(true, false);
const part = (d, s) => cls(d, `[data-sidebar=${s}]`);
out.sidebar = {
  wrapper: cls(so, '[data-sidebar-wrapper]'), wrapperStyle: so.querySelector('[data-sidebar-wrapper]').getAttribute('style'),
  aside: part(so, 'sidebar'), container: part(so, 'content-container'), peek: part(so, 'peek-zone'), header: part(so, 'header'),
  trigger: part(so, 'trigger'), triggerSvg: so.querySelector('[data-sidebar=trigger] svg').toString(),
  
  content: part(so, 'content'), viewport: part(so, 'viewport'), viewportInner: cls(so, '[data-sidebar=viewport] > div'),
  group: part(so, 'group'), groupLabel: part(so, 'group-label'), groupLabelInner: cls(so, '[data-sidebar=group-label] > div'), groupLabelText: cls(so, '[data-sidebar=group-label] > div > div'),
  menu: part(so, 'menu'), menuItem: part(so, 'menu-item'),
  buttonActive: part(so, 'menu-button'), button: part(si, 'menu-button'),
  buttonInner: cls(so, '[data-sidebar=menu-button] > div'), buttonIcon: cls(so, '[data-sidebar=menu-button] svg'),
  buttonIconActive: cls(so, '[data-sidebar=menu-button] svg'), buttonIconInactive: cls(si, '[data-sidebar=menu-button] svg'),
  buttonText: cls(so, '[data-sidebar=menu-button] > div > span'), buttonTextInner: cls(so, '[data-sidebar=menu-button] > div > span > span'),
  footer: part(so, 'footer'),
  activeAttrs: Object.keys(so.querySelector('[data-sidebar=menu-button]').attributes).filter((a) => a.startsWith('data-')),
};
// out.sidebarHTMLopen = r(e(K.Sidebar.Provider, { defaultOpen: true }, e(K.Sidebar, null, e(K.Sidebar.Content, null, e(K.Sidebar.Menu, null, e(K.Sidebar.MenuButton, { icon: P.HouseIcon, active: true }, 'item'))))));

/* Diálogo e aviso (do código-fonte, pois só aparecem abertos) */
out.dialog = {
  popup: 'shadow-m ring ring-kumo-line fixed top-8 left-1/2 sm:top-16 w-full max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-4rem)] sm:max-h-[calc(100dvh-6rem)] -translate-x-1/2 overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl bg-kumo-base text-kumo-default duration-150',
  backdrop: 'fixed inset-0 bg-kumo-recessed opacity-80 transition-all duration-150',
  size: { sm: 'sm:w-72', base: 'sm:w-96', lg: 'sm:w-[32rem]', xl: 'sm:w-[48rem]' },
};
out.toast = { root: 'rounded-lg border border-kumo-fill bg-kumo-control p-4 shadow-lg text-kumo-default', title: 'text-[0.975rem] leading-5 font-medium text-kumo-default', description: 'text-[0.925rem] leading-5 text-kumo-subtle' };


/* O site é só claro: as variantes dark: do Kumo ligam-se com o modo escuro do
   sistema (prefers-color-scheme) e pintariam o interruptor de azul. Saem todas. */
const stripDark = (x) => (typeof x === 'string'
  ? x.replace(/(^|\s)dark:[^\s"]+/g, '').replace(/\s{2,}/g, ' ').trim()
  : Array.isArray(x) ? x.map(stripDark)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, stripDark(v)])) : x);
for (const k of Object.keys(out)) out[k] = stripDark(out[k]);

console.log(`// Gerado a partir de @cloudflare/kumo ${JSON.parse((await import('fs')).readFileSync(new URL('./node_modules/@cloudflare/kumo/package.json', import.meta.url),'utf8')).version} (MIT).
// Classes exatas que os componentes React do Kumo produzem, para usar sem React.
// Não editar à mão: regenerar com tools/kumo/gen.mjs (ver tools/kumo/README.md).
export const KUMO = ${JSON.stringify(out)};`);
