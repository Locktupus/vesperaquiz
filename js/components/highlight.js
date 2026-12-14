// Realce a amarelo, como um marcador em papel.
//
// Cada zona que se pode realçar tem um atributo data-hl com uma chave estável
// (p = enunciado, c = texto do caso, v3 = linha 3 dos valores, o2 = texto da
// opção original 2, w2 = porque está errada, e = explicação, r = raciocínio).
// Os realces guardam-se como intervalos de caracteres de cada zona, por isso
// sobrevivem a cada novo desenho da questão: { p: [[4, 18]], o2: [[0, 9]] }.
//
// Selecionar texto cria um realce; tocar num realce apaga-o.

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
  const selectionHere = () => {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return null;
    return range;
  };

  // O clique que fecha o gesto de selecionar chega antes do realce (que só se
  // faz a seguir, com setTimeout): nesse momento a seleção ainda existe e a
  // opção ignora o clique (ver choiceBody em question.js).

  function highlightSelection() {
    const range = selectionHere();
    if (!range || !range.toString().trim()) return false;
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
    return true;
  }

  function onPointerUp(e) {
    if (e.pointerType === 'touch') return;
    setTimeout(highlightSelection, 0);
  }

  function onClick(e) {
    const mark = e.target.closest?.('mark.hl');
    if (!mark || !root.contains(mark)) return;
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

  // No ecrã tátil a seleção ajusta-se com as pegas: só se realça quando o dedo
  // sai do ecrã e a seleção fica parada por um instante.
  let touches = 0, timer = null;
  const onTouchStart = (e) => { touches = e.touches.length; clearTimeout(timer); };
  const onTouchEnd = (e) => { touches = e.touches.length; schedule(); };
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!touches && matchMedia('(pointer: coarse)').matches) highlightSelection(); }, 700);
  }
  const onSelChange = () => { if (matchMedia('(pointer: coarse)').matches && !touches) schedule(); };

  document.addEventListener('pointerup', onPointerUp);
  root.addEventListener('click', onClick, true);
  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('selectionchange', onSelChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('pointerup', onPointerUp);
    root.removeEventListener('click', onClick, true);
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('selectionchange', onSelChange);
  };
}
