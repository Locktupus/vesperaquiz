// Partilhar um teste: uma ligação que abre o mesmo teste noutro aparelho.
// Leva as mesmas questões, pela mesma ordem, com as opções na mesma ordem
// (a semente), o mesmo modo e o mesmo tempo. Não há servidor: tudo vai no
// endereço, e cada pessoa responde e guarda o progresso no seu browser.
import { h, icon, sheet, toast, copyText, button } from './ui.js';
import { input as kinput, checkbox } from './kumo.js';
import { hash, canonicalOrder, compareIds } from './engine.js';

const ID = /^([a-z]{1,8})-(\d{1,6})$/;

/* Conjunto de números → bits → base64url (799 questões cabem em ~135 letras). */
function toBits(nums) {
  const bytes = new Uint8Array((Math.max(...nums) >> 3) + 1);
  for (const n of nums) bytes[n >> 3] |= 1 << (n & 7);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBits(str) {
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  const out = [];
  for (let i = 0; i < bin.length; i++) {
    const b = bin.charCodeAt(i);
    for (let k = 0; k < 8; k++) if (b & (1 << k)) out.push(i * 8 + k);
  }
  return out;
}

/** Endereço completo do teste partilhado. */
export function shareUrl({ subject, title, ids, seed, mode, timer, pos = 0 }) {
  const groups = new Map();
  const extra = [];
  for (const id of ids) {
    const m = ID.exec(id);
    if (!m) { extra.push(id); continue; }
    if (!groups.has(m[1])) groups.set(m[1], { nums: [], width: m[2].length });
    groups.get(m[1]).nums.push(+m[2]);
  }
  const p = new URLSearchParams();
  if (subject) p.set('d', subject);
  if (title) p.set('t', title);
  // grupo: prefixo*largura*bits (a largura repõe os zeros à esquerda do ID)
  p.set('q', [...groups].map(([pre, g]) => `${pre}*${g.width}*${toBits(g.nums)}`).join('.'));
  if (extra.length) p.set('x', extra.join(','));
  p.set('s', (seed >>> 0).toString(36));
  const set = decodeIds(p);
  const canon = canonicalOrder(set, seed >>> 0);
  if (canon.some((id, i) => id !== ids[i])) {
    // Testes antigos ou «Repetir as que falhei»: a ordem vai explícita.
    const sorted = [...set].sort(compareIds);
    const at = new Map(sorted.map((id, i) => [id, i]));
    p.set('o', ids.map((id) => at.get(id).toString(36)).join('.'));
  }
  if (mode === 'exame') p.set('m', 'e');
  if (timer > 0) p.set('tm', String(timer));
  if (pos > 0) p.set('p', String(pos + 1));
  return `${location.origin}${location.pathname}#/partilha?${p}`;
}

function decodeIds(p) {
  const ids = [];
  for (const g of (p.get('q') || '').split('.').filter(Boolean)) {
    const [pre, width, bits] = g.split('*');
    if (!pre || !bits) continue;
    for (const n of fromBits(bits)) ids.push(`${pre}-${String(n).padStart(+width || 4, '0')}`);
  }
  for (const x of (p.get('x') || '').split(',').filter(Boolean)) ids.push(x);
  return ids;
}

/** Lê o teste de uma ligação. Devolve null se estiver estragada. */
export function readShare(p) {
  try {
    const set = decodeIds(p);
    const seed = parseInt(p.get('s') || '', 36);
    if (!set.length || !Number.isFinite(seed)) return null;
    let ids;
    if (p.get('o')) {
      const sorted = [...set].sort(compareIds);
      ids = p.get('o').split('.').map((x) => sorted[parseInt(x, 36)]).filter(Boolean);
      if (ids.length !== set.length) return null;
    } else ids = canonicalOrder(set, seed);
    return {
      subject: p.get('d') || null,
      title: p.get('t') || 'Teste partilhado',
      ids, seed,
      mode: p.get('m') === 'e' ? 'exame' : 'treino',
      timer: Math.max(0, +p.get('tm') || 0),
      pos: Math.max(0, (+p.get('p') || 1) - 1),
      // Chave do teste (sem o título nem a posição): reconhece quem já entrou.
      key: hash([p.get('q'), p.get('x'), p.get('o'), p.get('s'), p.get('m'), p.get('tm')].join('|')).toString(36),
    };
  } catch { return null; }
}

/** Folha «Partilhar teste»: ligação para copiar ou enviar. */
export function shareSheet(test) {
  const at = test.pos || 0;
  let fromHere = false;
  let cb = null;
  const url = () => shareUrl({ ...test, pos: fromHere ? at : 0 });
  const box = kinput({ readonly: true, value: url(), 'aria-label': 'Ligação do teste', class: 'share-url', onfocus: (e) => e.target.select() });
  const copy = async () => {
    const ok = await copyText(url());
    toast(ok ? 'Ligação copiada.' : 'Não foi possível copiar. Selecione a ligação e copie-a.');
    if (ok) sh.close();
  };
  const send = async () => {
    try { await navigator.share({ title: test.title, text: `Faz este teste comigo: ${test.title}`, url: url() }); sh.close(); }
    catch { /* cancelado */ }
  };
  const n = test.ids.length;
  const sh = sheet({
    title: 'Partilhar teste',
    body: h('div', { class: 'share-body' },
      h('p', null, 'Quem abrir a ligação faz este mesmo teste: as mesmas ', n === 1 ? 'questão' : `${n} questões`,
        ', pela mesma ordem e com as opções na mesma ordem', test.timer ? `, com ${test.timer} min` : '', '. Cada pessoa responde no seu aparelho e vê só o seu resultado.'),
      box,
      at > 0 ? (cb = checkbox({ label: `Começar na questão ${at + 1}, onde está agora`, onToggle: (st) => { fromHere = st !== 'checked'; cb.setState(fromHere ? 'checked' : 'unchecked'); box.value = url(); } })) : null,
      h('p', { class: 'share-note' }, icon('info'), 'A ligação não leva respostas nem progresso.')),
    foot: [
      typeof navigator.share === 'function' ? button({ variant: 'secondary', icon: 'share-network', onclick: send }, 'Enviar…') : null,
      button({ variant: 'primary', icon: 'copy', onclick: copy }, 'Copiar ligação'),
    ].filter(Boolean),
  });
  return sh;
}
