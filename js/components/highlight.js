// Realce a amarelo, como um marcador em papel.
//
// Cada zona que se pode realçar tem um atributo data-hl com uma chave estável
// (p = enunciado, c = texto do caso, v3 = linha 3 dos valores, o2 = texto da
// opção original 2, w2 = porque está errada, e = explicação, r = raciocínio).
// Os realces guardam-se como intervalos de caracteres de cada zona, por isso
// sobrevivem a cada novo desenho da questão: { p: [[4, 18]], o2: [[0, 9]] }.
//
// Selecionar texto não muda nada (pode copiar-se como em qualquer página): ao
// lado da seleção aparece uma pequena barra com «Realçar» e «Copiar» (tecla H
// para realçar). Tocar num realce apaga-o.
import { h, toast } from '../ui.js';
import { button } from '../kumo.js';

const SKIP = '.sr-only, svg, [data-hl-skip]';

function textNodes(region) {
  const out = [];
  const w = document.createTreeWalker(region, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
  return out;
}

/** Posição (em caracteres do texto visível da zona) de um ponto do documento. */
function offsetOf(region, node, off) {
  const point = document.createRange();
  point.setStart(node, off);
  point.collapse(true);
  let total = 0;
  for (const t of textNodes(region)) {
    if (t === node) return total + off;
    if (point.comparePoint(t, t.length) <= 0) total += t.length;
    else return total;
  }
  return total;
}

const lengthOf = (region) => textNodes(region).reduce((n, t) => n + t.length, 0);

function merge(ranges) {
  const r = ranges.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [a, b] of r) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Desenha os realces de uma zona (tira os antigos primeiro). */
function paint(region, ranges) {
  region.querySelectorAll('mark.hl').forEach((m) => m.replaceWith(...m.childNodes));
  region.normalize();
  if (!ranges?.length) return;
  let pos = 0;
  for (const t of textNodes(region)) {
    const a = pos, b = pos + t.length;
    pos = b;
    const segs = ranges
      .filter(([s, e]) => s < b && e > a)
      .map(([s, e]) => [Math.max(s, a) - a, Math.min(e, b) - a])
      .sort((x, y) => y[0] - x[0]);
    for (const [s, e] of segs) {
      if (e <= s || !t.data.slice(s, e).trim()) continue;
      t.splitText(e);
      const mid = t.splitText(s);
      const mark = document.createElement('mark');
      mark.className = 'hl';
      mark.title = 'Tocar para apagar o realce';
      mid.replaceWith(mark);
      mark.append(mid);
    }
  }
}

/** Aplica os realces guardados a tudo o que estiver dentro de root. */
export function applyHighlights(root, data = {}) {
  for (const region of root.querySelectorAll('[data-hl]')) paint(region, data[region.dataset.hl]);
}

/**
 * Liga o realce a um contentor.
 * get(): os realces da questão à vista; set(novos): guarda-os.
 * Devolve uma função que desliga tudo.
 */
export function attachHighlighter(root, { get, set }) {
  const coarse = () => matchMedia('(pointer: coarse)').matches;
  const selectionHere = () => {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer) || !range.toString().trim()) return null;
    if (![...root.querySelectorAll('[data-hl]')].some((r) => range.intersectsNode(r))) return null;
    return range;
  };

  function highlightSelection() {
    const range = selectionHere();
    if (!range) return false;
    const data = { ...(get() || {}) };
    let added = false;
    for (const region of root.querySelectorAll('[data-hl]')) {
      if (!range.intersectsNode(region)) continue;
      const start = region.contains(range.startContainer) ? offsetOf(region, range.startContainer, range.startOffset) : 0;
      const end = region.contains(range.endContainer) ? offsetOf(region, range.endContainer, range.endOffset) : lengthOf(region);
      if (end <= start) continue;
      const key = region.dataset.hl;
      data[key] = merge([...(data[key] || []), [start, end]]);
      paint(region, data[key]);
      added = true;
    }
    if (!added) return false;
    getSelection().removeAllRanges();
    set(data);
    hide();
    return true;
  }

  async function copySelection() {
    const text = getSelection()?.toString().trim();
    if (!text) return;
    try { await navigator.clipboard.writeText(text); toast('Texto copiado.'); }
    catch { document.execCommand?.('copy') ? toast('Texto copiado.') : toast('Não foi possível copiar. Use Ctrl+C.'); }
    hide();
  }

  /* A barra junto à seleção. Carregar nela não pode desfazer a seleção, por
     isso o pointerdown/mousedown não segue o caminho normal. */
  const bar = h('div', { class: 'hl-bar', role: 'toolbar', 'aria-label': 'Texto selecionado', hidden: true },
    button({ variant: 'secondary', size: 'sm', icon: 'highlighter', title: 'Realçar (H)', onclick: highlightSelection }, 'Realçar'),
    button({ variant: 'secondary', size: 'sm', icon: 'copy', title: 'Copiar (Ctrl+C)', onclick: copySelection }, 'Copiar'));
  for (const ev of ['pointerdown', 'mousedown']) bar.addEventListener(ev, (e) => e.preventDefault());
  document.body.append(bar);

  function hide() { bar.hidden = true; }
  function place() {
    const range = selectionHere();
    if (!range) { hide(); return; }
    const rects = [...range.getClientRects()].filter((r) => r.width || r.height);
    if (!rects.length) { hide(); return; }
    bar.hidden = false;
    const first = rects[0], last = rects[rects.length - 1];
    const bw = bar.offsetWidth, bh = bar.offsetHeight, gap = 8, vw = innerWidth, vh = innerHeight;
    // No ecrã tátil o menu do sistema fica por cima da seleção: a barra vai por baixo.
    let top = coarse() ? last.bottom + gap + 14 : first.top - bh - gap;
    if (top < gap) top = last.bottom + gap + (coarse() ? 14 : 0);
    if (top + bh > vh - gap) top = Math.max(gap, first.top - bh - gap);
    const anchor = coarse() ? last : first;
    let left = (rects.length > 1 ? anchor.left : (first.left + last.right) / 2 - bw / 2);
    left = Math.min(Math.max(gap, left), vw - bw - gap);
    bar.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  // Enquanto o rato arrasta, nada; quando para (ou as pegas param), a barra aparece.
  let down = false, timer = null;
  const later = (ms) => { clearTimeout(timer); timer = setTimeout(place, ms); };
  const onDown = (e) => { if (bar.contains(e.target)) return; down = true; hide(); };
  const onUp = () => { if (!down) return; down = false; later(10); };
  const onSel = () => { if (down) return; if (!getSelection()?.toString()) { clearTimeout(timer); hide(); return; } later(coarse() ? 350 : 120); };
  const onMove = () => { if (!bar.hidden) place(); };

  function onClick(e) {
    const mark = e.target.closest?.('mark.hl');
    if (!mark || !root.contains(mark)) return;
    // um clique que fecha uma seleção dentro do realce não o apaga
    if (getSelection() && !getSelection().isCollapsed) return;
    e.preventDefault();
    e.stopPropagation();
    const region = mark.closest('[data-hl]');
    if (!region) return;
    const at = offsetOf(region, mark, 0);
    const data = { ...(get() || {}) };
    const key = region.dataset.hl;
    data[key] = (data[key] || []).filter(([a, b]) => !(at >= a && at < b));
    if (!data[key].length) delete data[key];
    paint(region, data[key]);
    set(data);
  }

  document.addEventListener('pointerdown', onDown);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
  document.addEventListener('selectionchange', onSel);
  addEventListener('scroll', onMove, { passive: true, capture: true });
  addEventListener('resize', onMove);
  root.addEventListener('click', onClick, true);
  const detach = () => {
    clearTimeout(timer);
    bar.remove();
    document.removeEventListener('pointerdown', onDown);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
    document.removeEventListener('selectionchange', onSel);
    removeEventListener('scroll', onMove, { capture: true });
    removeEventListener('resize', onMove);
    root.removeEventListener('click', onClick, true);
  };
  /** Realça a seleção atual (tecla H). Devolve se havia o que realçar. */
  detach.highlight = highlightSelection;
  return detach;
}
