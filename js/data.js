// Carregamento das disciplinas, taxonomias e questões.
import * as store from './store.js';

let catalog = null;
let catalogP = null;
const subjects = new Map();   // id -> { ...meta, taxonomy, questions, byId, labels }
const loading = new Map();

export const FORMATS = {
  single: 'Escolha múltipla',
  multi: 'Várias corretas',
  cloze: 'Completar frases',
  open: 'Resposta curta',
  order: 'Ordenar',
  case: 'Caso clínico',
};

export function formatOf(q) {
  if (q.type === 'choice') return q.choices.filter((c) => c.correct).length > 1 ? 'multi' : 'single';
  return q.type;
}

async function getJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} respondeu ${res.status}`);
  return res.json();
}

export async function loadCatalog() {
  // Um só pedido, mesmo que várias partes da página peçam o catálogo ao mesmo tempo.
  if (!catalog) {
    catalogP ??= getJSON('data/subjects.json').finally(() => { catalogP = null; });
    catalog = await catalogP;
  }
  const local = store.imports().map((b) => ({
    id: b.id, name: b.name, prefix: b.prefix, icon: 'folder-open', color: '#5E5E63',
    count: b.questions.length, presets: [], local: true,
  }));
  return [...catalog.subjects, ...local];
}

/** Estrutura do curso (anos, semestres e unidades curriculares), de subjects.json. */
export async function loadCurriculum() {
  await loadCatalog();
  return catalog.curriculum || { years: [] };
}

/* Taxonomias em cache (pequenas; o início só precisa delas, não das questões). */
const taxonomies = new Map();
export function loadTaxonomy(id) {
  if (!taxonomies.has(id)) {
    taxonomies.set(id, getJSON(`data/${id}/taxonomy.json`).catch((err) => { taxonomies.delete(id); throw err; }));
  }
  return taxonomies.get(id);
}

/**
 * Disciplinas sem as questões, para o início: só o catálogo (com `count`) e a
 * taxonomia das que têm questões. Evita descarregar todos os bancos (mais de
 * 1 MB) para mostrar a página inicial. Os bancos importados, que estão no
 * browser, vêm completos. Cada uma traz `nQ` (n.º de questões) e `topicsN`.
 */
export async function loadLite() {
  const list = await loadCatalog();
  return Promise.all(list.map(async (meta) => {
    if (meta.local) {
      const full = await loadSubject(meta.id);
      return { ...full, nQ: full.questions.length, topicsN: topicCount(full.taxonomy) };
    }
    // `topics` vem no catálogo (o validador escreve-o); só sem ele se lê a taxonomia.
    let topicsN = Number.isInteger(meta.topics) ? meta.topics : 0;
    if (meta.count && !Number.isInteger(meta.topics)) { try { topicsN = topicCount(await loadTaxonomy(meta.id)); } catch { /* sem taxonomia, sem contagem */ } }
    return { ...meta, nQ: meta.count || 0, topicsN, lite: true };
  }));
}
const topicCount = (tx) => tx?.facets?.find((f) => f.id === 'topic')?.values.length || 0;

export async function subjectMeta(id) {
  return (await loadCatalog()).find((s) => s.id === id) || null;
}

function index(meta, taxonomy, questions) {
  const labels = {};
  const facetLabels = {};
  for (const f of taxonomy.facets || []) {
    facetLabels[f.id] = f.label;
    const walk = (nodes, parent) => nodes.forEach((n) => { labels[`${f.id}:${n.id}`] = { label: n.label, parent }; walk(n.children || [], n.id); });
    walk(f.values || [], null);
  }
  const byId = new Map(questions.map((q) => [q.id, q]));
  return { ...meta, taxonomy, questions, byId, labels, facetLabels };
}

export async function loadSubject(id) {
  if (subjects.has(id)) return subjects.get(id);
  if (loading.has(id)) return loading.get(id);
  const p = (async () => {
    const meta = await subjectMeta(id);
    if (!meta) throw Object.assign(new Error('Esta disciplina não existe. O endereço pode estar incompleto ou ser de uma versão antiga.'), { notFound: true });
    let taxonomy, questions;
    if (meta.local) {
      const bank = store.imports().find((b) => b.id === id);
      taxonomy = bank.taxonomy; questions = bank.questions;
    } else {
      const [tx, ...shards] = await Promise.all([
        loadTaxonomy(id),
        ...meta.shards.map((s) => getJSON(`data/${id}/${s}`)),
      ]);
      taxonomy = tx; questions = shards.flatMap((s) => s.questions);
      // Só as disciplinas com dois ou mais exames têm repeats.json (gerado pelo validador).
      if (meta.shards.length && examSources(tx).length >= 2) {
        markRepeats(questions, examSources(tx), await getJSON(`data/${id}/repeats.json`).catch(() => null));
      }
    }
    const subj = index(meta, taxonomy, questions);
    subjects.set(id, subj);
    return subj;
  })();
  loading.set(id, p);
  try { return await p; } finally { loading.delete(id); }
}

/* ---------- questões que voltaram a sair em exames ---------- */
export function examSources(taxonomy) {
  return (taxonomy?.facets?.find((f) => f.id === 'source')?.values || []).map((v) => v.id).filter((v) => v.startsWith('exame'));
}

/**
 * Marca as questões que saíram em mais de um exame: `q._rep = { n, sources,
 * main }`, com `n` exames diferentes, a lista das origens (mais antiga
 * primeiro) e `main` na do exame mais recente, a que fica quando se quer
 * uma só por grupo.
 */
function markRepeats(questions, sources, file) {
  if (!Array.isArray(file?.groups)) return;
  const order = new Map(sources.map((s, i) => [s, i]));
  const byId = new Map(questions.map((q) => [q.id, q]));
  const srcOf = (q) => (q.tags?.source || []).find((s) => order.has(s));
  for (const g of file.groups) {
    const qs = g.map((id) => byId.get(id)).filter((q) => q && srcOf(q));
    const list = [...new Set(qs.map(srcOf))].sort((a, b) => order.get(a) - order.get(b));
    if (list.length < 2) continue;
    const main = qs.reduce((best, q) => (order.get(srcOf(q)) > order.get(srcOf(best)) ? q : best));
    for (const q of qs) q._rep = { n: list.length, sources: list, main: q === main };
  }
}

export async function loadAll() {
  const list = await loadCatalog();
  return Promise.all(list.map((s) => loadSubject(s.id)));
}

export const isLoaded = (id) => subjects.has(id);
/** Se a disciplina da questão já está carregada, diz se a questão ainda existe; senão, presume que sim. */
export function mayExist(qid) {
  const prefix = qid.split('-')[0];
  for (const s of subjects.values()) if (s.prefix === prefix) return s.byId.has(qid);
  return true;
}
export function forget(id) { subjects.delete(id); }
export function resetCatalog() { catalog = null; for (const [id, s] of subjects) if (s.local) subjects.delete(id); }

/** Encontra a disciplina de uma questão pelo prefixo do ID (he-0001 -> he). */
export async function subjectOfQuestion(qid) {
  const prefix = qid.split('-')[0];
  return (await loadCatalog()).find((s) => s.prefix === prefix) || null;
}

export async function questionsByIds(ids) {
  const prefixes = [...new Set(ids.map((i) => i.split('-')[0]))];
  const list = await loadCatalog();
  const subs = await Promise.all(prefixes.map((p) => list.find((s) => s.prefix === p)).filter(Boolean).map((s) => loadSubject(s.id)));
  const map = new Map();
  for (const s of subs) for (const id of ids) { const q = s.byId.get(id); if (q) map.set(id, { q, subject: s }); }
  return map;
}

export function label(subject, facet, value) {
  return subject.labels[`${facet}:${value}`]?.label || value;
}

/** "Sistema endócrino, Tiroide" para um tópico hierárquico. */
export function topicPath(subject, value) {
  const node = subject.labels[`topic:${value}`];
  if (!node) return value;
  if (!node.parent) return node.label;
  return `${label(subject, 'topic', node.parent)}, ${node.label}`;
}
