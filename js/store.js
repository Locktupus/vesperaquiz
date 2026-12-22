// Tudo o que é do utilizador fica no localStorage deste browser.
// O formato está pensado para sincronização futura com contas: tentativas com
// data, IDs estáveis e fusão sem perdas (união) ao importar.

const K = {
  attempts: 'vq2.attempts', stars: 'vq2.stars', sessions: 'vq2.sessions', presets: 'vq2.presets',
  settings: 'vq2.settings', imports: 'vq2.imports', migrated: 'vq2.migrated',
};
const MAX_FINISHED = 40;

let storageOk = true;
function read(key, fallback) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; }
  catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); storageOk = true; return true; }
  catch { storageOk = false; return false; }
}
export function storageWorks() {
  try { localStorage.setItem('vq2.probe', '1'); localStorage.removeItem('vq2.probe'); return storageOk; }
  catch { return false; }
}

/* ---------- tentativas: [id, segundos desde 1970, pontuação 0..1] ---------- */
let attemptsCache = null, statsCache = null;
function attempts() { return attemptsCache ??= read(K.attempts, []); }
function invalidate() { statsCache = null; }

export function addAttempt(qid, score, when = Date.now()) {
  const list = attempts();
  list.push([qid, Math.round(when / 1000), Math.round(score * 1000) / 1000]);
  write(K.attempts, list); invalidate();
}
export function allAttempts() { return attempts(); }
/** Tira a tentativa mais recente de uma questão (repor a questão num teste) e devolve-a, para a poder voltar a pôr. */
export function removeLastAttempt(qid) {
  const list = attempts();
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i][0] !== qid) continue;
    const [gone] = list.splice(i, 1);
    write(K.attempts, list); invalidate();
    return gone;
  }
  return null;
}
/** Volta a pôr uma tentativa tirada por `removeLastAttempt` (Desfazer). */
export function restoreAttempt(entry) {
  if (!entry) return;
  const list = attempts();
  list.push(entry);
  list.sort((a, b) => a[1] - b[1]);
  write(K.attempts, list); invalidate();
}
/** Corrige a pontuação da tentativa mais recente (ex.: "a minha resposta também está certa"). */
export function amendLastAttempt(qid, score) {
  const list = attempts();
  for (let i = list.length - 1; i >= 0; i--) if (list[i][0] === qid) { list[i][2] = score; break; }
  write(K.attempts, list); invalidate();
}

/** Dia do calendário local de um instante (segundos), como número inteiro. */
export function dayOf(ts) {
  const d = new Date(ts * 1000);
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
}

/**
 * Estatística por questão: n.º de tentativas, certas, o resultado da última e
 * `streak`, quantas vezes seguidas acertou em dias diferentes (para a revisão
 * espaçada: duas certas no mesmo dia contam como uma).
 */
export function questionStats() {
  if (statsCache) return statsCache;
  const m = new Map();
  for (const [id, ts, score] of attempts()) {
    const s = m.get(id) || { n: 0, ok: 0, last: 0, lastScore: 0, streak: 0, streakDay: null };
    s.n++; if (score >= 1) s.ok++;
    if (ts >= s.last) {
      s.last = ts; s.lastScore = score;
      if (score < 1) { s.streak = 0; s.streakDay = null; }
      else if (dayOf(ts) !== s.streakDay) { s.streak++; s.streakDay = dayOf(ts); }
    }
    m.set(id, s);
  }
  return (statsCache = m);
}
export function statusOf(qid) {
  const s = questionStats().get(qid);
  if (!s) return 'new';
  return s.lastScore >= 1 ? 'right' : 'wrong';
}

/* ---------- marcadas ---------- */
let starsCache = null;
function stars() { return starsCache ??= new Set(read(K.stars, [])); }
export function isStarred(id) { return stars().has(id); }
export function toggleStar(id) {
  const s = stars();
  s.has(id) ? s.delete(id) : s.add(id);
  write(K.stars, [...s]);
  return s.has(id);
}
export function starredIds() { return [...stars()]; }

/* ---------- sessões (testes) ---------- */
// Os testes leem-se do localStorage uma vez e ficam em memória (gravar a cada
// resposta não volta a ler tudo). Outro separador que grave invalida a cópia.
let sessionsCache = null;
function sessions() { return sessionsCache ??= read(K.sessions, {}); }
addEventListener('storage', (e) => {
  if (e.key === K.sessions || e.key === null) sessionsCache = null;
  if (e.key === K.attempts || e.key === null) { attemptsCache = null; invalidate(); }
  if (e.key === K.stars || e.key === null) starsCache = null;
});
export function getSession(id) { const x = sessions()[id]; return x ? structuredClone(x) : null; }
export function saveSession(s) {
  const all = sessions();
  s.updated = Date.now();
  all[s.id] = s;
  const finished = Object.values(all).filter((x) => x.finished).sort((a, b) => b.finished - a.finished);
  for (const old of finished.slice(MAX_FINISHED)) delete all[old.id];
  write(K.sessions, all);
}
export function deleteSession(id) { const all = sessions(); delete all[id]; write(K.sessions, all); }
export function activeSessions() {
  return Object.values(sessions()).filter((s) => !s.finished).sort((a, b) => b.updated - a.updated);
}
export function finishedSessions() {
  return Object.values(sessions()).filter((s) => s.finished).sort((a, b) => b.finished - a.finished);
}

/* ---------- predefinições do utilizador ---------- */
export function userPresets(subjectId) {
  const all = read(K.presets, []);
  return subjectId ? all.filter((p) => p.subject === subjectId) : all;
}
export function addPreset(p) {
  const all = read(K.presets, []);
  all.push({ ...p, id: `u${Date.now().toString(36)}` });
  write(K.presets, all);
}
export function removePreset(id) { write(K.presets, read(K.presets, []).filter((p) => p.id !== id)); }

/* ---------- definições ---------- */
export function settings() { return { theme: 'light', ...read(K.settings, {}) }; }
export function setSetting(k, v) { write(K.settings, { ...settings(), [k]: v }); }

/* ---------- bancos importados pelo utilizador ---------- */
export function imports() { return read(K.imports, []); }
export function saveImport(bank) { const all = imports().filter((b) => b.id !== bank.id); all.push(bank); return write(K.imports, all); }
export function removeImport(id) { write(K.imports, imports().filter((b) => b.id !== id)); }

export function migrated() { return read(K.migrated, false); }
export function setMigrated(info) { write(K.migrated, info || true); }

/* ---------- cópia de segurança ---------- */
export function exportAll() {
  return JSON.stringify({
    app: 'vespera', version: 2, exported: new Date().toISOString(),
    attempts: attempts(), stars: [...stars()], presets: read(K.presets, []),
    sessions: sessions(), imports: imports(), settings: read(K.settings, {}),
  });
}

/** Junta uma cópia de segurança à que já existe, sem apagar nada. */
export function importAll(data) {
  if (!data || data.app !== 'vespera' || !Array.isArray(data.attempts)) throw new Error('Este ficheiro não é uma cópia de segurança do Véspera.');
  const seen = new Set(attempts().map((a) => `${a[0]}|${a[1]}|${a[2]}`));
  let added = 0;
  for (const a of data.attempts) {
    if (!Array.isArray(a) || typeof a[0] !== 'string') continue;
    const key = `${a[0]}|${a[1]}|${a[2]}`;
    if (!seen.has(key)) { attempts().push([a[0], +a[1] || 0, +a[2] || 0]); seen.add(key); added++; }
  }
  attempts().sort((x, y) => x[1] - y[1]);
  write(K.attempts, attempts()); invalidate();
  for (const id of data.stars || []) stars().add(id);
  write(K.stars, [...stars()]);
  const presets = read(K.presets, []);
  for (const p of data.presets || []) if (!presets.some((x) => x.id === p.id)) presets.push(p);
  write(K.presets, presets);
  const all = sessions();
  for (const [id, s] of Object.entries(data.sessions || {})) if (!all[id] || (s.updated || 0) > (all[id].updated || 0)) all[id] = s;
  write(K.sessions, all);
  for (const b of data.imports || []) if (!imports().some((x) => x.id === b.id)) saveImport(b);
  return { added };
}

/**
 * Apaga tudo o que este site guardou no browser: progresso, testes, marcadas,
 * predefinições, bancos importados, definições e o progresso da versão antiga
 * (mq_*), para não voltar a ser recuperado. Só toca nas chaves do site: no
 * github.io o localStorage é partilhado com outros projetos do mesmo utilizador.
 */
export function wipeEverything() {
  let keys = [];
  try { keys = Object.keys(localStorage); } catch { return; }
  for (const k of keys) {
    if (k.startsWith('vq2.') || k.startsWith('mq_progress_') || k === 'mq_imported_bank') {
      try { localStorage.removeItem(k); } catch { /* ignorar */ }
    }
  }
  attemptsCache = null; starsCache = null; sessionsCache = null; invalidate();
}

/** O que está guardado de uma disciplina (pelo prefixo dos IDs): respostas e testes. */
const ofPrefix = (prefix) => (id) => id.split('-')[0] === prefix;
const sessionOf = (x, subjectId, mine) => x.subject === subjectId || (!x.subject && x.ids?.length && x.ids.every(mine));
export function subjectUsage(subjectId, prefix) {
  const mine = ofPrefix(prefix);
  return {
    answers: attempts().filter(([id]) => mine(id)).length,
    tests: Object.values(sessions()).filter((x) => sessionOf(x, subjectId, mine)).length,
  };
}
/**
 * Apaga o progresso de uma só disciplina: as respostas às suas questões e os
 * testes dela (em curso e terminados). As questões marcadas ficam.
 */
export function clearSubject(subjectId, prefix) {
  const mine = ofPrefix(prefix);
  attemptsCache = attempts().filter(([id]) => !mine(id));
  write(K.attempts, attemptsCache);
  const all = sessions();
  for (const [id, x] of Object.entries(all)) if (sessionOf(x, subjectId, mine)) delete all[id];
  write(K.sessions, all);
  invalidate();
}

export function clearAll() {
  for (const k of [K.attempts, K.stars, K.sessions, K.presets]) localStorage.removeItem(k);
  attemptsCache = null; starsCache = null; sessionsCache = null; invalidate();
}
