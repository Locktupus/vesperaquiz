// Compatibilidade com a versão anterior do site:
//  - converte bancos no formato antigo (letras A-E) para o formato novo;
//  - importa ficheiros escolhidos pelo utilizador (formato antigo ou novo);
//  - recupera o progresso guardado pela versão antiga neste browser.
import * as store from './store.js';
import { prng, shuffle } from './engine.js';
import { loadCatalog } from './data.js';

const TYPES = new Set(['choice', 'cloze', 'open', 'order']);

function slug(s) {
  return String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'geral';
}
const clean = (s) => (typeof s === 'string' && s.trim() ? s.trim() : null);

async function freePrefix() {
  const used = new Set((await loadCatalog()).map((s) => s.prefix));
  for (const a of 'ijklmnopqrstuvwxyz') for (const b of 'abcdefghijklmnopqrstuvwxyz') if (!used.has(a + b)) return a + b;
  throw new Error('Demasiados bancos importados.');
}

/** Formato antigo: { meta, questions: [{ question, options: [{letter, text}], correct, distractors, ... }] } */
export function isV1(bank) {
  return Array.isArray(bank?.questions) && bank.questions.some((q) => Array.isArray(q.options) && typeof q.correct === 'string');
}

function convertV1Question(q, id, sourceId) {
  const dmap = Object.fromEntries((q.distractors || []).filter((d) => d && d.letter).map((d) => [d.letter, d]));
  const choices = (q.options || []).map((o) => {
    const c = { text: String(o.text ?? '').trim(), correct: o.letter === q.correct };
    let why = clean(dmap[o.letter]?.text);
    if (why && /^op[çc][ãa]o corre(c)?ta\.?$/i.test(why)) why = null;
    if (why) c.why = why;
    return c;
  });
  const topic = clean(q.level) && !/^L\d$/.test(q.level) ? q.level : clean(q.domain) || 'Geral';
  const out = { id, type: 'choice', tags: { topic: [slug(topic)], source: [sourceId] }, prompt: String(q.question ?? '').trim(), choices };
  if (clean(q.vignette)) out.case = q.vignette.trim();
  if (Array.isArray(q.labTable) && q.labTable.length) out.labs = q.labTable;
  if (choices.some((c) => /(anteriores|\b[A-E] e [A-E]\b|op[çc][õo]es [A-E])/i.test(c.text))) out.shuffle = false;
  out.explanation = clean(q.explanation) || '';
  if (clean(q.logic)) out.reasoning = q.logic.trim();
  const ref = clean(q.source);
  if (ref && ref !== 'Source not specified') out.ref = ref;
  return { q: out, topicLabel: topic };
}

function validV2(q) {
  if (!q || !TYPES.has(q.type) || !clean(q.prompt)) return false;
  if (q.type === 'choice') return Array.isArray(q.choices) && q.choices.length >= 2 && q.choices.some((c) => c.correct === true);
  if (q.type === 'cloze') return Array.isArray(q.sentences) && q.sentences.length >= 1 && q.sentences.every((s) => s && s.text && s.answer);
  if (q.type === 'open') return Array.isArray(q.answers) && q.answers.length >= 1;
  if (q.type === 'order') return Array.isArray(q.items) && q.items.length >= 2;
  return false;
}

/**
 * Converte o conteúdo de um ficheiro num banco local.
 * @returns {Promise<{bank, skipped, idMap}>}
 */
export async function buildImport(json, fallbackName) {
  const prefix = await freePrefix();
  const id = `import-${prefix}`;
  const name = clean(json?.meta?.title) || clean(json?.title) || fallbackName || 'Banco importado';
  const sourceId = 'importado';
  const topics = new Map();
  const questions = [];
  const idMap = [];
  let skipped = 0, n = 0;
  const nextId = () => `${prefix}-${String(++n).padStart(4, '0')}`;

  if (!Array.isArray(json?.questions) || !json.questions.length) throw new Error('O ficheiro não tem uma lista "questions".');

  if (isV1(json)) {
    json.questions.forEach((q) => {
      if (!Array.isArray(q.options) || !q.options.some((o) => o.letter === q.correct)) { skipped++; idMap.push(null); return; }
      const qid = nextId();
      const { q: out, topicLabel } = convertV1Question(q, qid, sourceId);
      topics.set(slug(topicLabel), topicLabel);
      questions.push(out); idMap.push(qid);
    });
  } else {
    for (const q of json.questions) {
      if (!validV2(q)) { skipped++; continue; }
      const out = structuredClone(q);
      out.id = nextId();
      out.tags = out.tags && typeof out.tags === 'object' ? out.tags : {};
      if (!out.tags.topic?.length) out.tags.topic = ['geral'];
      out.tags.source = [sourceId];
      for (const t of out.tags.topic) topics.set(t, t.split('/').pop().replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()));
      delete out.tags.area;
      out.explanation = out.explanation || '';
      questions.push(out);
    }
  }
  if (!questions.length) throw new Error('Nenhuma questão válida no ficheiro.');

  const roots = new Map();
  for (const [tid, lab] of topics) {
    const [root, sub] = tid.split('/');
    if (!roots.has(root)) roots.set(root, { id: root, label: sub ? root.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : lab, children: [] });
    if (sub) roots.get(root).children.push({ id: tid, label: lab });
  }
  const taxonomy = {
    facets: [
      { id: 'topic', label: 'Tópicos', values: [...roots.values()].map((r) => (r.children.length ? r : { id: r.id, label: r.label })) },
      { id: 'source', label: 'Origem', values: [{ id: sourceId, label: 'Ficheiro importado' }] },
    ],
  };
  return { bank: { id, name, prefix, imported: Date.now(), taxonomy, questions }, skipped, idMap };
}

/* ---------- progresso da versão antiga ---------- */
// A versão antiga guardava, por banco, a semente do baralhamento e as letras escolhidas
// pela ordem apresentada. Repetimos exatamente o mesmo baralhamento para saber que
// questão e que opção correspondem a cada resposta.
export function replay(saved, rows) {
  if (!saved || !Array.isArray(saved.answers) || saved.seed == null) return [];
  const rng = prng(saved.seed >>> 0);
  const order = shuffle(rows.map((_, i) => i), rng);
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const skip = new Set(saved.unclassifiable || []);
  const out = [];
  order.forEach((orig, pos) => {
    const [id, nOpts, ci] = rows[orig];
    const sh = shuffle([...Array(nOpts).keys()], rng);
    const shown = letters[sh.indexOf(ci)];
    const ans = saved.answers[pos];
    if (!id || ans == null || skip.has(pos)) return;
    out.push([id, ans === shown ? 1 : 0]);
  });
  return out;
}

export async function migrateOldProgress() {
  if (store.migrated()) return null;
  let keys;
  try { keys = Object.keys(localStorage).filter((k) => k.startsWith('mq_progress_') || k === 'mq_imported_bank'); }
  catch { return null; }
  if (!keys.length) { store.setMigrated({ at: Date.now(), answers: 0 }); return null; }

  let answers = 0, importedName = null;
  const when = Date.now() - 60_000;
  try {
    const res = await fetch('data/legacy-map.json', { cache: 'no-cache' });
    const map = res.ok ? (await res.json()).banks : {};
    for (const [file, rows] of Object.entries(map)) {
      const raw = localStorage.getItem(`mq_progress_${file}`);
      if (!raw) continue;
      for (const [id, score] of replay(JSON.parse(raw), rows)) { store.addAttempt(id, score, when); answers++; }
    }
    const rawBank = localStorage.getItem('mq_imported_bank');
    if (rawBank) {
      const json = JSON.parse(rawBank);
      const { bank, idMap } = await buildImport(json, 'Banco importado');
      store.saveImport(bank);
      importedName = bank.name;
      const prog = localStorage.getItem('mq_progress_local');
      if (prog && isV1(json)) {
        const rows = json.questions.map((q, i) => [idMap[i], (q.options || []).length, (q.options || []).findIndex((o) => o.letter === q.correct)]);
        for (const [id, score] of replay(JSON.parse(prog), rows)) { store.addAttempt(id, score, when); answers++; }
      }
    }
  } catch (e) {
    console.warn('Não foi possível recuperar todo o progresso antigo', e);
  }
  store.setMigrated({ at: Date.now(), answers, importedName });
  return { answers, importedName };
}
