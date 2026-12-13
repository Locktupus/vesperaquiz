import { h, icon, bar, plural, pct, fmtDate, confirmDialog, subjectTile, toast } from '../ui.js';
import * as store from '../store.js';
import { loadCatalog, loadAll, loadSubject } from '../data.js';
import { createSession, pickIds, newSeed, subjectProgress, streakDays, sessionScore, EMPTY_FILTERS } from '../engine.js';
import { importBankFlow } from './settings.js';

export default async function home(ctx) {
  ctx.setTitle('');
  const catalog = await loadCatalog();
  const subjects = await Promise.all(catalog.map((s) => loadSubject(s.id).catch(() => null)));
  const loaded = subjects.filter(Boolean);
  const stats = store.questionStats();
  const root = h('div');

  root.append(h('div', { class: 'titlebar' }, h('div', null, h('h1', { class: 'large-title' }, 'Início'))));

  /* testes por acabar */
  const active = store.activeSessions();
  if (active.length) {
    const box = h('div', { style: { display: 'grid', gap: 'var(--s3)', marginBottom: 'var(--s8)' } });
    for (const s of active.slice(0, 2)) box.append(resumeCard(s, catalog, ctx));
    if (active.length > 2) box.append(h('p', { class: 'muted small' }, `Há mais ${active.length - 2} testes por acabar, na página de cada disciplina.`));
    root.append(h('section', { 'aria-labelledby': 'h-resume' }, h('h2', { class: 'sr-only', id: 'h-resume' }, 'Testes por acabar'), box));
  }

  const mainCol = h('div');
  const aside = h('aside');

  /* disciplinas */
  mainCol.append(h('section', { 'aria-labelledby': 'h-subjects' },
    h('div', { class: 'section-head' },
      h('h2', { class: 'section-title', id: 'h-subjects' }, 'Disciplinas'),
      h('button', { class: 'btn btn-plain', onclick: () => importBankFlow(ctx) }, icon('file-up', 'sm'), 'Importar ficheiro')),
    loaded.length
      ? h('div', { class: 'cards' }, loaded.map((s) => subjectCard(s)))
      : h('p', { class: 'notice error' }, icon('triangle-alert'), 'Não foi possível carregar as disciplinas. Verifique a ligação e recarregue a página.')));

  /* começar já */
  const wrongIds = loaded.flatMap((s) => s.questions.filter((q) => store.statusOf(q.id) === 'wrong').map((q) => q.id));
  const starIds = store.starredIds().filter((id) => loaded.some((s) => s.byId.has(id)));
  const total = loaded.reduce((n, s) => n + s.questions.length, 0);
  const quick = h('div', { class: 'group' },
    actionRow('shuffle', 'Teste aleatório', `20 questões de todas as disciplinas, com correção imediata`, () => startMixed(ctx, 'Teste aleatório', pickIds(loaded.flatMap((s) => s.questions), Math.min(20, total), newSeed()))),
    wrongIds.length
      ? actionRow('rotate-ccw', 'Rever as que errei', plural(wrongIds.length, 'questão errada na última tentativa', 'questões erradas na última tentativa'), () => startMixed(ctx, 'Revisão de erros', pickIds(wrongIds.map((id) => ({ id })), Math.min(40, wrongIds.length), newSeed())))
      : null,
    starIds.length
      ? actionRow('star', 'Questões marcadas', plural(starIds.length, 'questão', 'questões'), () => startMixed(ctx, 'Questões marcadas', starIds))
      : null);
  mainCol.append(h('section', { class: 'section', 'aria-labelledby': 'h-quick' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-quick' }, 'Começar já')), quick));

  /* predefinições */
  const presetRows = [];
  for (const s of loaded) {
    for (const p of [...(s.presets || []), ...store.userPresets(s.id)]) presetRows.push(presetRow(s, p));
  }
  if (presetRows.length) {
    mainCol.append(h('section', { class: 'section', 'aria-labelledby': 'h-presets' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-presets' }, 'Predefinições')),
      h('div', { class: 'group' }, presetRows),
      h('p', { class: 'group-foot' }, 'Abrem o construtor de testes já preenchido. Pode guardar as suas a partir dele.')));
  }

  /* progresso */
  const attempts = store.allAttempts();
  const seen = loaded.reduce((n, s) => n + s.questions.filter((q) => stats.has(q.id)).length, 0);
  const ok = attempts.filter((a) => a[2] >= 1).length;
  aside.append(h('section', { 'aria-labelledby': 'h-progress' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-progress' }, 'O seu progresso')),
    attempts.length
      ? h('div', null,
        h('div', { class: 'stats' },
          stat(`${seen} de ${total}`, 'questões respondidas'),
          stat(pct(ok / attempts.length), 'respostas certas'),
          stat(String(streakDays()), streakDays() === 1 ? 'dia seguido' : 'dias seguidos'),
          stat(String(store.finishedSessions().length), 'testes terminados')),
        h('p', { class: 'group-foot' }, h('a', { href: '#/estatisticas' }, 'Ver estatísticas')))
      : h('div', { class: 'card' }, h('p', null, 'Ainda não respondeu a nenhuma questão.'), h('p', { class: 'muted small', style: { marginTop: 'var(--s1)' } }, 'O progresso aparece aqui e fica guardado neste browser.'))));

  const last = store.finishedSessions()[0];
  if (last) {
    const sc = sessionScore(last);
    aside.append(h('section', { class: 'section', 'aria-labelledby': 'h-last' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-last' }, 'Último teste')),
      h('div', { class: 'group' }, h('a', { class: 'row', href: `#/resultado/${last.id}` },
        h('span', { class: 'grow' }, h('span', { class: 'row-title' }, last.title), h('span', { class: 'row-sub' }, `${sc.correct} de ${sc.total} certas, ${fmtDate(last.finished)}`)),
        icon('chevron-right', 'chev')))));
  }

  root.append(h('div', { class: 'layout-2' }, mainCol, aside));
  return root;
}

function stat(value, labelText) { return h('div', { class: 'stat' }, h('b', null, value), h('span', null, labelText)); }

function subjectCard(s) {
  const p = subjectProgress(s);
  return h('a', { class: 'card', href: `#/d/${s.id}` },
    h('div', { class: 'subject-card' },
      subjectTile(s, true),
      h('div', null, h('h3', null, s.name), h('span', { class: 'row-sub' }, plural(s.questions.length, 'questão', 'questões'), s.local ? ', importado' : '')),
      icon('chevron-right', 'chev')),
    h('div', { class: 'bar-row' },
      bar(p.total ? p.seen / p.total : 0),
      h('div', { class: 'bar-label' },
        h('span', null, p.seen ? `${p.seen} respondidas` : 'Por começar'),
        h('span', null, p.accuracy == null ? '' : `${pct(p.accuracy)} certas`))));
}

function actionRow(ic, title, sub, onclick) {
  return h('button', { class: 'row has-tile', type: 'button', onclick },
    h('span', { class: 'tile tint' }, icon(ic)),
    h('span', { class: 'grow' }, h('span', { class: 'row-title' }, title), h('span', { class: 'row-sub' }, sub)),
    icon('chevron-right', 'chev'));
}

export function presetSummary(p) {
  const parts = [`${p.n || 20} questões`, p.mode === 'exame' ? 'modo exame' : 'modo treino'];
  if (p.timer) parts.push(`${p.timer} min`);
  return parts.join(', ');
}

function presetRow(s, p) {
  const params = new URLSearchParams({ preset: p.id });
  return h('a', { class: 'row has-tile', href: `#/d/${s.id}/novo?${params}` },
    subjectTile(s),
    h('span', { class: 'grow' }, h('span', { class: 'row-title' }, p.name), h('span', { class: 'row-sub' }, `${s.name}, ${presetSummary(p)}`)),
    icon('chevron-right', 'chev'));
}

function resumeCard(s, catalog, ctx) {
  const subj = catalog.find((c) => c.id === s.subject);
  const answered = s.ids.filter((id) => s.answers[id] != null).length;
  return h('div', { class: 'resume' },
    h('div', null,
      h('h2', null, s.title),
      h('p', { class: 'muted small' }, `${subj ? `${subj.name}, ` : ''}${answered} de ${s.ids.length} respondidas, ${s.config.feedback === 'fim' ? 'modo exame' : 'modo treino'}`),
      h('div', { style: { marginTop: 'var(--s2)' } }, bar(answered / s.ids.length))),
    h('div', { class: 'btn-row' },
      h('button', {
        class: 'btn btn-plain', onclick: async () => {
          if (await confirmDialog({ title: 'Descartar este teste?', message: 'As respostas já corrigidas continuam nas estatísticas.', confirm: 'Descartar', destructive: true })) {
            store.deleteSession(s.id); ctx.navigate('#/', { replace: true });
          }
        },
      }, 'Descartar'),
      h('a', { class: 'btn btn-primary', href: `#/teste/${s.id}` }, icon('play', 'sm'), 'Continuar')));
}

export async function startMixed(ctx, title, ids) {
  if (!ids.length) { toast('Não há questões para este teste.'); return; }
  await loadAll();
  const s = createSession({ subject: null, title, ids, config: { filters: EMPTY_FILTERS, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0 } });
  ctx.navigate(`#/teste/${s.id}`);
}
