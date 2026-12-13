import { h, icon, bar, plural, pct, subjectTile, confirmDialog, toast } from '../ui.js';
import * as store from '../store.js';
import { loadSubject, resetCatalog, forget } from '../data.js';
import { createSession, pickIds, newSeed, subjectProgress, filterQuestions, EMPTY_FILTERS } from '../engine.js';
import { presetSummary } from './home.js';

export default async function subjectView(ctx) {
  const [id] = ctx.params;
  const s = await loadSubject(id);
  ctx.setTitle(s.name);
  const root = h('div');
  const p = subjectProgress(s);
  const stats = store.questionStats();

  root.append(h('a', { class: 'backlink', href: '#/' }, icon('chevron-left'), 'Início'));
  root.append(h('div', { class: 'titlebar' },
    h('div', { style: { display: 'flex', gap: 'var(--s4)', alignItems: 'center' } },
      subjectTile(s, true),
      h('div', null, h('h1', { class: 'large-title' }, s.name), h('p', { class: 'title-sub' }, plural(s.questions.length, 'questão', 'questões'), s.local ? ', banco importado' : ''))),
    h('div', { class: 'btn-row' },
      h('a', { class: 'btn btn-gray', href: `#/questoes?d=${s.id}` }, icon('search', 'sm'), 'Explorar questões'),
      h('a', { class: 'btn btn-primary', href: `#/d/${s.id}/novo` }, icon('plus', 'sm'), 'Criar teste'))));

  const active = store.activeSessions().filter((x) => x.subject === s.id);
  for (const a of active) {
    const answered = a.ids.filter((qid) => a.answers[qid] != null).length;
    root.append(h('div', { class: 'resume', style: { marginBottom: 'var(--s3)' } },
      h('div', null, h('h2', null, a.title), h('p', { class: 'muted small' }, `${answered} de ${a.ids.length} respondidas`), h('div', { style: { marginTop: 'var(--s2)' } }, bar(answered / a.ids.length))),
      h('a', { class: 'btn btn-primary', href: `#/teste/${a.id}` }, icon('play', 'sm'), 'Continuar')));
  }

  const mainCol = h('div');
  const aside = h('aside');

  const wrong = s.questions.filter((q) => store.statusOf(q.id) === 'wrong');
  const starred = s.questions.filter((q) => store.isStarred(q.id));
  const unseen = s.questions.filter((q) => !stats.has(q.id));
  const start = (title, ids, extra = {}) => {
    const sess = createSession({ subject: s.id, title, ids, config: { filters: EMPTY_FILTERS, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0, ...extra } });
    ctx.navigate(`#/teste/${sess.id}`);
  };
  mainCol.append(h('section', { 'aria-labelledby': 'h-quick' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-quick' }, 'Começar já')),
    h('div', { class: 'group' },
      row('shuffle', 'Teste aleatório', `${Math.min(20, s.questions.length)} questões de todos os tópicos`, () => start('Teste aleatório', pickIds(s.questions, 20, newSeed()))),
      unseen.length && unseen.length < s.questions.length ? row('circle', 'Só questões novas', plural(unseen.length, 'questão por responder', 'questões por responder'), () => start('Questões novas', pickIds(unseen, 20, newSeed()))) : null,
      wrong.length ? row('rotate-ccw', 'Rever as que errei', plural(wrong.length, 'questão', 'questões'), () => start('Revisão de erros', pickIds(wrong, 40, newSeed()))) : null,
      starred.length ? row('star', 'Questões marcadas', plural(starred.length, 'questão', 'questões'), () => start('Questões marcadas', starred.map((q) => q.id))) : null)));

  const presets = [...(s.presets || []).map((x) => ({ ...x, builtIn: true })), ...store.userPresets(s.id)];
  if (presets.length) {
    mainCol.append(h('section', { class: 'section', 'aria-labelledby': 'h-presets' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-presets' }, 'Predefinições')),
      h('div', { class: 'group' }, presets.map((pr) => {
        const count = filterQuestions(s.questions, { ...EMPTY_FILTERS, ...pr.filters }).length;
        return h('div', { class: 'row-wrap', style: { display: 'flex', alignItems: 'center' } },
          h('a', { class: 'row', href: `#/d/${s.id}/novo?preset=${pr.id}`, style: { flex: 1 } },
            h('span', { class: 'grow' }, h('span', { class: 'row-title' }, pr.name), h('span', { class: 'row-sub' }, `${presetSummary(pr)}, de ${plural(count, 'questão disponível', 'questões disponíveis')}`)),
            icon('chevron-right', 'chev')),
          pr.builtIn ? null : h('button', {
            class: 'icon-btn', 'aria-label': `Apagar a predefinição ${pr.name}`, style: { color: 'var(--danger)', marginRight: '4px' },
            onclick: async () => {
              if (await confirmDialog({ title: `Apagar «${pr.name}»?`, confirm: 'Apagar', destructive: true })) { store.removePreset(pr.id); ctx.navigate(`#/d/${s.id}`, { replace: true }); }
            },
          }, icon('trash-2')));
      }))));
  }

  const topicFacet = s.taxonomy.facets.find((f) => f.id === 'topic');
  if (topicFacet) {
    mainCol.append(h('section', { class: 'section', 'aria-labelledby': 'h-topics' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-topics' }, 'Tópicos')),
      h('div', { class: 'group' }, topicFacet.values.map((t) => {
        const qs = filterQuestions(s.questions, { ...EMPTY_FILTERS, topic: [t.id] });
        if (!qs.length) return null;
        const seen = qs.filter((q) => stats.has(q.id));
        const right = seen.filter((q) => stats.get(q.id).lastScore >= 1).length;
        return h('a', { class: 'row', href: `#/d/${s.id}/novo?t=${encodeURIComponent(t.id)}` },
          h('span', { class: 'grow' },
            h('span', { class: 'row-title' }, t.label),
            h('span', { class: 'row-sub' }, `${plural(qs.length, 'questão', 'questões')}${seen.length ? `, ${right} certas na última tentativa` : ''}`),
            seen.length ? h('div', { style: { marginTop: '6px', maxWidth: '260px' } }, bar(right / qs.length, 'success')) : null),
          icon('chevron-right', 'chev'));
      })),
      h('p', { class: 'group-foot' }, 'Toque num tópico para criar um teste só com ele.')));
  }

  aside.append(h('section', { 'aria-labelledby': 'h-prog' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-prog' }, 'Progresso')),
    p.seen
      ? h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('b', null, `${p.seen}`), h('span', null, `de ${p.total} respondidas`)),
        h('div', { class: 'stat' }, h('b', null, pct(p.accuracy)), h('span', null, 'respostas certas')),
        h('div', { class: 'stat' }, h('b', null, `${p.mastered}`), h('span', null, 'certas na última tentativa')),
        h('div', { class: 'stat' }, h('b', null, `${wrong.length}`), h('span', null, 'por rever')))
      : h('div', { class: 'card' }, h('p', null, 'Ainda sem respostas nesta disciplina.'))));

  const sourceFacet = s.taxonomy.facets.find((f) => f.id === 'source');
  if (sourceFacet) {
    aside.append(h('section', { class: 'section', 'aria-labelledby': 'h-src' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-src' }, 'Origem das questões')),
      h('div', { class: 'group' }, sourceFacet.values.map((v) => {
        const n = s.questions.filter((q) => (q.tags.source || []).includes(v.id)).length;
        return n ? h('a', { class: 'row', href: `#/d/${s.id}/novo?o=${encodeURIComponent(v.id)}` },
          h('span', { class: 'grow' }, h('span', { class: 'row-title' }, v.label), h('span', { class: 'row-sub' }, plural(n, 'questão', 'questões'))),
          icon('chevron-right', 'chev')) : null;
      }))));
  }

  if (s.local) {
    aside.append(h('section', { class: 'section' }, h('div', { class: 'group' },
      h('button', {
        class: 'row danger', type: 'button', onclick: async () => {
          if (!await confirmDialog({ title: `Apagar «${s.name}»?`, message: 'O banco importado deixa de estar disponível neste browser. Pode voltar a importar o ficheiro.', confirm: 'Apagar', destructive: true })) return;
          store.removeImport(s.id); forget(s.id); resetCatalog(); toast('Banco importado apagado.'); ctx.navigate('#/');
        },
      }, icon('trash-2'), 'Apagar banco importado'))));
  }

  root.append(h('div', { class: 'layout-2' }, mainCol, aside));
  return root;
}

function row(ic, title, sub, onclick) {
  return h('button', { class: 'row has-tile', type: 'button', onclick },
    h('span', { class: 'tile tint' }, icon(ic)),
    h('span', { class: 'grow' }, h('span', { class: 'row-title' }, title), h('span', { class: 'row-sub' }, sub)),
    icon('chevron-right', 'chev'));
}
