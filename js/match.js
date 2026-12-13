// Correção tolerante de respostas abertas (uma ou duas palavras).
//
// A tolerância a erros de escrita é perigosa em medicina: "aferente" e "eferente"
// estão a uma letra de distância. Por isso:
//  1. a resposta é normalizada (minúsculas, sem acentos, sem pontuação nem artigos);
//  2. coincidência exata com 'answers' é certa; com 'reject' é errada;
//  3. a aproximação só é aceite se estiver estritamente mais perto de uma resposta
//     certa do que de qualquer termo rejeitado, e nunca se mudar números, a primeira
//     letra, ou um prefixo médico (hipo/hiper, endo/exo, ...).

const ARTICLES = /^(o|a|os|as|um|uma|uns|umas|the)\s+/;
const PREFIX_FAMILIES = [
  ['hipo', 'hiper', 'epi'], ['endo', 'exo', 'ecto', 'meso'], ['intra', 'extra', 'inter'],
  ['pre', 'pos', 'post'], ['ante', 'retro'], ['sub', 'supra'], ['ana', 'cata'],
  ['mono', 'poli', 'di', 'bi', 'tri', 'multi'], ['macro', 'micro'], ['hetero', 'homo'],
];

export function normalize(s) {
  let t = String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim();
  t = t.replace(/\s+/g, ' ').replace(ARTICLES, '');
  return t.replace(/[^a-z0-9]+/g, '');
}

/** Distância de Damerau-Levenshtein (transposições de letras vizinhas contam 1). */
export function distance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

function allowed(len) { return len <= 4 ? 0 : len <= 7 ? 1 : len <= 12 ? 2 : 3; }

function prefixOf(word) {
  for (const fam of PREFIX_FAMILIES) {
    const hit = fam.filter((p) => word.startsWith(p)).sort((x, y) => y.length - x.length)[0];
    if (hit) return { fam, hit };
  }
  return null;
}

function unsafeChange(input, answer) {
  if ((input.match(/\d+/g) || []).join(',') !== (answer.match(/\d+/g) || []).join(',')) return true;
  if (input[0] !== answer[0]) return true;
  const pi = prefixOf(input), pa = prefixOf(answer);
  if (pi && pa && pi.fam === pa.fam && pi.hit !== pa.hit) return true;
  return false;
}

/**
 * @returns {{result: 'exact'|'fuzzy'|'wrong'|'empty', matched?: string, rejected?: string}}
 */
export function gradeOpen(input, answers, reject = []) {
  const n = normalize(input);
  if (!n) return { result: 'empty' };
  const A = answers.map((a) => ({ raw: a, n: normalize(a) }));
  const R = reject.map((r) => ({ raw: r, n: normalize(r) }));
  const exact = A.find((a) => a.n === n);
  if (exact) return { result: 'exact', matched: exact.raw };
  const rej = R.find((r) => r.n === n);
  if (rej) return { result: 'wrong', rejected: rej.raw };

  let best = null;
  for (const a of A) {
    const d = distance(n, a.n);
    if (!best || d < best.d) best = { d, a };
  }
  const nearestReject = R.reduce((m, r) => Math.min(m, distance(n, r.n)), Infinity);
  if (best && best.d <= allowed(best.a.n.length) && best.d < nearestReject && !unsafeChange(n, best.a.n)) {
    return { result: 'fuzzy', matched: best.a.raw };
  }
  return { result: 'wrong' };
}
