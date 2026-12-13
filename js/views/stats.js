import { h, icon, bar, plural, pct, fmtDate, subjectTile, emptyState } from '../ui.js';
import * as store from '../store.js';
import { loadCatalog, loadSubject } from '../data.js';
import { subjectProgress, streakDays, sessionScore, filterQuestions, EMPTY_FILTERS } from '../engine.js';

export default async function stats(ctx) {
  ctx.setTitle('Estatísticas');
  const catalog = await loadCatalog();
  const subjects = (await Promise.all(catalog.map((c) => loadSubject(c.id).catch(() => null)))).filter(Boolean);
  const attempts = store.allAttempts();
  const root = h('div');
  root.append(h('div', { class: 'titlebar' }, h('div', null, h('h1', { class: 'large-title' }, 'Estatísticas'))));

  if (!attempts.length) {
    root.append(emptyState({ iconName: 'chart-column', title: 'Ainda não há estatísticas', text: 'Responda a algumas questões e o seu progresso aparece aqui.', action: h('a', { class: 'btn btn-primary', href: '#/' }, 'Começar um teste') }));
    return root;
  }

  const ok = attempts.filter((a) => a[2] >= 1).length;
  const qstats = store.questionStats();
  root.append(h('div', { class: 'stats' },
    h('div', { class: 'stat' }, h('b', null, String(qstats.size)), h('span', null, 'questões diferentes respondidas')),
    h('div', { class: 'stat' }, h('b', null, String(attempts.length)), h('span', null, 'respostas no total')),
    h('div', { class: 'stat' }, h('b', null, pct(ok / attempts.length)), h('span', null, 'respostas certas')),
    h('div', { class: 'stat' }, h('b', null, String(streakDays())), h('span', null, streakDays() === 1 ? 'dia seguido' : 'dias seguidos'))));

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
  const chart = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(14, 1fr)', gap: '0.375rem', alignItems: 'end', height: '8rem' }, 'aria-hidden': 'true' },
    days.map((d) => h('div', { title: `${d.d.toLocaleDateString('pt-PT')}: ${d.n} respostas`, style: { display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' } },
      h('div', { style: { height: `${(d.n / max) * 100}%`, minHeight: d.n ? '3px' : '0', background: 'var(--tint)', borderRadius: '4px 4px 0 0' } }))));
  const axis = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(14, 1fr)', gap: '0.375rem', marginTop: '0.4rem' }, 'aria-hidden': 'true' },
    days.map((d, i) => h('span', { class: 'muted', style: { fontSize: '0.75rem', textAlign: 'center' } }, i % 2 === 1 || i === 13 ? String(d.d.getDate()) : '')));
  const table = h('table', { class: 'sr-only' }, h('caption', null, 'Respostas por dia nas últimas duas semanas'),
    h('tbody', null, days.map((d) => h('tr', null, h('th', { scope: 'row' }, d.d.toLocaleDateString('pt-PT')), h('td', null, `${d.n} respostas, ${d.ok} certas`)))));
  const total14 = days.reduce((n, d) => n + d.n, 0);
  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-act' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-act' }, 'Últimas duas semanas'), h('span', { class: 'muted small' }, plural(total14, 'resposta', 'respostas'))),
    h('div', { class: 'card' }, chart, axis, table)));

  /* por disciplina e tópico */
  for (const s of subjects) {
    const p = subjectProgress(s);
    if (!p.seen) continue;
    const topic = s.taxonomy.facets.find((f) => f.id === 'topic');
    const rows = (topic?.values || []).map((t) => {
      const qs = filterQuestions(s.questions, { ...EMPTY_FILTERS, topic: [t.id] });
      const seen = qs.filter((q) => qstats.has(q.id));
      const right = seen.filter((q) => qstats.get(q.id).lastScore >= 1).length;
      return { t, total: qs.length, seen: seen.length, right };
    }).filter((r) => r.seen);
    rows.sort((a, b) => a.right / a.seen - b.right / b.seen);
    root.append(h('section', { class: 'section', 'aria-labelledby': `h-${s.id}` },
      h('div', { class: 'section-head' },
        h('h2', { class: 'section-title', id: `h-${s.id}`, style: { display: 'flex', alignItems: 'center', gap: 'var(--s3)' } }, subjectTile(s), s.name),
        h('a', { href: `#/d/${s.id}`, class: 'small' }, 'Abrir')),
      h('div', { class: 'group' },
        h('div', { class: 'row' }, h('span', { class: 'grow' }, h('span', { class: 'row-title' }, 'Respondidas'), h('div', { style: { marginTop: '0.4rem', maxWidth: '20rem' } }, bar(p.seen / p.total))), h('span', { class: 'count' }, `${p.seen} de ${p.total}`)),
        ...rows.map((r) => h('a', { class: 'row', href: `#/d/${s.id}/novo?t=${encodeURIComponent(r.t.id)}&e=wrong` },
          h('span', { class: 'grow' }, h('span', { class: 'row-title' }, r.t.label), h('span', { class: 'row-sub' }, `${r.right} de ${r.seen} certas na última tentativa, ${r.total - r.seen} por responder`),
            h('div', { style: { marginTop: '0.4rem', maxWidth: '20rem' } }, bar(r.right / r.seen, 'success'))),
          h('span', { class: 'count' }, pct(r.right / r.seen)), icon('chevron-right', 'chev')))),
      h('p', { class: 'group-foot' }, 'Do tópico mais fraco para o mais forte. Toque num tópico para rever as que errou.')));
  }

  /* testes recentes */
  const done = store.finishedSessions().slice(0, 10);
  if (done.length) {
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-hist' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-hist' }, 'Testes recentes')),
      h('div', { class: 'group' }, done.map((s) => {
        const sc = sessionScore(s);
        return h('a', { class: 'row', href: `#/resultado/${s.id}` },
          h('span', { class: 'grow' }, h('span', { class: 'row-title' }, s.title), h('span', { class: 'row-sub' }, fmtDate(s.finished))),
          h('span', { class: 'count' }, `${sc.correct} de ${sc.total}`), icon('chevron-right', 'chev'));
      }))));
  }
  return root;
}
