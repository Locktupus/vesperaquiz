import { h, icon, bar, plural, pct, confirmDialog, toast } from '../ui.js';
import * as store from '../store.js';
import { loadSubject, resetCatalog, forget } from '../data.js';
import { createSession, pickIds, newSeed, subjectProgress, filterQuestions, EMPTY_FILTERS } from '../engine.js';
import { presetCard, waveSVG } from './home.js';

export default async function subjectView(ctx) {
  const [id] = ctx.params;
  const s = await loadSubject(id);
  ctx.setTitle(s.name);
  ctx.setAccent(s.color);
  const root = h('div');
  const p = subjectProgress(s);
  const stats = store.questionStats();
  const wrong = s.questions.filter((q) => store.statusOf(q.id) === 'wrong');
  const starred = s.questions.filter((q) => store.isStarred(q.id));
  const unseen = s.questions.filter((q) => !stats.has(q.id));
  const topicFacet = s.taxonomy.facets.find((f) => f.id === 'topic');
  const presets = [...(s.presets || []).map((x) => ({ ...x, builtIn: true })), ...store.userPresets(s.id)];
  const start = (title, ids) => {
    const sess = createSession({ subject: s.id, title, ids, config: { filters: EMPTY_FILTERS, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0 } });
    ctx.navigate(`#/teste/${sess.id}`);
  };

  root.append(h('a', { class: 'backlink', href: '#/' }, icon('chevron-left'), 'Voltar às disciplinas'));

  /* faixa */
  root.append(h('section', { class: 'banner subject', 'aria-labelledby': 'h-subj' },
    waveSVG(),
    icon(s.icon, 'watermark'),
    h('div', { class: 'banner-head' },
      h('span', { class: 'emblem' }, icon(s.icon)),
      h('div', null, h('h1', { id: 'h-subj' }, s.name), h('p', { class: 'lead' }, s.local ? 'Banco importado' : plural(s.questions.length, 'questão', 'questões')))),
    s.description ? h('p', { class: 'desc' }, s.description) : null,
    h('div', { class: 'banner-chips' },
      h('span', null, icon('file-text'), h('b', null, String(s.questions.length)), 'questões'),
      presets.length ? h('span', null, icon('star'), h('b', null, String(presets.length)), presets.length === 1 ? 'predefinição' : 'predefinições') : null,
      topicFacet ? h('span', null, icon('layers'), h('b', null, String(topicFacet.values.length)), 'tópicos principais') : null)));

  /* testes por acabar */
  for (const a of store.activeSessions().filter((x) => x.subject === s.id)) {
    const answered = a.ids.filter((qid) => a.answers[qid] != null).length;
    root.append(h('div', { class: 'side-card', style: { marginTop: 'var(--s4)', display: 'flex', alignItems: 'center', gap: 'var(--s4)', flexWrap: 'wrap' } },
      h('span', { class: 'soft-icon' }, icon('play')),
      h('div', { style: { flex: 1, minWidth: '12rem' } }, h('b', { style: { color: 'var(--ink)' } }, a.title), h('p', { style: { marginTop: 0 } }, `${answered} de ${a.ids.length} respondidas`), h('div', { style: { marginTop: 'var(--s2)', maxWidth: '24rem' } }, bar(answered / a.ids.length))),
      h('a', { class: 'btn btn-primary', href: `#/teste/${a.id}` }, icon('play', 'sm'), 'Continuar')));
  }

  /* números e ação principal */
  root.append(h('div', { class: 'stat-cards section', style: { marginTop: 'var(--s6)' } },
    statCard('circle-check', `${p.seen}`, 'Respondidas', `de ${p.total} questões`),
    statCard('target', p.accuracy == null ? '–' : pct(p.accuracy), 'Respostas certas', p.attempts ? plural(p.attempts, 'resposta dada', 'respostas dadas') : 'Ainda sem respostas'),
    statCard('rotate-ccw', `${wrong.length}`, 'Por rever', 'Erradas na última tentativa'),
    h('a', { class: 'cta-card', href: `#/d/${s.id}/novo` },
      h('span', { class: 'play' }, icon('play')),
      h('span', null, h('b', null, 'Criar teste personalizado'), h('span', null, 'Escolha os tópicos, a quantidade e o formato das questões.')))));

  /* começar já */
  const quick = [
    ['shuffle', 'Teste aleatório', `${Math.min(20, s.questions.length)} questões de todos os tópicos`, () => start('Teste aleatório', pickIds(s.questions, 20, newSeed()))],
    unseen.length && unseen.length < s.questions.length ? ['circle', 'Só questões novas', plural(unseen.length, 'por responder', 'por responder'), () => start('Questões novas', pickIds(unseen, 20, newSeed()))] : null,
    wrong.length ? ['rotate-ccw', 'Rever as que errei', plural(wrong.length, 'questão', 'questões'), () => start('Revisão de erros', pickIds(wrong, 40, newSeed()))] : null,
    starred.length ? ['star', 'Questões marcadas', plural(starred.length, 'questão', 'questões'), () => start('Questões marcadas', starred.map((q) => q.id))] : null,
    ['search', 'Explorar questões', 'Pesquisar e ver respostas', () => ctx.navigate(`#/questoes?d=${s.id}`)],
  ].filter(Boolean);
  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-quick' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-quick' }, icon('play'), 'Começar já')),
    h('div', { class: 'stat-cards' }, quick.map(([ic, title, sub, fn]) => h('button', { class: 'stat-card', type: 'button', onclick: fn },
      h('span', { class: 'soft-icon' }, icon(ic)),
      h('span', null, h('span', { class: 'ttl' }, title), h('small', null, sub)))))));

  /* predefinições */
  if (presets.length) {
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-presets' },
      h('div', { class: 'section-head' }, h('div', null,
        h('h2', { class: 'section-title', id: 'h-presets' }, icon('star'), 'Predefinições da disciplina'),
        h('p', { class: 'section-sub' }, `Testes prontos com foco nos principais assuntos de ${s.name}.`))),
      h('div', { class: 'preset-grid' }, presets.map((pr) => {
        const card = presetCard(ctx, s, pr);
        if (!pr.builtIn) {
          card.querySelector('.foot').append(h('button', {
            class: 'icon-btn del', type: 'button', 'aria-label': `Apagar a predefinição ${pr.name}`,
            onclick: async () => {
              if (await confirmDialog({ title: `Apagar «${pr.name}»?`, confirm: 'Apagar', destructive: true })) { store.removePreset(pr.id); ctx.navigate(`#/d/${s.id}`, { replace: true }); }
            },
          }, icon('trash-2')));
        }
        return card;
      }))));
  }

  /* tópicos */
  if (topicFacet) {
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-topics' },
      h('div', { class: 'section-head' }, h('div', null,
        h('h2', { class: 'section-title', id: 'h-topics' }, icon('sliders-horizontal'), 'Tópicos da disciplina'),
        h('p', { class: 'section-sub' }, 'Toque num tópico para criar um teste só com ele.'))),
      h('div', { class: 'topic-rows' }, topicFacet.values.map((t, i) => {
        const qs = filterQuestions(s.questions, { ...EMPTY_FILTERS, topic: [t.id] });
        if (!qs.length) return null;
        const seen = qs.filter((q) => stats.has(q.id));
        const right = seen.filter((q) => stats.get(q.id).lastScore >= 1).length;
        return h('a', { class: 'topic-row', href: `#/d/${s.id}/novo?t=${encodeURIComponent(t.id)}` },
          h('span', { class: 'dot-icon', 'aria-hidden': 'true' }, String(i + 1)),
          h('span', null,
            h('b', null, t.label),
            seen.length ? h('span', { class: 'row-sub' }, `${right} de ${qs.length} certas na última tentativa`) : null,
            seen.length ? bar(right / qs.length) : null),
          h('span', { class: 'count-pill' }, plural(qs.length, 'questão', 'questões')),
          icon('chevron-right', 'chev'));
      }))));
  }

  /* origem */
  const sourceFacet = s.taxonomy.facets.find((f) => f.id === 'source');
  if (sourceFacet) {
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-src' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'h-src' }, icon('file-text'), 'Origem das questões')),
      h('div', { class: 'topic-rows' }, sourceFacet.values.map((v) => {
        const n = s.questions.filter((q) => (q.tags.source || []).includes(v.id)).length;
        return n ? h('a', { class: 'topic-row', href: `#/d/${s.id}/novo?o=${encodeURIComponent(v.id)}` },
          h('span', { class: 'dot-icon', 'aria-hidden': 'true' }, icon('file-text', 'sm')),
          h('b', null, v.label),
          h('span', { class: 'count-pill' }, plural(n, 'questão', 'questões')),
          icon('chevron-right', 'chev')) : null;
      }))));
  }

  if (s.local) {
    root.append(h('section', { class: 'section' }, h('div', { class: 'group' },
      h('button', {
        class: 'row danger', type: 'button', onclick: async () => {
          if (!await confirmDialog({ title: `Apagar «${s.name}»?`, message: 'O banco importado deixa de estar disponível neste browser. Pode voltar a importar o ficheiro.', confirm: 'Apagar', destructive: true })) return;
          store.removeImport(s.id); forget(s.id); resetCatalog(); toast('Banco importado apagado.'); ctx.navigate('#/');
        },
      }, icon('trash-2'), 'Apagar banco importado'))));
  }
  return root;
}

function statCard(ic, value, label, sub) {
  return h('div', { class: 'stat-card' }, h('span', { class: 'soft-icon' }, icon(ic)), h('div', null, h('b', null, value), h('span', { class: 'lbl' }, label), h('small', null, sub)));
}
