import { h, icon, bar, plural, pct, fmtDate, subjectTile, emptyState, button } from '../ui.js';
import { K, layerCard, badge, tooltip } from '../kumo.js';
import { accentStyle } from '../color.js';
import { pageHeader, sectionHead, statCard, list, listRow } from '../components/blocks.js';
import * as store from '../store.js';
import { loadCatalog, loadSubject, loadCurriculum, mayExist } from '../data.js';
import { groupSubjects } from '../curriculum.js';
import { subjectProgress, streakDays, sessionScore, filterQuestions, dueForecast, dueIds, byPrefix, canonicalOrder, newSeed, weakTopics, EMPTY_FILTERS } from '../engine.js';
import { startMixed, startWeak, REVIEW_MAX } from './home.js';

export default async function stats(ctx) {
  ctx.setTitle('Estatísticas');
  const catalog = await loadCatalog();
  const subjects = (await Promise.all(catalog.map((c) => loadSubject(c.id).catch(() => null)))).filter(Boolean);
  const attempts = store.allAttempts();
  const root = h('div');
  root.append(pageHeader({ title: 'Estatísticas', sub: 'Calculadas a partir das suas respostas neste browser.' }));

  if (!attempts.length) {
    root.append(emptyState({ iconName: 'chart-bar', title: 'Ainda não há estatísticas', text: 'Responda a algumas questões e o seu progresso aparece aqui.', action: button({ variant: 'primary', href: '#/' }, 'Começar um teste') }));
    return root;
  }

  const ok = attempts.filter((a) => a[2] >= 1).length;
  const qstats = store.questionStats();
  root.append(h('div', { class: 'stat-row' },
    statCard({ label: 'Questões respondidas', icon: 'file-text', value: String(qstats.size), sub: 'questões diferentes' }),
    statCard({ label: 'Respostas', icon: 'list-checks', value: String(attempts.length), sub: 'no total' }),
    statCard({ label: 'Certas', icon: 'check-circle', value: pct(ok / attempts.length), sub: plural(ok, 'resposta certa', 'respostas certas') }),
    statCard({ label: 'Dias seguidos', icon: 'calendar-check', value: String(streakDays()), sub: 'com pelo menos uma resposta' })));

  /* atividade dos últimos 14 dias */
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    days.push({ d, n: 0, ok: 0 });
  }
  for (const [, ts, score] of attempts) {
    const t = new Date(ts * 1000); t.setHours(0, 0, 0, 0);
    const e = days.find((x) => x.d.getTime() === t.getTime());
    if (e) { e.n++; if (score >= 1) e.ok++; }
  }
  const max = Math.max(1, ...days.map((d) => d.n));
  const chart = h('div', { class: 'daychart', 'aria-hidden': 'true' },
    days.map((d) => tooltip(h('div', { class: 'day' },
      h('i', { style: { height: `${(d.n / max) * 100}%` } }, h('b', { style: { height: d.n ? `${(d.ok / d.n) * 100}%` : '0' } }))),
    `${d.d.toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' })}: ${plural(d.n, 'resposta', 'respostas')}, ${d.ok} certas`, { side: 'top' })));
  const axis = h('div', { class: 'daychart-axis', 'aria-hidden': 'true' },
    days.map((d, i) => h('span', null, i % 2 === 1 || i === 13 ? String(d.d.getDate()) : '')));
  const legend = h('div', { class: 'legend-inline', 'aria-hidden': 'true' }, h('span', null, h('i', { class: 'lg-ok' }), 'Certas'), h('span', null, h('i', { class: 'lg-all' }), 'Outras respostas'));
  const table = h('table', { class: 'sr-only' }, h('caption', null, 'Respostas por dia nas últimas duas semanas'),
    h('tbody', null, days.map((d) => h('tr', null, h('th', { scope: 'row' }, d.d.toLocaleDateString('pt-PT')), h('td', null, `${d.n} respostas, ${d.ok} certas`)))));
  const total14 = days.reduce((n, d) => n + d.n, 0);
  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-act' },
    sectionHead({ title: 'Últimas duas semanas', id: 'h-act', icon: 'calendar-check', actions: badge('secondary', plural(total14, 'resposta', 'respostas')) }),
    layerCard({ tag: 'div' }, chart, axis, legend, table)));

  /* revisões dos próximos 7 dias (revisão espaçada) */
  // Aqui todas as disciplinas estão carregadas: deixa de fora as questões apagadas.
  const inSubjects = byPrefix(subjects);
  const exists = (id) => inSubjects(id) && mayExist(id);
  const ahead = dueForecast(exists);
  if (ahead.some(Boolean)) {
    const aMax = Math.max(1, ...ahead);
    const dayName = (i) => {
      if (i === 0) return 'Hoje';
      if (i === 1) return 'Amanhã';
      const d = new Date(); d.setDate(d.getDate() + i);
      return d.toLocaleDateString('pt-PT', { weekday: 'short' }).replace('.', '').slice(0, 3);
    };
    const due = dueIds(exists);
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-ahead' },
      sectionHead({
        title: 'Revisões dos próximos dias', id: 'h-ahead', icon: 'calendar-dots',
        sub: 'Questões que voltam pela revisão espaçada. Hoje inclui as que ficaram para trás.',
        actions: due.length ? button({ variant: 'secondary', icon: 'play', onclick: () => startMixed(ctx, 'Revisão de hoje', canonicalOrder(due.slice(0, REVIEW_MAX), newSeed())) }, 'Rever hoje') : null,
      }),
      layerCard({ tag: 'div' },
        h('div', { class: 'daychart ahead', 'aria-hidden': 'true' },
          ahead.map((n, i) => tooltip(h('div', { class: 'day' },
            h('span', { class: 'day-n' }, n ? String(n) : ''), h('i', { style: { height: `${(n / aMax) * 100}%` } })),
          `${dayName(i)}: ${plural(n, 'questão', 'questões')} para rever`, { side: 'top' }))),
        h('div', { class: 'daychart-axis ahead', 'aria-hidden': 'true' }, ahead.map((_, i) => h('span', null, dayName(i)))),
        h('table', { class: 'sr-only' }, h('caption', null, 'Questões a rever em cada um dos próximos 7 dias'),
          h('tbody', null, ahead.map((n, i) => h('tr', null, h('th', { scope: 'row' }, dayName(i)), h('td', null, plural(n, 'questão', 'questões')))))))));
  }

  /* por ano e semestre, depois por disciplina e tópico */
  let lastGroup = null;
  const groupOf = new Map(groupSubjects(await loadCurriculum(), subjects).flatMap((g) => g.subjects.map((s) => [s.id, g])));
  const ordered = [...groupOf.values()].flatMap((g) => g.subjects).filter((s, i, a) => a.indexOf(s) === i);
  for (const s of ordered) {
    const p = subjectProgress(s);
    if (!p.seen) continue;
    const g = groupOf.get(s.id);
    if (g !== lastGroup) {
      lastGroup = g;
      root.append(h('div', { class: 'term-head section' }, icon('folder-open'), h('h2', null, g.label)));
    }
    const topic = s.taxonomy.facets.find((f) => f.id === 'topic');
    const rows = (topic?.values || []).map((t) => {
      const qs = filterQuestions(s.questions, { ...EMPTY_FILTERS, topic: [t.id] });
      const seen = qs.filter((q) => qstats.has(q.id));
      const right = seen.filter((q) => qstats.get(q.id).lastScore >= 1).length;
      return { t, total: qs.length, seen: seen.length, right };
    }).filter((r) => r.seen);
    rows.sort((a, b) => a.right / a.seen - b.right / b.seen);
    root.append(h('section', { class: 'subject-stats', 'aria-labelledby': `h-${s.id}`, style: accentStyle(s) },
      sectionHead({ title: h('span', { class: 'title-with-tile' }, subjectTile(s, 'sm'), s.name), id: `h-${s.id}`, sub: 'Do tópico mais fraco para o mais forte. Toque num tópico para rever as que errou.',
        actions: [
          weakTopics(s).length ? button({ variant: 'secondary', icon: 'target', onclick: () => startWeak(ctx, s, weakTopics(s).map((t) => t.id)) }, 'Treinar pontos fracos') : null,
          button({ variant: 'ghost', href: `#/d/${s.id}`, iconEnd: 'caret-right' }, 'Abrir')].filter(Boolean) }),
      layerCard({ tag: 'div', bodyClass: 'flush' }, list([
        listRow({ title: 'Respondidas', sub: null, chevron: false, trail: h('span', { class: 'topic-trail' }, bar(p.seen / p.total), badge('secondary', `${p.seen} de ${p.total}`)) }),
        ...rows.map((r) => listRow({
          href: `#/d/${s.id}/novo?t=${encodeURIComponent(r.t.id)}&e=wrong`, title: r.t.label,
          sub: `${r.right} de ${r.seen} certas na última tentativa, ${r.total - r.seen} por responder`,
          trail: h('span', { class: 'topic-trail' }, bar(r.right / r.seen, 'success'), badge('secondary', pct(r.right / r.seen))),
        }))]))));
  }

  /* testes recentes */
  const done = store.finishedSessions().slice(0, 10);
  if (done.length) {
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-hist' },
      sectionHead({ title: 'Testes recentes', id: 'h-hist', icon: 'clock-counter-clockwise' }),
      layerCard({ tag: 'div', bodyClass: 'flush' }, list(done.map((s) => {
        const sc = sessionScore(s);
        return listRow({ href: `#/resultado/${s.id}`, title: s.title, sub: fmtDate(s.finished), trail: badge('secondary', `${sc.correct} de ${sc.total}`) });
      })))));
  }
  return root;
}
