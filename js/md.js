// Formatação leve e segura para enunciados e explicações.
// Suporta: parágrafos, quebras de linha, listas (1. / -), **negrito**, *itálico*, `código`.
// Os sublinhados são deixados como estão, porque as questões usam "_____" como espaço em branco.
import { esc } from './ui.js';

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
}

export function md(text) {
  if (!text) return '';
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [], list = null;
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; } };
  for (const raw of lines) {
    const line = raw.trim();
    const ol = line.match(/^(\d+)[.)]\s+(.*)$/);
    const ul = line.match(/^[-•]\s+(.*)$/);
    if (!line) { flushPara(); flushList(); continue; }
    if (ol || ul) {
      flushPara();
      const tag = ol ? 'ol' : 'ul';
      if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
      list.items.push(ol ? ol[2] : ul[1]);
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara(); flushList();
  return out.join('');
}

/** Texto simples, sem marcação, para pré-visualizações e pesquisa. */
export function plain(text) {
  return String(text || '').replace(/\*\*?|`/g, '').replace(/\s+/g, ' ').trim();
}
