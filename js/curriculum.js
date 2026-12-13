// Anos e semestres: a «pasta» onde cada disciplina vive.
// A estrutura vem de data/subjects.json (curriculum); cada disciplina diz o
// seu ano, semestre e unidade curricular. As unidades sem questões aparecem
// como pastas vazias, para se ver o curso inteiro até ao 3.º ano.

export const yearLabel = (y) => `${y}.º ano`;
export const semesterLabel = (s) => (s ? `${s}.º semestre` : 'Semestral, em rotação');
export const semesterShort = (s) => (s ? `${s}.º sem.` : 'rotação');

/** «1.º ano · 2.º semestre» (ou null para bancos importados). */
export function termLabel(subject, short = false) {
  if (!subject?.year) return subject?.local ? 'Banco importado' : null;
  return `${yearLabel(subject.year)} · ${short ? semesterShort(subject.semester) : semesterLabel(subject.semester)}`;
}

/**
 * Árvore ano → semestre → unidades, com a disciplina de cada unidade (ou null).
 * Disciplinas sem ano (importadas) vão para `extra`.
 */
export function buildTree(curriculum, subjects) {
  const used = new Set();
  const years = (curriculum?.years || []).map((y) => ({
    year: y.year,
    label: yearLabel(y.year),
    terms: y.terms.map((t) => {
      const items = t.units.map((unit) => {
        const subject = subjects.find((s) => !used.has(s.id) && s.year === y.year && (s.semester ?? null) === (t.semester ?? null) && (s.unit || s.name) === unit) || null;
        if (subject) used.add(subject.id);
        return { unit, subject };
      });
      // Disciplinas deste semestre cuja unidade não está na lista.
      for (const s of subjects) {
        if (!used.has(s.id) && s.year === y.year && (s.semester ?? null) === (t.semester ?? null)) { used.add(s.id); items.push({ unit: s.unit || s.name, subject: s }); }
      }
      return { semester: t.semester ?? null, label: semesterLabel(t.semester), items };
    }),
  }));
  const extra = subjects.filter((s) => !used.has(s.id));
  return { years, extra };
}

/** Agrupa disciplinas (só as que existem) por «ano · semestre», pela ordem do curso. */
export function groupSubjects(curriculum, subjects) {
  const { years, extra } = buildTree(curriculum, subjects);
  const groups = [];
  for (const y of years) for (const t of y.terms) {
    const list = t.items.map((i) => i.subject).filter(Boolean);
    if (list.length) groups.push({ key: `${y.year}-${t.semester ?? 'r'}`, year: y.year, semester: t.semester, label: `${y.label} · ${t.label}`, subjects: list });
  }
  if (extra.length) groups.push({ key: 'extra', year: null, semester: null, label: 'Bancos importados', subjects: extra });
  return groups;
}
