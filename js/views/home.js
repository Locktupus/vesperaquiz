import { h, icon, bar, plural, pct, fmtDate, confirmDialog, subjectTile, toast } from '../ui.js';
import * as store from '../store.js';
import { loadCatalog, loadAll, loadSubject } from '../data.js';
import { createSession, pickIds, newSeed, subjectProgress, streakDays, sessionScore, EMPTY_FILTERS } from '../engine.js';
import { importBankFlow } from './settings.js';

function greeting() {
  const hr = new Date().getHours();
  return hr < 6 ? 'Boa noite' : hr < 13 ? 'Bom dia' : hr < 20 ? 'Boa tarde' : 'Boa noite';
}

export default async function home(ctx) {
  ctx.setTitle('');
  const catalog = await loadCatalog();
  const loaded = (await Promise.all(catalog.map((s) => loadSubject(s.id).catch(() => null)))).filter(Boolean);
  const stats = store.questionStats();
  const attempts = store.allAttempts();
  const total = loaded.reduce((n, s) => n + s.questions.length, 0);
  const root = h('div');

  /* destaque */
  const today = new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  const active = store.activeSessions();
  const seen = loaded.reduce((n, s) => n + s.questions.filter((q) => stats.has(q.id)).length, 0);
  const ok = attempts.filter((a) => a[2] >= 1).length;
  const streak = streakDays();
  const randomTest = () => startMixed(ctx, 'Teste aleatório', pickIds(loaded.flatMap((s) => s.questions), Math.min(20, total), newSeed()));

  const hero = h('section', { class: 'hero', 'aria-labelledby': 'h-hello' },
    h('div', { class: 'hero-dots', 'aria-hidden': 'true' }),
    h('p', { class: 'hero-kicker' }, today.replace(/^./, (c) => c.toUpperCase())),
    h('h1', { id: 'h-hello' }, greeting()),
    h('p', null, total
      ? `${plural(total, 'questão', 'questões')} em ${plural(loaded.length, 'disciplina', 'disciplinas')}, à espera da véspera do exame.`
      : 'Não foi possível carregar as disciplinas.'),
    attempts.length ? h('div', { class: 'hero-stats' },
      h('span', { class: 'hero-stat' }, h('b', null, `${seen}`), `de ${total} respondidas`),
      h('span', { class: 'hero-stat' }, h('b', null, pct(ok / attempts.length)), 'certas'),
      streak ? h('span', { class: 'hero-stat' }, h('b', null, String(streak)), streak === 1 ? 'dia seguido' : 'dias seguidos') : null) : null);

  if (active.length) {
    const s = active[0];
    const subj = catalog.find((c) => c.id === s.subject);
    const answered = s.ids.filter((id) => s.answers[id] != null).length;
    hero.append(h('div', { class: 'hero-resume' },
      h('div', null,
        h('b', null, s.title),
        h('span', null, `${subj ? `${subj.name}, ` : ''}${answered} de ${s.ids.length} respondidas`),
        h('div', { style: { marginTop: 'var(--s2)' } }, bar(answered / s.ids.length, 'on-color'))),
      h('div', { class: 'btn-row' },
        h('button', {
          class: 'btn btn-glass', type: 'button', onclick: async () => {
            if (await confirmDialog({ title: 'Descartar este teste?', message: 'As respostas já corrigidas continuam nas estatísticas.', confirm: 'Descartar', destructive: true })) {
              store.deleteSession(s.id); ctx.navigate('#/', { replace: true });
            }
          },
        }, 'Descartar'),
        h('a', { class: 'btn btn-white', href: `#/teste/${s.id}` }, icon('play', 'sm'), 'Continuar'))));
  } else if (total) {
    hero.append(h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn-white lg', type: 'button', onclick: randomTest }, icon('shuffle', 'sm'), 'Teste aleatório'),
      h('a', { class: 'btn btn-glass lg', href: '#/questoes' }, icon('search', 'sm'), 'Explorar questões')));
  }
  root.append(hero);

  /* disciplinas */
  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-subjects' },
    h('div', { class: 'section-head' },
      h('h2', { class: 'section-title', id: 'h-subjects' }, 'Disciplinas'),
      h('button', { class: 'btn btn-plain', onclick: () => importBankFlow(ctx) }, icon('file-up', 'sm'), 'Importar ficheiro')),
    loaded.length
      ? h('div', { class: 'subject-tiles' }, loaded.map((s) => subjectCard(s)))
      : h('p', { class: 'notice error' }, icon('triangle-alert'), 'Não foi possível carregar as disciplinas. Verifique a ligação e recarregue a página.')));

  /* começar já */
  const wrongIds = loaded.flatMap((s) => s.questions.filter((q) => store.statusOf(q.id) === 'wrong').map((q) => q.id));
  const starIds = store.starredIds().filter((id) => loaded.some((s) => s.byId.has(id)));
  const quick = h('div', { class: 'quick' },
    quickCard('shuffle', '#1548E8', 'Teste aleatório', '20 questões de tudo, correção imediata', randomTest),
    wrongIds.length ? quickCard('rotate-ccw', '#D92D20', 'Rever as que errei', plural(wrongIds.length, 'questão por acertar', 'questões por acertar'),
      () => startMixed(ctx, 'Revisão de erros', pickIds(wrongIds.map((id) => ({ id })), Math.min(40, wrongIds.length), newSeed()))) : null,
    starIds.length ? quickCard('star', '#E08A00', 'Questões marcadas', plural(starIds.length, 'questão', 'questões'), () => startMixed(ctx, 'Questões marcadas', starIds)) : null,
    quickCard('search', '#0094CF', 'Explorar questões', 'Pesquisar e filtrar o banco todo', () => ctx.navigate('#/questoes')));
  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-quick' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-quick' }, 'Começar já')), quick));

  /* predefinições e último teste */
  const mainCol = h('div');
  const aside = h('aside');
  const presetRows = [];
  for (const s of loaded) for (const p of [...(s.presets || []), ...store.userPresets(s.id)]) presetRows.push(presetRow(s, p));
  if (presetRows.length) {
    mainCol.append(h('section', { 'aria-labelledby': 'h-presets' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-presets' }, 'Predefinições')),
      h('div', { class: 'group' }, presetRows),
      h('p', { class: 'group-foot' }, 'Abrem o construtor de testes já preenchido. Pode guardar as suas a partir dele.')));
  }
  const done = store.finishedSessions().slice(0, 4);
  if (done.length) {
    aside.append(h('section', { 'aria-labelledby': 'h-last' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-last' }, 'Últimos testes'), h('a', { class: 'small', href: '#/estatisticas' }, 'Estatísticas')),
      h('div', { class: 'group' }, done.map((s) => {
        const sc = sessionScore(s);
        return h('a', { class: 'row', href: `#/resultado/${s.id}` },
          h('span', { class: 'grow' }, h('span', { class: 'row-title' }, s.title), h('span', { class: 'row-sub' }, fmtDate(s.finished))),
          h('span', { class: 'count' }, `${sc.correct}/${sc.total}`), icon('chevron-right', 'chev'));
      }))));
  } else {
    aside.append(h('section', null,
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Últimos testes')),
      h('div', { class: 'card' }, h('p', null, 'Ainda não terminou nenhum teste.'), h('p', { class: 'muted small', style: { marginTop: 'var(--s1)' } }, 'O progresso fica guardado neste browser.'))));
  }
  root.append(h('div', { class: 'layout-2 section' }, mainCol, aside));
  return root;
}

function subjectCard(s) {
  const p = subjectProgress(s);
  return h('a', { class: 'subject-tile', href: `#/d/${s.id}`, style: { '--c': s.color } },
    icon(s.icon, 'watermark'),
    h('span', { class: 'badge' }, icon(s.icon)),
    h('h3', null, s.name),
    h('span', { class: 'sub' }, plural(s.questions.length, 'questão', 'questões'), s.local ? ', importado' : ''),
    h('div', { class: 'bar-row' },
      bar(p.total ? p.seen / p.total : 0, 'on-color'),
      h('div', { class: 'bar-label' },
        h('span', null, p.seen ? `${p.seen} respondidas` : 'Por começar'),
        h('span', null, p.accuracy == null ? '' : `${pct(p.accuracy)} certas`))));
}

function quickCard(ic, color, title, sub, onclick) {
  return h('button', { class: 'quick-card', type: 'button', onclick },
    h('span', { class: 'tile', style: { background: color } }, icon(ic)),
    h('span', null, h('b', null, title), h('span', { class: 'sub' }, sub)));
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

export async function startMixed(ctx, title, ids) {
  if (!ids.length) { toast('Não há questões para este teste.'); return; }
  await loadAll();
  const s = createSession({ subject: null, title, ids, config: { filters: EMPTY_FILTERS, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0 } });
  ctx.navigate(`#/teste/${s.id}`);
}
