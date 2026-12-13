import { h, icon, bar, plural, pct, confirmDialog, toast, button, subjectTile } from '../ui.js';
import { K, badge, layerCard, banner as kbanner } from '../kumo.js';
import { pageHeader, sectionHead, statCard, list, listRow } from '../components/blocks.js';
import { termLabel, yearLabel } from '../curriculum.js';
import * as store from '../store.js';
import { loadSubject, resetCatalog, forget } from '../data.js';
import { createSession, pickIds, newSeed, subjectProgress, filterQuestions, EMPTY_FILTERS } from '../engine.js';
import { presetCard } from './home.js';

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

  root.append(button({ variant: 'ghost', size: 'sm', icon: 'caret-left', href: s.year ? `#/?ano=${s.year}` : '#/', class: 'backlink' }, s.year ? yearLabel(s.year) : 'Início'));

  /* cabeçalho */
  root.append(pageHeader({
    id: 'h-subj',
    cover: { color: s.color, pattern: s.pattern },
    tile: subjectTile(s, 'xl'),
    kicker: termLabel(s) || 'Disciplina',
    title: s.name,
    sub: s.description || null,
    actions: [
      button({ variant: 'secondary', icon: 'magnifying-glass', href: `#/questoes?d=${s.id}` }, 'Explorar questões'),
      button({ variant: 'primary', icon: 'sliders-horizontal', href: `#/d/${s.id}/novo` }, 'Criar teste'),
    ],
  }));
  root.append(h('div', { class: 'chip-line' },
    badge('secondary', icon('file-text'), plural(s.questions.length, 'questão', 'questões')),
    topicFacet ? badge('secondary', icon('stack'), plural(topicFacet.values.length, 'tópico principal', 'tópicos principais')) : null,
    presets.length ? badge('secondary', icon('star'), plural(presets.length, 'predefinição', 'predefinições')) : null));

  /* testes por acabar */
  for (const a of store.activeSessions().filter((x) => x.subject === s.id)) {
    const answered = a.ids.filter((qid) => a.answers[qid] != null).length;
    root.append(kbanner({ variant: 'default', icon: 'play', class: 'resume' },
      h('div', { class: 'resume-text' }, h('b', null, `Teste em curso: ${a.title}`), h('span', null, `${answered} de ${a.ids.length} respondidas`)),
      h('div', { class: 'resume-actions' },
        button({
          variant: 'ghost', icon: 'trash', class: 'discard', onclick: async () => {
            if (await confirmDialog({ title: 'Descartar este teste?', message: 'As respostas já corrigidas continuam nas estatísticas.', confirm: 'Descartar', destructive: true })) {
              store.deleteSession(a.id); toast('Teste descartado.'); ctx.navigate(`#/d/${s.id}`, { replace: true });
            }
          },
        }, 'Descartar'),
        button({ variant: 'primary', icon: 'play', href: `#/teste/${a.id}` }, 'Continuar'))));
  }

  /* números */
  root.append(h('div', { class: 'stat-row' },
    statCard({ label: 'Respondidas', icon: 'check-circle', value: `${p.seen}`, sub: `de ${p.total} questões` }),
    statCard({ label: 'Certas', icon: 'target', value: p.accuracy == null ? '–' : pct(p.accuracy), sub: p.attempts ? plural(p.attempts, 'resposta dada', 'respostas dadas') : 'Ainda sem respostas' }),
    statCard({ label: 'Por rever', icon: 'arrow-counter-clockwise', value: `${wrong.length}`, sub: 'Erradas na última tentativa' })));

  const mainCol = h('div');
  const aside = h('aside', { class: 'side-col' });

  /* começar já */
  const quick = [
    ['shuffle', 'Teste aleatório', `${Math.min(20, s.questions.length)} questões de todos os tópicos`, () => start('Teste aleatório', pickIds(s.questions, 20, newSeed()))],
    unseen.length && unseen.length < s.questions.length ? ['circle', 'Só questões novas', plural(unseen.length, 'por responder', 'por responder'), () => start('Questões novas', pickIds(unseen, 20, newSeed()))] : null,
    wrong.length ? ['arrow-counter-clockwise', 'Rever as que errei', plural(wrong.length, 'questão', 'questões'), () => start('Revisão de erros', pickIds(wrong, 40, newSeed()))] : null,
    starred.length ? ['star', 'Questões marcadas', plural(starred.length, 'questão', 'questões'), () => start('Questões marcadas', starred.map((q) => q.id))] : null,
  ].filter(Boolean);
  aside.append(layerCard({ title: h('span', { class: 'kcard-title' }, icon('play'), 'Começar já'), class: 'side-card', bodyClass: 'flush' },
    list(quick.map(([ic, title, sub, fn]) => listRow({ onclick: fn, lead: h('span', { class: 'row-icon' }, icon(ic)), title, sub })))));

  /* predefinições */
  if (presets.length) {
    mainCol.append(h('section', { 'aria-labelledby': 'h-presets' },
      sectionHead({ title: 'Predefinições', id: 'h-presets', sub: `Testes prontos com foco nos principais assuntos de ${s.name}.` }),
      h('div', { class: 'preset-grid' }, presets.map((pr) => {
        const card = presetCard(ctx, s, pr);
        if (!pr.builtIn) {
          card.querySelector('.foot').append(button({
            variant: 'ghost', square: true, icon: 'trash', class: 'del', 'aria-label': `Apagar a predefinição ${pr.name}`,
            onclick: async () => {
              if (await confirmDialog({ title: `Apagar «${pr.name}»?`, confirm: 'Apagar', destructive: true })) { store.removePreset(pr.id); ctx.navigate(`#/d/${s.id}`, { replace: true }); }
            },
          }));
        }
        return card;
      }))));
  }

  /* tópicos */
  if (topicFacet) {
    mainCol.append(h('section', { class: presets.length ? 'section' : null, 'aria-labelledby': 'h-topics' },
      sectionHead({ title: 'Tópicos', id: 'h-topics', sub: 'Toque num tópico para criar um teste só com ele.' }),
      layerCard({ tag: 'div', bodyClass: 'flush' }, list(topicFacet.values.map((t, i) => {
        const qs = filterQuestions(s.questions, { ...EMPTY_FILTERS, topic: [t.id] });
        if (!qs.length) return null;
        const seen = qs.filter((q) => stats.has(q.id));
        const right = seen.filter((q) => stats.get(q.id).lastScore >= 1).length;
        return listRow({
          href: `#/d/${s.id}/novo?t=${encodeURIComponent(t.id)}`, cls: 'topic-row',
          lead: h('span', { class: 'row-num', 'aria-hidden': 'true' }, String(i + 1)),
          title: t.label,
          sub: seen.length ? `${right} de ${qs.length} certas na última tentativa` : null,
          trail: h('span', { class: 'topic-trail' }, seen.length ? bar(right / qs.length) : null, badge('secondary', plural(qs.length, 'questão', 'questões'))),
        });
      }).filter(Boolean)))));
  }

  /* origem */
  const sourceFacet = s.taxonomy.facets.find((f) => f.id === 'source');
  if (sourceFacet) {
    const rows = sourceFacet.values.map((v) => {
      const n = s.questions.filter((q) => (q.tags.source || []).includes(v.id)).length;
      return n ? listRow({ href: `#/d/${s.id}/novo?o=${encodeURIComponent(v.id)}`, lead: h('span', { class: 'row-icon' }, icon('file-text')), title: v.label, trail: badge('secondary', String(n)) }) : null;
    }).filter(Boolean);
    if (rows.length) aside.append(layerCard({ title: h('span', { class: 'kcard-title' }, icon('file-text'), 'Origem das questões'), class: 'side-card', bodyClass: 'flush' }, list(rows)));
  }

  if (s.local) {
    aside.append(layerCard({ title: h('span', { class: 'kcard-title' }, icon('folder-open'), 'Banco importado'), class: 'side-card' },
      h('p', { class: K.text.secondary }, 'Este banco existe só neste browser.'),
      button({
        variant: 'destructive', icon: 'trash', class: 'block', onclick: async () => {
          if (!await confirmDialog({ title: `Apagar «${s.name}»?`, message: 'O banco importado deixa de estar disponível neste browser. Pode voltar a importar o ficheiro.', confirm: 'Apagar', destructive: true })) return;
          store.removeImport(s.id); forget(s.id); resetCatalog(); toast('Banco importado apagado.'); ctx.navigate('#/');
        },
      }, 'Apagar banco importado')));
  }
  root.append(h('div', { class: 'layout-2 section' }, mainCol, aside));
  return root;
}
