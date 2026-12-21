// Imagens das questões.
//
// `image.src` pode ser:
//  - um caminho no repositório (`data/<disciplina>/img/he-0412.webp`): as questões do site;
//  - uma imagem dentro do JSON (`data:image/webp;base64,…`): o que outra IA entrega ao
//    transcrever uma questão com figura. No repositório, `validate_quizzes.py --fix` passa-a
//    para um ficheiro; ao importar no site, fica no IndexedDB deste browser;
//  - `idb:<chave>`: imagem de um banco importado, guardada no IndexedDB (o localStorage,
//    onde está o banco, é pequeno demais para imagens).
// Sem `src` e com `pending`, a IA não conseguiu recortar a figura: mostra-se um aviso.

import { h, icon, sheet } from './ui.js';

const DB = 'vespera-images';
const STORE = 'images';
const EMBED = /^data:image\/(webp|png|jpe?g|gif|svg\+xml);base64,/i;
const MAX_SIDE = 1600;

export const isEmbedded = (src) => typeof src === 'string' && EMBED.test(src);

/* ---------- IndexedDB ---------- */
let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('sem IndexedDB')); return; }
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((err) => { dbPromise = null; throw err; });
  }
  return dbPromise;
}
async function run(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const getBlob = (key) => run('readonly', (st) => st.get(key));
const putBlob = (key, blob) => run('readwrite', (st) => st.put(blob, key));

/* ---------- conversões ---------- */
const toBlob = (src) => fetch(src).then((r) => r.blob());
function toDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
async function keyOf(blob) {
  try {
    const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return [...new Uint8Array(hash).slice(0, 10)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }
}

/** Reduz uma imagem grande (lado maior até 1600 px, WebP ou JPEG). Fica com a original se já for mais pequena. */
async function shrink(blob) {
  if (/svg|gif/.test(blob.type) || typeof createImageBitmap !== 'function') return blob;
  try {
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), hgt = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = hgt;
    const g = canvas.getContext('2d');
    const encode = (type, q) => new Promise((res) => canvas.toBlob(res, type, q));
    g.drawImage(bmp, 0, 0, w, hgt);
    let out = await encode('image/webp', 0.82);
    if (!out || out.type !== 'image/webp') {
      // Safari antigo não escreve WebP: JPEG sobre branco (o JPEG não tem transparência).
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, hgt);
      out = await encode('image/jpeg', 0.86);
    }
    bmp.close?.();
    return out && out.size < blob.size ? out : blob;
  } catch {
    return blob;
  }
}

/**
 * Banco importado: guarda as imagens embutidas no IndexedDB e troca o src por
 * `idb:<chave>`. Sem IndexedDB, deixa-as embutidas (já reduzidas).
 * @returns {Promise<number>} quantas imagens foram guardadas
 */
export async function storeEmbedded(questions) {
  let n = 0;
  for (const q of questions) {
    const src = q.image?.src;
    if (!isEmbedded(src)) continue;
    const blob = await shrink(await toBlob(src));
    try {
      const key = await keyOf(blob);
      await putBlob(key, blob);
      q.image.src = `idb:${key}`;
    } catch {
      q.image.src = await toDataURL(blob);
    }
    n++;
  }
  return n;
}

/** Cópia de segurança: as imagens dos bancos importados voltam a ir dentro do ficheiro. */
export async function embedForExport(banks) {
  for (const b of banks || []) {
    for (const q of b.questions || []) {
      const src = q.image?.src;
      if (typeof src !== 'string' || !src.startsWith('idb:')) continue;
      try {
        const blob = await getBlob(src.slice(4));
        if (blob) q.image.src = await toDataURL(blob);
      } catch { /* fica a referência; a imagem não viaja */ }
    }
  }
  return banks;
}

/** Apaga as imagens que nenhum banco importado usa (depois de apagar um banco). */
export async function prune(banks) {
  const keep = new Set();
  for (const b of banks || []) for (const q of b.questions || []) if (q.image?.src?.startsWith?.('idb:')) keep.add(q.image.src.slice(4));
  try {
    const keys = await run('readonly', (st) => st.getAllKeys());
    await Promise.all((keys || []).filter((k) => !keep.has(k)).map((k) => run('readwrite', (st) => st.delete(k))));
  } catch { /* nada a limpar */ }
}

/** «Apagar tudo»: a base de dados das imagens vai com o resto. */
export function wipeImages() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(DB);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch { resolve(); }
  });
}

const urls = new Map();
export async function resolveSrc(src) {
  if (!src.startsWith('idb:')) return src;
  if (urls.has(src)) return urls.get(src);
  const blob = await getBlob(src.slice(4));
  if (!blob) throw new Error('imagem em falta');
  const url = URL.createObjectURL(blob);
  urls.set(src, url);
  return url;
}

/* ---------- na questão ---------- */
/** A figura da questão: carrega, abre em tamanho grande ao tocar, avisa se falhar. */
export function questionFigure(image) {
  if (!image) return null;
  if (!image.src) {
    return notice(image, 'Imagem por acrescentar',
      `Esta questão usa uma imagem que ainda não foi recortada${image.pending ? ` (${image.pending})` : ''}.`);
  }
  const img = h('img', { alt: image.alt || '', loading: 'lazy', decoding: 'async' });
  const zoom = h('button', { type: 'button', class: 'q-figure-zoom', 'aria-label': `Ampliar a imagem${image.alt ? `: ${image.alt}` : ''}` },
    img, h('span', { class: 'zoom-hint', 'aria-hidden': 'true' }, icon('arrows-out')));
  const fig = h('figure', { class: 'q-figure' }, zoom, image.caption ? h('figcaption', null, image.caption) : null);
  const fail = () => fig.replaceWith(notice(image, 'Não foi possível mostrar a imagem', image.alt || ''));
  img.addEventListener('error', fail, { once: true });
  if (image.src.startsWith('idb:')) resolveSrc(image.src).then((u) => { img.src = u; }).catch(fail);
  else img.src = image.src;
  zoom.addEventListener('click', () => {
    if (!img.currentSrc && !img.src) return;
    sheet({
      title: image.caption || 'Imagem', wide: true,
      body: h('figure', { class: 'zoom-figure' }, h('img', { src: img.currentSrc || img.src, alt: image.alt || '' }),
        image.alt ? h('figcaption', null, image.alt) : null),
    });
  });
  return fig;
}

function notice(image, title, text) {
  return h('figure', { class: 'q-figure is-missing' },
    h('div', { class: 'q-figure-missing' }, icon('image-broken'),
      h('div', null, h('b', null, title), text ? h('span', null, text) : null)));
}
