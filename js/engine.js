// Filtros, sorteio de questões, sessões e correção.
import * as store from './store.js';
import { formatOf } from './data.js';
import { gradeOpen } from './match.js';
import { plain } from './md.js';

/* ---------- aleatoriedade reprodutível ---------- */
export function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6D2B79F5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function newSeed() { return Math.floor(Math.random() * 2 ** 31); }

/* ---------- filtros ---------- */
// filters = { topic:[], area:[], source:[], format:[], status:'all'|'new'|'due'|'wrong'|'starred', repeat: 0, q:'' }
// repeat: só as questões que saíram em pelo menos esse n.º de exames (uma por grupo).
export const EMPTY_FILTERS = { topic: [], area: [], source: [], format: [], status: 'all', repeat: 0, q: '' };

// Um tópico selecionado inclui os seus subtópicos. "sistema=" escolhe só as questões
// marcadas no próprio sistema, sem subtópico (aparece como "Outras" na árvore).
function topicMatch(qTopics, selected) {
  return selected.some((s) => (s.endsWith('=')
    ? qTopics.includes(s.slice(0, -1))
    : qTopics.some((t) => t === s || t.startsWith(`${s}/`))));
}

export function searchText(q) {
  if (q._search) return q._search;
  const parts = [q.prompt, q.case, q.explanation, ...(q.choices || []).map((c) => c.text), ...(q.sentences || []).map((s) => `${s.text} ${s.answer}`), ...(q.answers || []), ...(q.items || [])];
  return (q._search = plain(parts.filter(Boolean).join(' ')).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, ''));
}
export function normQuery(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim(); }

export function matches(q, f) {
  const tags = q.tags || {};
  if (f.topic?.length && !topicMatch(tags.topic || [], f.topic)) return false;
  for (const facet of ['area', 'source']) {
    if (f[facet]?.length && !(tags[facet] || []).some((v) => f[facet].includes(v))) return false;
  }
  if (f.format?.length) {
    const fm = formatOf(q);
    const ok = f.format.some((x) => (x === 'case' ? !!q.case : x === fm));
    if (!ok) return false;
  }
  if (f.status && f.status !== 'all') {
    if (f.status === 'starred' && !store.isStarred(q.id)) return false;
    if (f.status === 'new' && store.statusOf(q.id) !== 'new') return false;
    if (f.status === 'wrong' && store.statusOf(q.id) !== 'wrong') return false;
    if (f.status === 'due' && !isDue(q.id)) return false;
  }
  if (f.repeat >= 2 && !(q._rep && q._rep.main && q._rep.n >= f.repeat)) return false;
  if (f.q) {
    const terms = normQuery(f.q).split(/\s+/).filter(Boolean);
    const hay = searchText(q);
    if (!terms.every((t) => hay.includes(t))) return false;
  }
  return true;
}
export function filterQuestions(questions, f) { return questions.filter((q) => matches(q, f)); }

/* ---------- filtros no URL (para partilhar) ---------- */
const URLKEYS = { topic: 't', area: 'a', source: 'o', format: 'f' };
export function filtersToParams(f, params = new URLSearchParams()) {
  for (const [k, p] of Object.entries(URLKEYS)) if (f[k]?.length) params.set(p, f[k].join(','));
  if (f.status && f.status !== 'all') params.set('e', f.status);
  if (f.repeat >= 2) params.set('r', f.repeat);
  if (f.q) params.set('q', f.q);
  return params;
}
export function filtersFromParams(params) {
  const f = structuredClone(EMPTY_FILTERS);
  for (const [k, p] of Object.entries(URLKEYS)) if (params.get(p)) f[k] = params.get(p).split(',').filter(Boolean);
  if (params.get('e')) f.status = params.get('e');
  if (+params.get('r') >= 2) f.repeat = Math.round(+params.get('r'));
  if (params.get('q')) f.q = params.get('q');
  return f;
}

/* ---------- sessões ---------- */
export function createSession({ subject, title, ids, config }) {
  const id = `s${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
  const s = {
    id, v: 2, subject: subject || null, title, created: Date.now(), updated: Date.now(),
    seed: config.seed ?? newSeed(), config, ids, cur: 0, answers: {}, results: {}, elapsed: 0, finished: 0,
  };
  store.saveSession(s);
  return s;
}

export function pickIds(pool, n, seed) {
  return canonicalOrder(shuffle(pool.map((q) => q.id), prng(seed)).slice(0, n), seed);
}

const ID = /^([a-z]{1,8})-(\d{1,6})$/;
/* Ordem estável de um conjunto de IDs: ordenados e baralhados pela semente.
   Os testes novos nascem já nesta ordem (pickIds), por isso a ligação só
   precisa do conjunto e da semente. */
export function compareIds(a, b) {
  const ma = ID.exec(a), mb = ID.exec(b);
  if (ma && mb) return ma[1] === mb[1] ? +ma[2] - +mb[2] : (ma[1] < mb[1] ? -1 : 1);
  return a < b ? -1 : a > b ? 1 : 0;
}
export function canonicalOrder(ids, seed) {
  return shuffle([...ids].sort(compareIds), prng(hash(`${seed}:ordem`)));
}


/* ---------- apresentação estável por questão ---------- */
export function choiceOrder(q, seed) {
  const idx = q.choices.map((_, i) => i);
  return q.shuffle === false ? idx : shuffle(idx, prng(hash(`${seed}:${q.id}`)));
}
export function clozeBank(q, seed) {
  const words = [...new Set([...q.sentences.map((s) => s.answer), ...(q.decoys || [])])];
  return shuffle(words, prng(hash(`${seed}:${q.id}:bank`)));
}
export function orderStart(q, seed) {
  const idx = q.items.map((_, i) => i);
  let out = shuffle(idx, prng(hash(`${seed}:${q.id}:order`)));
  if (out.every((v, i) => v === i)) out = [...out.slice(1), out[0]];
  return out;
}

/* ---------- correção ---------- */
// Formatos das respostas:
//  choice: [índices originais escolhidos]
//  cloze:  [palavra escolhida por frase | null]
//  open:   { text, override?: true }
//  order:  [índices originais pela ordem do utilizador]
export function isAnswered(q, a) {
  if (a == null) return false;
  if (q.type === 'choice') return Array.isArray(a) && a.length > 0;
  if (q.type === 'cloze') return Array.isArray(a) && a.some((x) => x);
  if (q.type === 'open') return !!(a.text && a.text.trim());
  if (q.type === 'order') return Array.isArray(a) && a.length === q.items.length;
  return false;
}

export function grade(q, a) {
  if (!isAnswered(q, a)) return { score: 0, correct: false, detail: { unanswered: true } };
  if (q.type === 'choice') {
    const right = new Set(q.choices.map((c, i) => (c.correct ? i : -1)).filter((i) => i >= 0));
    const chosen = new Set(a);
    const hits = [...chosen].filter((i) => right.has(i)).length;
    const misses = chosen.size - hits;
    const exact = hits === right.size && misses === 0;
    if (right.size > 1) {
      // Várias corretas: cada opção certa escolhida vale 1 ponto e cada errada
      // escolhida tira 1, nunca abaixo de 0 (2 certas e 1 errada = 1 ponto).
      const points = Math.max(0, hits - misses);
      return { score: points / right.size, correct: exact, detail: { points, max: right.size, hits, misses } };
    }
    return { score: exact ? 1 : 0, correct: exact, detail: {} };
  }
  if (q.type === 'cloze') {
    const ok = q.sentences.map((s, i) => !!a[i] && a[i] === s.answer);
    const score = ok.filter(Boolean).length / ok.length;
    return { score, correct: score === 1, detail: { ok } };
  }
  if (q.type === 'open') {
    const g = gradeOpen(a.text, q.answers, q.reject || []);
    const correct = a.override || g.result === 'exact' || g.result === 'fuzzy';
    return { score: correct ? 1 : 0, correct, detail: { ...g, override: !!a.override } };
  }
  if (q.type === 'order') {
    const ok = a.map((v, i) => v === i);
    const score = ok.filter(Boolean).length / ok.length;
    return { score, correct: score === 1, detail: { ok } };
  }
  return { score: 0, correct: false, detail: {} };
}

/** Corrige uma questão numa sessão e regista a tentativa (uma vez por questão e sessão). */
export function commit(session, q) {
  const r = grade(q, session.answers[q.id]);
  const had = session.results[q.id];
  session.results[q.id] = r;
  if (!r.detail.unanswered) {
    if (!had || had.detail?.unanswered) store.addAttempt(q.id, r.score);
  }
  return r;
}

export function sessionScore(s) {
  const vals = s.ids.map((id) => s.results[id]).filter(Boolean);
  const correct = vals.filter((r) => r.correct).length;
  const answered = vals.filter((r) => !r.detail?.unanswered).length;
  return { correct, answered, total: s.ids.length, wrong: answered - correct };
}

/**
 * Pontos de uma questão: cada elemento certo vale 1 ponto. Escolha simples e
 * resposta curta valem 1; várias corretas valem o número de opções corretas
 * (com desconto das erradas); completar frases, uma por frase; ordenar, uma
 * por item no lugar certo.
 */
export function pointsOf(q, r) {
  const max = q.type === 'choice' ? Math.max(1, q.choices.filter((c) => c.correct).length)
    : q.type === 'cloze' ? q.sentences.length
    : q.type === 'order' ? q.items.length : 1;
  if (!r || r.detail?.unanswered) return { points: 0, max };
  if (r.detail?.points != null) return { points: r.detail.points, max };
  return { points: Math.round((r.score || 0) * max * 100) / 100, max };
}

/* ---------- estatística agregada ---------- */
export function subjectProgress(subject) {
  const stats = store.questionStats();
  let seen = 0, mastered = 0, attempts = 0, ok = 0;
  for (const q of subject.questions) {
    const s = stats.get(q.id);
    if (!s) continue;
    seen++; attempts += s.n; ok += s.ok;
    if (s.lastScore >= 1) mastered++;
  }
  return { total: subject.questions.length, seen, mastered, attempts, accuracy: attempts ? ok / attempts : null };
}

/**
 * Progresso sem carregar as questões: conta as tentativas guardadas pelos IDs
 * com o prefixo da disciplina (os IDs são «prefixo-0000»). `s.nQ` é o total.
 */
export function liteProgress(s) {
  const pre = `${s.prefix}-`;
  let seen = 0, attempts = 0, ok = 0;
  for (const [id, st] of store.questionStats()) {
    if (!id.startsWith(pre)) continue;
    seen++; attempts += st.n; ok += st.ok;
  }
  return { total: s.nQ, seen: Math.min(seen, s.nQ), attempts, accuracy: attempts ? ok / attempts : null };
}

/** IDs que se erraram na última tentativa, só das disciplinas dadas (pelo prefixo). */
export function wrongIdsFor(subjects) {
  const prefixes = new Set(subjects.map((s) => s.prefix));
  const out = [];
  for (const [id, st] of store.questionStats()) if (st.lastScore < 1 && prefixes.has(id.split('-')[0])) out.push(id);
  return out;
}

export function streakDays() {
  const days = new Set(store.allAttempts().map((a) => new Date(a[1] * 1000).toDateString()));
  let n = 0; const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- revisão espaçada («Rever hoje») ---------- */
/* Caixas de Leitner pelas tentativas já guardadas: uma errada volta no dia
   seguinte; certa uma vez (em dias diferentes) volta em 3 dias, duas em 7,
   três em 21 e daí em diante em 60. Não guarda nada de novo. */
export const REVIEW_DAYS = [1, 3, 7, 21, 60];
export const today = () => store.dayOf(Date.now() / 1000);
export function dueDay(st) {
  return store.dayOf(st.last) + REVIEW_DAYS[Math.min(st.lastScore < 1 ? 0 : st.streak, REVIEW_DAYS.length - 1)];
}
export function isDue(id, day = today()) {
  const st = store.questionStats().get(id);
  return !!st && dueDay(st) <= day;
}
/**
 * Questões para rever até ao dia dado (hoje, por defeito), das mais atrasadas
 * para as menos; nos mesmos dias, primeiro as erradas. `keep(id)` escolhe as
 * disciplinas (pelo prefixo, sem carregar as questões).
 */
export function dueIds(keep = () => true, day = today()) {
  const out = [];
  for (const [id, st] of store.questionStats()) {
    if (!keep(id)) continue;
    const d = dueDay(st);
    if (d <= day) out.push([id, d, st.lastScore >= 1 ? 1 : 0]);
  }
  return out.sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
}
/** Quantas ficam para rever em cada um dos próximos `n` dias (o dia 0 inclui as atrasadas). */
export function dueForecast(keep = () => true, n = 7) {
  const t = today();
  const out = Array(n).fill(0);
  for (const [id, st] of store.questionStats()) {
    if (!keep(id)) continue;
    const i = Math.max(0, dueDay(st) - t);
    if (i < n) out[i]++;
  }
  return out;
}
export const byPrefix = (subjects) => {
  const set = new Set(subjects.map((s) => s.prefix));
  return (id) => set.has(id.split('-')[0]);
};

/* ---------- pontos fracos ---------- */
/**
 * Tópicos com mais erros na última tentativa de cada questão, ao nível em que
 * as questões estão etiquetadas (subtópico ou tópico). Só conta tópicos com
 * pelo menos `min` questões respondidas e algum erro. Do mais fraco para o
 * menos fraco.
 */
export function weakTopics(subject, { min = 4, limit = 3 } = {}) {
  const stats = store.questionStats();
  const by = new Map();
  for (const q of subject.questions) {
    const st = stats.get(q.id);
    if (!st) continue;
    for (const t of q.tags?.topic || []) {
      const e = by.get(t) || { id: t, n: 0, right: 0 };
      e.n++; if (st.lastScore >= 1) e.right++;
      by.set(t, e);
    }
  }
  return [...by.values()]
    .filter((e) => e.n >= min && e.right < e.n)
    .sort((a, b) => a.right / a.n - b.right / b.n || b.n - a.n)
    .slice(0, limit);
}
/**
 * Questões para treinar uns tópicos: primeiro as erradas e as novas, depois
 * as outras, até `n`, pela ordem canónica da semente.
 */
export function weakPick(subject, topicIds, n = 20, seed = newSeed()) {
  const pool = filterQuestions(subject.questions, { ...EMPTY_FILTERS, topic: topicIds });
  const rng = prng(seed);
  const first = shuffle(pool.filter((q) => store.statusOf(q.id) !== 'right'), rng);
  const rest = shuffle(pool.filter((q) => store.statusOf(q.id) === 'right'), rng);
  return canonicalOrder([...first, ...rest].slice(0, n).map((q) => q.id), seed);
}
