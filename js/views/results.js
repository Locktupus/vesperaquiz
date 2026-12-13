import { h, icon, segmented, plural, fmtDuration, fmtDate, toast } from '../ui.js';
import * as store from '../store.js';
import { questionsByIds, subjectMeta, label } from '../data.js';
import { sessionScore, createSession, grade, filtersToParams } from '../engine.js';
import { renderQuestion } from '../components/question.js';
import { plain } from '../md.js';

export default async function results(ctx) {
  const [sid] = ctx.params;
  const s = store.getSession(sid);
  if (!s) throw new Error('Este resultado já não existe. Os resultados mais antigos são apagados automaticamente.');
  if (!s.finished) { ctx.navigate(`#/teste/${s.id}`, { replace: true }); return h('div'); }
  const map = await questionsByIds(s.ids);
  const ids = s.ids.filter((id) => map.has(id));
  const meta = s.subject ? await subjectMeta(s.subject) : null;
  ctx.setTitle(`Resultado, ${s.title}`);

  const sc = sessionScore({ ...s, ids });
  const frac = sc.total ? sc.correct / sc.total : 0;
  const root = h('div');
  root.append(h('a', { class: 'backlink', href: meta ? `#/d/${meta.id}` : '#/' }, icon('chevron-left'), meta ? meta.name : 'Início'));
  root.append(h('div', { class: 'titlebar' }, h('div', null, h('h1', { class: 'large-title' }, 'Resultado'), h('p', { class: 'title-sub' }, `${s.title}, ${fmtDate(s.finished)}`))));

  root.append(h('div', { class: 'score' },
    h('div', { class: 'ring', style: { '--p': Math.round(frac * 100) }, role: 'img', 'aria-label': `${Math.round(frac * 100)}% certas` }, h('b', null, `${Math.round(frac * 100)}%`)),
    h('div', null,
      h('h2', null, `${sc.correct} de ${sc.total} certas`),
      h('p', { class: 'muted' }, [
        sc.wrong ? plural(sc.wrong, 'errada', 'erradas') : null,
        sc.total - sc.answered ? `${sc.total - sc.answered} sem resposta` : null,
        `${fmtDuration(s.elapsed)}${s.config.timer ? ` de ${s.config.timer} min` : ''}`,
      ].filter(Boolean).join(', ')))));

  const wrongIds = ids.filter((id) => !s.results[id]?.correct);
  const actions = h('div', { class: 'btn-row', style: { marginTop: 'var(--s4)' } },
    wrongIds.length ? h('button', {
      class: 'btn btn-primary', type: 'button',
      onclick: () => {
        const n = createSession({ subject: s.subject, title: `Repetir erradas: ${s.title}`, ids: wrongIds, config: { ...s.config, n: wrongIds.length, feedback: 'imediato', mode: 'treino', timer: 0, seed: undefined } });
        ctx.navigate(`#/teste/${n.id}`);
      },
    }, icon('rotate-ccw', 'sm'), `Repetir as que falhei (${wrongIds.length})`) : null,
    meta && s.config.filters ? h('a', {
      class: 'btn btn-gray',
      href: `#/d/${meta.id}/novo?${(() => { const p = filtersToParams(s.config.filters); p.set('n', s.config.n); p.set('m', s.config.mode); p.set('c', s.config.feedback === 'fim' ? 'fim' : 'imediata'); if (s.config.timer) p.set('tm', s.config.timer); return p; })()}`,
    }, icon('shuffle', 'sm'), 'Novo teste igual') : null,
    h('a', { class: 'btn btn-gray', href: meta ? `#/d/${meta.id}` : '#/' }, 'Concluir'));
  root.append(actions);

  /* por tópico */
  const byTopic = new Map();
  for (const id of ids) {
    const { q, subject } = map.get(id);
    const roots = [...new Set((q.tags.topic || []).map((t) => t.split('/')[0]))];
    for (const t of roots) {
      const key = `${subject.id}:${t}`;
      const e = byTopic.get(key) || { name: label(subject, 'topic', t), n: 0, ok: 0 };
      e.n++; if (s.results[id]?.correct) e.ok++;
      byTopic.set(key, e);
    }
  }
  if (byTopic.size > 1) {
    const rows = [...byTopic.values()].sort((a, b) => a.ok / a.n - b.ok / b.n);
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-topic' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-topic' }, 'Por tópico')),
      h('div', { class: 'group' }, rows.map((r) => h('div', { class: 'row' },
        h('span', { class: 'grow' }, h('span', { class: 'row-title' }, r.name),
          h('div', { style: { marginTop: '6px', maxWidth: '320px' } }, h('div', { class: 'bar success' }, h('i', { style: { width: `${Math.round((r.ok / r.n) * 100)}%` } })))),
        h('span', { class: 'count' }, `${r.ok} de ${r.n}`)))),
      h('p', { class: 'group-foot' }, 'Ordenado do tópico com mais erros para o com menos.')));
  }

  /* questões */
  let view = wrongIds.length ? 'wrong' : 'all';
  const list = h('div', { class: 'group' });
  const drawList = () => {
    const shown = ids.filter((id) => view === 'all' || (view === 'wrong' ? !s.results[id]?.correct : s.results[id]?.correct));
    if (!shown.length) { list.replaceChildren(h('p', { class: 'row muted' }, view === 'wrong' ? 'Nenhuma errada. Muito bem.' : 'Nenhuma.')); return; }
    list.replaceChildren(...shown.map((id) => {
      const i = s.ids.indexOf(id);
      const { q, subject } = map.get(id);
      const r = s.results[id];
      const state = r?.detail?.unanswered ? ['circle-alert', 'Sem resposta', 'bad'] : r?.correct ? ['circle-check', 'Certa', 'ok'] : ['circle-x', r?.score > 0 ? 'Parcial' : 'Errada', 'bad'];
      const body = h('div', { class: 'qdetail' });
      const det = h('details', { class: 'row-wrap' },
        h('summary', { class: 'row', style: { cursor: 'pointer', listStyle: 'none' } },
          h('span', { class: 'num muted', style: { minWidth: '2ch' } }, String(i + 1)),
          h('span', { class: 'grow' }, h('span', { class: 'qrow-text' }, plain(q.prompt)),
            h('span', { class: 'qrow-meta' }, h('span', { class: `state ${state[2]}` }, icon(state[0]), state[1]))),
          icon('chevron-down', 'chev')),
        body);
      det.addEventListener('toggle', () => {
        if (!det.open || body.childElementCount) return;
        const drawQ = () => body.replaceChildren(renderQuestion({
          q, subject, seed: s.seed, answer: s.answers[id], result: s.results[id], showMeta: true,
          onOverride: () => {
            s.answers[id] = { ...s.answers[id], override: true };
            s.results[id] = grade(q, s.answers[id]);
            store.amendLastAttempt(id, 1); store.saveSession(s); toast('Contada como certa.');
            ctx.navigate(`#/resultado/${s.id}`, { replace: true });
          },
        }));
        drawQ();
      });
      return det;
    }));
  };
  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-qs' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-qs' }, 'Questões')),
    h('div', { style: { maxWidth: '420px', marginBottom: 'var(--s3)' } }, segmented({
      label: 'Mostrar', value: view,
      options: [['wrong', `Erradas (${wrongIds.length})`], ['right', `Certas (${sc.correct})`], ['all', `Todas (${ids.length})`]],
      onChange: (v) => { view = v; drawList(); },
    })),
    list));
  drawList();
  return root;
}
