import { h, icon, plural, pct, fmtDate, confirmDialog, sheet, toast, button, subjectTile } from '../ui.js';
import { K, badge, layerCard, meter, banner as kbanner } from '../kumo.js';
import { accentStyle, paintStyle, BRAND, BRAND_PATTERN } from '../color.js';
import { buildTree, termLabel, yearLabel } from '../curriculum.js';
import { pageHeader, sectionHead, list, listRow, iconTile, progressPanel } from '../components/blocks.js';
import * as store from '../store.js';
import { loadLite, loadSubject, loadCurriculum, questionsByIds, mayExist } from '../data.js';
import { createSession, pickIds, newSeed, liteProgress, wrongIdsFor, streakDays, sessionScore, filterQuestions, canonicalOrder, dueIds, dueForecast, byPrefix, weakPick, EMPTY_FILTERS } from '../engine.js';
import { importBankFlow, importBankFile } from './settings.js';

function greeting() {
  const hr = new Date().getHours();
  return hr < 6 ? 'Boa noite' : hr < 13 ? 'Bom dia' : hr < 20 ? 'Boa tarde' : 'Boa noite';
}

export default async function home(ctx) {
  ctx.setTitle('');
  // Só o catálogo e as taxonomias: as questões carregam-se quando são precisas.
  const loaded = await loadLite().catch(() => []);
  const attempts = store.allAttempts();
  const total = loaded.reduce((n, s) => n + s.nQ, 0);
  const ok = attempts.filter((a) => a[2] >= 1).length;
  const active = store.activeSessions();
  const root = h('div');

  /* cabeçalho */
  const today = new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  root.append(pageHeader({
    cover: { color: BRAND, pattern: BRAND_PATTERN },
    tile: iconTile('book-open', BRAND, BRAND_PATTERN, 'xl'),
    kicker: `${greeting()}. ${today.replace(/^./, (c) => c.toUpperCase())}.`,
    title: 'Véspera',
    sub: 'Banco de questões feito por estudantes da NOVA Medicina, sem ligação oficial à faculdade: casos clínicos, exames de anos anteriores e bancos temáticos.',
    actions: total ? [
      button({ variant: 'secondary', icon: 'magnifying-glass', href: '#/questoes' }, 'Explorar questões'),
      button({ variant: 'primary', icon: 'plus', onclick: () => chooseSubject(ctx, loaded.filter((x) => x.nQ)) }, 'Criar teste'),
    ] : null,
  }));

  // Testes em curso sem disciplina (revisões de erros): não têm cartão onde aparecer.
  for (const a of active.filter((x) => !x.subject || !loaded.some((l) => l.id === x.subject))) {
    root.append(kbanner({ variant: 'default', icon: 'play', class: 'resume' },
      resumeNote(a),
      h('div', { class: 'resume-actions' },
        discardButton(ctx, a, '#/'),
        button({ variant: 'primary', icon: 'play', href: `#/teste/${a.id}` }, 'Continuar'))));
  }

  /* coluna principal */
  const mainCol = h('div', { class: 'home-main' });
  const presetBox = h('div');
  mainCol.append(loaded.length
    ? courseSection(ctx, await loadCurriculum(), loaded, active, (visible) => { drawPresets(ctx, presetBox, visible); prefetch(visible); })
    : h('section', null, sectionHead({ title: 'O curso', id: 'h-subjects', icon: 'graduation-cap' }),
      kbanner({ variant: 'error', icon: 'warning' }, 'Não foi possível carregar as disciplinas. Verifique a ligação e recarregue a página.')));
  mainCol.append(dropzone(ctx));

  mainCol.append(presetBox);

  /* coluna lateral */
  const aside = h('aside', { class: 'side-col' });
  const review = reviewCard(ctx, loaded);
  const done = store.finishedSessions().slice(0, 3);
  if (done.length) {
    aside.append(layerCard({ title: h('span', { class: 'kcard-title' }, icon('clock-counter-clockwise'), 'Últimos testes'), class: 'side-card', bodyClass: 'flush' },
      list(done.map((s) => {
        const sc = sessionScore(s);
        return listRow({ href: `#/resultado/${s.id}`, title: s.title, sub: fmtDate(s.finished), trail: badge('secondary', `${sc.correct}/${sc.total}`) });
      }))));
  }

  const days = streakDays();
  const finished = store.finishedSessions().length;
  // O número em destaque é o que o site tem (sem os bancos importados neste browser).
  const hosted = loaded.filter((s) => !s.local && s.nQ);
  const hostedQ = hosted.reduce((n, s) => n + s.nQ, 0);
  const progress = progressPanel({
    headline: { icon: 'books', value: hostedQ.toLocaleString('pt-PT'), label: `questões no Véspera, em ${plural(hosted.length, 'disciplina', 'disciplinas')}` },
    cells: attempts.length ? [
      ['target', pct(ok / attempts.length), 'certas'],
      ['fire', String(days), days === 1 ? 'dia seguido' : 'dias seguidos'],
      ['flag-checkered', String(finished), finished === 1 ? 'teste feito' : 'testes feitos'],
    ] : [],
    empty: 'Ainda sem respostas. O progresso fica guardado neste browser.',
    link: button({ variant: 'ghost', size: 'sm', class: 'prog-link', href: '#/estatisticas', iconEnd: 'arrow-right' }, 'Ver estatísticas'),
  });
  root.append(h('div', { class: `home-grid${review ? ' has-now' : ''}` }, progress,
    review ? h('div', { class: 'side-col now-col' }, review) : null, mainCol, aside.childElementCount ? aside : null));
  return root;
}

/* «Rever hoje»: as questões que a revisão espaçada traz de volta hoje, e as
   erradas para quem quer revê-las já. Só aparece depois das primeiras respostas. */
export const REVIEW_MAX = 30;
export function reviewCard(ctx, subjects) {
  // Questões apagadas do banco não contam (quando a disciplina já está carregada).
  const inSubjects = byPrefix(subjects);
  const keep = (id) => inSubjects(id) && mayExist(id);
  const due = dueIds(keep);
  const wrong = wrongIdsFor(subjects).filter(mayExist);
  if (!due.length && !wrong.length) return null;
  const tomorrow = due.length ? 0 : dueForecast(keep, 2)[1];
  const take = Math.min(REVIEW_MAX, due.length);
  return layerCard({ title: h('span', { class: 'kcard-title' }, icon('calendar-dots'), 'Rever hoje'), class: 'side-card review-card' },
    due.length
      ? h('p', { class: 'review-count' }, h('b', null, String(due.length)), h('span', null, due.length === 1 ? 'questão para rever' : 'questões para rever'))
      : h('p', { class: K.text.secondary }, tomorrow ? `Nada para rever hoje. Amanhã: ${plural(tomorrow, 'questão', 'questões')}.` : 'Nada para rever hoje.'),
    h('p', { class: `${K.text.secondary} review-help` }, 'As erradas voltam no dia seguinte; as certas, ao fim de 3, 7 e 21 dias.'),
    due.length ? button({
      variant: 'primary', class: 'block', icon: 'play',
      onclick: () => startMixed(ctx, 'Revisão de hoje', canonicalOrder(due.slice(0, take), newSeed())),
    }, due.length > take ? `Rever as ${take} mais atrasadas` : 'Rever agora') : null,
    wrong.length ? button({
      variant: due.length ? 'ghost' : 'secondary', class: 'block', icon: 'arrow-counter-clockwise',
      onclick: () => startMixed(ctx, 'Revisão de erros', pickIds(wrong.map((id) => ({ id })), Math.min(40, wrong.length), newSeed())),
    }, `Só as que errei (${wrong.length})`) : null);
}

/* Predefinições só das disciplinas à vista: o ano escolhido e os semestres abertos. */
function drawPresets(ctx, box, visible) {
  const presets = [];
  for (const s of visible) for (const p of [...(s.presets || []), ...store.userPresets(s.id)]) presets.push({ s, p });
  if (!presets.length) { box.replaceChildren(); return; }
  box.replaceChildren(h('section', { class: 'section', 'aria-labelledby': 'h-presets' },
    sectionHead({ title: 'Predefinições', id: 'h-presets', icon: 'star', sub: 'Testes prontos a começar, das disciplinas abertas acima. Toque no nome para os ajustar antes.' }),
    h('div', { class: 'preset-grid' }, presets.map(({ s, p }) => presetCard(ctx, s, p)))));
}

/* Descarrega em segundo plano as disciplinas à vista, quando o browser está
   livre, para a página da disciplina e o construtor abrirem logo. Não o faz
   com «Poupar dados» ligado. Uma vez por disciplina e por visita. */
const prefetched = new Set();
function prefetch(subjects) {
  if (navigator.connection?.saveData) return;
  const ids = subjects.filter((s) => s.nQ && !s.local && !prefetched.has(s.id)).map((s) => s.id);
  if (!ids.length) return;
  ids.forEach((id) => prefetched.add(id));
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  idle(() => ids.forEach((id) => loadSubject(id).catch(() => prefetched.delete(id))), { timeout: 4000 });
}

/* O curso arrumado em pastas: separadores por ano, um bloco por semestre. */
function courseSection(ctx, curriculum, loaded, active, onVisible = () => {}) {
  const { years, extra } = buildTree(curriculum, loaded);
  const withSubjects = years.filter((y) => y.terms.some((t) => t.items.some((i) => i.subject)));
  const asked = Number(ctx.query.get('ano'));
  const saved = Number(store.settings().year);
  let year = years.find((y) => y.year === asked)?.year || years.find((y) => y.year === saved)?.year || withSubjects[0]?.year || years[0]?.year;
  const body = h('div', { class: 'course-body' });

  const visible = () => {
    const out = [...extra];
    for (const el of body.querySelectorAll('.term[open]')) out.push(...(el._subjects || []));
    return out;
  };
  const draw = () => {
    const y = years.find((x) => x.year === year);
    if (!y) { body.replaceChildren(); onVisible(extra); return; }
    const empty = !y.terms.some((t) => t.items.some((i) => i.subject));
    body.replaceChildren(...[
      empty ? h('p', { class: `${K.text.secondary} year-empty` }, `O ${y.label} ainda não tem disciplinas. Abra um semestre para ver as unidades curriculares do plano de estudos.`) : null,
      ...y.terms.map((t) => termFolder(y, t, active, () => onVisible(visible()))),
    ].filter(Boolean));
    onVisible(visible());
  };
  const head = sectionHead({
    title: 'O curso', id: 'h-subjects', icon: 'graduation-cap', sub: 'As disciplinas arrumadas por ano e semestre, como no plano de estudos.',
  });
  const picker = years.length > 1 ? yearPicker(years, year, (v) => {
    year = v; draw(); store.setSetting('year', year);
    history.replaceState({ ...history.state }, '', `#/?ano=${year}`);
  }) : null;
  draw();
  const section = h('section', { 'aria-labelledby': 'h-subjects' }, head, picker, body);
  if (extra.length) {
    section.append(h('div', { class: 'term' },
      h('div', { class: 'term-head' }, icon('folder-open'), h('h3', null, 'Bancos importados'), badge('secondary', plural(extra.length, 'banco', 'bancos'))),
      h('div', { class: 'subject-list' }, extra.map((s) => subjectCard(s, active.find((a) => a.subject === s.id))))));
  }
  return section;
}

/* Escolha do ano: um cartão por ano, com o número num azulejo da marca e o que
   o ano tem. Grupo de rádio: setas mudam de ano, Tab entra e sai. */
function yearPicker(years, value, onChange) {
  const summary = (y) => {
    const subs = y.terms.flatMap((t) => t.items.filter((i) => i.subject).map((i) => i.subject));
    const ready = subs.filter((x) => x.nQ);
    const qs = ready.reduce((n, x) => n + x.nQ, 0);
    if (ready.length) return `${plural(ready.length, 'disciplina', 'disciplinas')} · ${plural(qs, 'questão', 'questões')}`;
    if (subs.length) return `${plural(subs.length, 'disciplina', 'disciplinas')} em preparação`;
    return 'Ainda sem disciplinas';
  };
  const btns = years.map((y) => h('button', {
    type: 'button', role: 'radio', class: 'year-pick', dataset: { year: y.year },
  },
  h('span', { class: 'gtile sm year-num', style: paintStyle(BRAND, BRAND_PATTERN, false), 'aria-hidden': 'true' }, `${y.year}.º`),
  h('span', { class: 'year-text' }, h('b', null, yearLabel(y.year)), h('span', null, summary(y)))));
  const paint = (v) => btns.forEach((b) => {
    const on = Number(b.dataset.year) === v;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  btns.forEach((b) => b.addEventListener('click', () => { const v = Number(b.dataset.year); paint(v); onChange(v); }));
  const group = h('div', { class: 'year-picker', role: 'radiogroup', 'aria-label': 'Ano do curso' }, btns);
  group.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    const i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    const next = btns[(i + dir + btns.length) % btns.length];
    next.focus(); next.click(); e.preventDefault();
  });
  paint(value);
  return group;
}

const closedTerms = new Set();

function termFolder(y, t, active, onToggle) {
  const ready = t.items.filter((i) => i.subject);
  const planned = t.items.filter((i) => !i.subject);
  const questions = ready.reduce((n, i) => n + i.subject.nQ, 0);
  const plannedList = planned.length ? h('ul', { class: 'planned', 'aria-label': `Unidades curriculares sem questões, ${y.label}, ${t.label}` },
    planned.map((i) => h('li', null, icon('folder-simple'), h('span', null, i.unit)))) : null;
  if (!ready.length) {
    // Pasta vazia: fechada, abre-se para ver as unidades curriculares que faltam.
    return h('details', { class: 'term is-empty' },
      h('summary', { class: 'term-head' }, icon('folder-simple'), h('h3', null, t.label),
        badge('outline', `${plural(planned.length, 'unidade', 'unidades')}, ainda sem disciplina`), icon('caret-down', 'chev')),
      plannedList);
  }
  // Semestre com disciplinas: aberto por defeito; fechá-lo esconde também as suas predefinições.
  const key = `${y.year}-${t.semester}`;
  const counts = questions ? `${plural(ready.length, 'disciplina', 'disciplinas')} · ${plural(questions, 'questão', 'questões')}` : `${plural(ready.length, 'disciplina', 'disciplinas')} em preparação`;
  const el = h('details', { class: 'term', open: !closedTerms.has(key) },
    h('summary', { class: 'term-head' }, icon('folder-open', 'ic-open'), icon('folder-simple', 'ic-closed'), h('h3', null, t.label),
      badge('secondary', counts), icon('caret-down', 'chev')),
    h('div', { class: 'subject-list' }, ready.map((i) => subjectCard(i.subject, active.find((a) => a.subject === i.subject.id)))),
    plannedList ? h('p', { class: 'planned-label' }, 'Ainda sem disciplina no site') : null,
    plannedList);
  el._subjects = ready.map((i) => i.subject);
  el.addEventListener('toggle', () => {
    if (el.open) closedTerms.delete(key); else closedTerms.add(key);
    onToggle();
  });
  return el;
}

function subjectCard(s, activeSession) {
  if (!s.nQ && !s.local) return draftCard(s);
  const p = liteProgress(s);
  const topics = s.topicsN;
  const done = p.total ? p.seen / p.total : 0;
  const state = !p.seen ? ['secondary', 'Por começar'] : p.seen >= p.total ? ['primary', 'Concluída'] : ['outline', 'Em progresso'];
  const action = activeSession
    ? h('div', { class: 'resume-inline' },
      button({ variant: 'primary', icon: 'play', href: `#/teste/${activeSession.id}` }, 'Continuar teste'),
      resumeNote(activeSession))
    : button({ variant: 'primary', icon: 'play', href: `#/d/${s.id}/novo` }, p.seen ? 'Continuar' : 'Começar');
  return layerCard({
    tag: 'article', class: 'subject-card', style: accentStyle(s), 'aria-labelledby': `sc-${s.id}`,
    title: h('div', { class: 'subject-card-head' },
      subjectTile(s),
      h('h3', { id: `sc-${s.id}` }, h('a', { href: `#/d/${s.id}` }, s.name)),
      badge(state[0], state[1])),
  },
  h('div', { class: 'meta-line' },
    h('span', null, icon('list-checks'), s.local ? 'Importado' : plural(s.nQ, 'questão', 'questões')),
    topics ? h('span', null, icon('stack'), plural(topics, 'tópico', 'tópicos')) : null,
    p.accuracy != null ? h('span', null, icon('target'), `${pct(p.accuracy)} certas`) : null),
  meter({ value: Math.round(done * 100), max: 100, label: 'Respondidas', valueText: `${p.seen} de ${p.total}` }),
  h('div', { class: 'card-actions' }, action,
    button({ variant: 'ghost', href: `#/d/${s.id}`, iconEnd: 'caret-right' }, 'Ver disciplina')));
}

/* Descartar um teste em curso: botão secundário com texto vermelho, sempre com confirmação. */
export function discardButton(ctx, sess, back) {
  return button({
    variant: 'secondary', icon: 'trash', class: 'discard', onclick: async () => {
      if (await confirmDialog({ title: 'Descartar este teste?', message: 'As respostas já corrigidas continuam nas estatísticas.', confirm: 'Descartar', destructive: true })) {
        store.deleteSession(sess.id); toast('Teste descartado.'); ctx.navigate(back, { replace: true });
      }
    },
  }, 'Descartar');
}

/* Descrição curta do teste em curso, ao lado do botão «Continuar». */
export function resumeNote(sess) {
  const answered = sess.ids.filter((id) => sess.answers[id] != null).length;
  return h('span', { class: 'resume-note' },
    h('b', null, sess.title),
    h('span', null, `${answered} de ${sess.ids.length} respondidas${sess.config?.mode === 'exame' ? ' · exame' : ''}`));
}

/* Disciplina ainda sem questões: só a descrição e a identidade. */
function draftCard(s) {
  return layerCard({
    tag: 'article', class: 'subject-card is-draft', style: accentStyle(s), 'aria-labelledby': `sc-${s.id}`,
    title: h('div', { class: 'subject-card-head' },
      subjectTile(s),
      h('h3', { id: `sc-${s.id}` }, h('a', { href: `#/d/${s.id}` }, s.name)),
      badge('outline', 'Em preparação')),
  },
  s.description ? h('p', { class: 'draft-desc' }, s.description) : null,
  h('div', { class: 'card-actions' },
    button({ variant: 'ghost', href: `#/d/${s.id}`, iconEnd: 'caret-right' }, 'Ver disciplina')));
}

export function presetCard(ctx, s, p) {
  // No início a disciplina vem sem as questões (s.lite): conta-se ao começar.
  const live = Array.isArray(s.questions);
  const filters = { ...EMPTY_FILTERS, ...p.filters };
  const count = live ? filterQuestions(s.questions, filters).length : null;
  const n = live ? Math.min(p.n || count, count) : p.n;
  let busy = false;
  const start = async () => {
    if (busy) return;
    busy = true;
    try {
      const full = live ? s : await loadSubject(s.id);
      const pool = filterQuestions(full.questions, filters);
      if (!pool.length) { toast('Esta predefinição não tem questões disponíveis.'); return; }
      const seed = newSeed();
      const nn = Math.min(p.n || pool.length, pool.length);
      const sess = createSession({
        subject: s.id, title: p.name, ids: pickIds(pool, nn, seed),
        config: { filters, n: nn, mode: p.mode || 'treino', feedback: p.mode === 'exame' ? 'fim' : 'imediato', timer: p.timer || 0, seed },
      });
      ctx.navigate(`#/teste/${sess.id}`);
    } catch { toast('Não foi possível carregar as questões. Verifique a ligação.'); }
    finally { busy = false; }
  };
  const parts = [n ? `${n} questões` : 'todas as questões', p.mode === 'exame' ? 'modo exame' : 'modo treino'];
  if (p.timer) parts.push(`${p.timer} min`);
  return layerCard({ tag: 'article', class: 'preset-card', style: accentStyle(s),
    title: h('span', { class: 'preset-subject' }, icon(s.icon, 'subject-icon'), s.name) },
  h('h3', null, h('a', { href: `#/d/${s.id}/novo?preset=${encodeURIComponent(p.id)}` }, p.name)),
  p.description ? h('p', { class: 'desc' }, p.description) : null,
  h('p', { class: 'meta' }, parts.join(' · ')),
  h('div', { class: 'foot' },
    button({ variant: 'secondary', icon: 'play', onclick: start, disabled: live && !count }, 'Iniciar')));
}

function dropzone(ctx) {
  const zone = h('div', { class: 'dropzone' },
    icon('file-arrow-up'),
    h('div', { class: 'grow' }, h('b', null, 'Importar ficheiro JSON'), h('span', null, 'Arraste um ficheiro .json para aqui, ou escolha-o no dispositivo. Fica só neste browser.')),
    button({ variant: 'secondary', icon: 'upload-simple', onclick: () => importBankFlow(ctx) }, 'Escolher ficheiro'));
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault(); zone.classList.remove('over');
    const f = e.dataTransfer?.files?.[0];
    if (f) importBankFile(ctx, f);
  });
  return zone;
}

function chooseSubject(ctx, subjects) {
  if (subjects.length === 1) { ctx.navigate(`#/d/${subjects[0].id}/novo`); return; }
  const sh = sheet({
    title: 'Escolha a disciplina', grouped: true, closeLabel: 'Cancelar',
    body: list(subjects.map((s) => listRow({
      onclick: () => { sh.close(); ctx.navigate(`#/d/${s.id}/novo`); },
      lead: subjectTile(s, 'sm'), title: s.name, sub: [termLabel(s, true), plural(s.nQ ?? s.questions.length, 'questão', 'questões')].filter(Boolean).join(' · '),
    })), 'in-dialog'),
  });
}

export function presetSummary(p) {
  const parts = [p.n ? `${p.n} questões` : 'todas as questões', p.mode === 'exame' ? 'modo exame' : 'modo treino'];
  if (p.timer) parts.push(`${p.timer} min`);
  return parts.join(', ');
}

export async function startMixed(ctx, title, ids) {
  if (!ids.length) { toast('Não há questões para este teste.'); return; }
  // Carrega só as disciplinas destas questões e deixa de fora as que já não existem.
  const found = await questionsByIds(ids);
  ids = ids.filter((id) => found.has(id));
  if (!ids.length) { toast('Estas questões já não existem no banco.'); return; }
  // Tudo da mesma disciplina: o teste fica nela (cor, cabeçalho, «Novo teste igual»).
  const subjects = new Set(ids.map((id) => found.get(id).subject.id));
  const subject = subjects.size === 1 ? [...subjects][0] : null;
  const s = createSession({ subject, title, ids, config: { filters: EMPTY_FILTERS, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0, picked: true } });
  ctx.navigate(`#/teste/${s.id}`);
}

/* Treinar pontos fracos: até 20 questões dos tópicos dados, primeiro as erradas e as novas. */
export function startWeak(ctx, subject, topicIds) {
  const seed = newSeed();
  const ids = weakPick(subject, topicIds, 20, seed);
  if (!ids.length) { toast('Não há questões nestes tópicos.'); return; }
  const sess = createSession({
    subject: subject.id, title: 'Pontos fracos', ids,
    config: { filters: { ...EMPTY_FILTERS, topic: topicIds }, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0, seed },
  });
  ctx.navigate(`#/teste/${sess.id}`);
}
