import { h, icon, bar, plural, pct, confirmDialog, toast, button, subjectTile } from '../ui.js';
import { K, badge, layerCard, banner as kbanner } from '../kumo.js';
import { pageHeader, sectionHead, list, listRow, progressPanel } from '../components/blocks.js';
import { termLabel, yearLabel } from '../curriculum.js';
import * as store from '../store.js';
import { prune } from '../images.js';
import { loadSubject, subjectMeta, isLoaded, resetCatalog, forget, label } from '../data.js';
import { createSession, pickIds, newSeed, subjectProgress, filterQuestions, canonicalOrder, isDue, weakTopics, EMPTY_FILTERS } from '../engine.js';
import { presetCard, resumeNote, discardButton, startWeak, REVIEW_MAX } from './home.js';

export default async function subjectView(ctx) {
  const [id] = ctx.params;
  const meta = isLoaded(id) ? null : await subjectMeta(id);
  if (!meta || meta.local || !meta.count) return renderSubject(ctx, await loadSubject(id));
  // Primeira visita com questões por descarregar: a capa (que só precisa do
  // catálogo) aparece logo, e o resto entra quando as questões chegarem.
  ctx.setTitle(meta.name);
  ctx.setAccent(meta);
  const holder = h('div', { 'aria-busy': 'true' }, ...subjectHead(meta),
    h('div', { class: 'skeleton', style: { marginTop: 'var(--s6)', minHeight: '18rem' }, 'aria-label': 'A carregar as questões' }));
  loadSubject(id).then(async (s) => {
    if (!ctx.isCurrent()) return;
    const node = await renderSubject(ctx, s);
    if (!ctx.isCurrent()) return;
    const focused = holder.contains(document.activeElement);
    holder.replaceWith(node);
    if (focused) node.querySelector('h1')?.focus({ preventScroll: true });
  }).catch(() => {
    if (!ctx.isCurrent()) return;
    holder.lastElementChild.replaceWith(kbanner({ variant: 'error', icon: 'warning' }, 'Não foi possível carregar as questões. Verifique a ligação e recarregue a página.'));
    holder.removeAttribute('aria-busy');
  });
  return holder;
}

/* Ligação de volta e capa: iguais com e sem as questões carregadas. */
function subjectHead(s) {
  const n = s.questions ? s.questions.length : s.count || 0;
  return [
    button({ variant: 'ghost', size: 'sm', icon: 'caret-left', href: s.year ? `#/?ano=${s.year}` : '#/', class: 'backlink' }, s.year ? yearLabel(s.year) : 'Início'),
    pageHeader({
      id: 'h-subj',
      cover: { color: s, pattern: s.pattern },
      tile: subjectTile(s, 'xl'),
      kicker: termLabel(s) || 'Disciplina',
      title: s.name,
      sub: s.description || null,
      actions: n ? [
        button({ variant: 'secondary', icon: 'magnifying-glass', href: `#/questoes?d=${s.id}` }, 'Explorar questões'),
        button({ variant: 'primary', icon: 'sliders-horizontal', href: `#/d/${s.id}/novo` }, 'Criar teste'),
      ] : null,
    }),
  ];
}

async function renderSubject(ctx, s) {
  ctx.setTitle(s.name);
  ctx.setAccent(s);
  const root = h('div');
  const p = subjectProgress(s);
  const stats = store.questionStats();
  const wrong = s.questions.filter((q) => store.statusOf(q.id) === 'wrong');
  const starred = s.questions.filter((q) => store.isStarred(q.id));
  const unseen = s.questions.filter((q) => !stats.has(q.id));
  const due = s.questions.filter((q) => isDue(q.id));
  const weak = weakTopics(s);
  const topicFacet = s.taxonomy.facets.find((f) => f.id === 'topic');
  const presets = [...(s.presets || []).map((x) => ({ ...x, builtIn: true })), ...store.userPresets(s.id)];
  // `picked`: questões escolhidas a dedo (revisão, erradas, marcadas), que os
  // filtros não descrevem; o resultado não oferece «Novo teste igual».
  const start = (title, ids, picked = true) => {
    const sess = createSession({ subject: s.id, title, ids, config: { filters: EMPTY_FILTERS, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0, picked } });
    ctx.navigate(`#/teste/${sess.id}`);
  };

  /* cabeçalho */
  root.append(...subjectHead(s));
  if (!s.questions.length) {
    // Disciplina em preparação: só a identidade e a descrição.
    root.append(h('div', { class: 'section' }, layerCard({ title: h('span', { class: 'kcard-title' }, icon('folder-simple'), 'Em preparação') },
      h('p', null, `${s.name} ainda não tem questões. Quando forem acrescentadas aparecem aqui os tópicos, as predefinições e o seu progresso.`))));
    return root;
  }
  root.append(h('div', { class: 'chip-line' },
    badge('secondary', icon('file-text'), plural(s.questions.length, 'questão', 'questões')),
    topicFacet ? badge('secondary', icon('stack'), plural(topicFacet.values.length, 'tópico principal', 'tópicos principais')) : null,
    presets.length ? badge('secondary', icon('star'), plural(presets.length, 'predefinição', 'predefinições')) : null));

  /* testes por acabar */
  for (const a of store.activeSessions().filter((x) => x.subject === s.id)) {
    root.append(kbanner({ variant: 'default', icon: 'play', class: 'resume' },
      resumeNote(a),
      h('div', { class: 'resume-actions' },
        discardButton(ctx, a, `#/d/${s.id}`),
        button({ variant: 'primary', icon: 'play', href: `#/teste/${a.id}` }, 'Continuar'))));
  }

  /* progresso */
  const progress = progressPanel({
    seen: p.seen, total: p.total,
    cells: p.attempts ? [
      ['target', pct(p.accuracy), 'certas'],
      ['calendar-dots', String(due.length), 'para rever hoje', due.length ? 'warn' : null],
      ['star', String(starred.length), starred.length === 1 ? 'marcada' : 'marcadas'],
    ] : [],
    empty: 'Ainda não respondeu a questões desta disciplina.',
  });

  const mainCol = h('div', { class: 'home-main' });
  const aside = h('aside', { class: 'side-col' });

  /* começar já */
  const quick = [
    due.length ? ['calendar-dots', 'Rever hoje', plural(due.length, 'questão para rever', 'questões para rever'), () => start('Revisão de hoje', canonicalOrder(due.slice(0, REVIEW_MAX).map((q) => q.id), newSeed()))] : null,
    ['shuffle', 'Teste aleatório', `${Math.min(20, s.questions.length)} questões de todos os tópicos`, () => start('Teste aleatório', pickIds(s.questions, 20, newSeed()), false)],
    unseen.length && unseen.length < s.questions.length ? ['circle', 'Só questões novas', plural(unseen.length, 'por responder', 'por responder'), () => start('Questões novas', pickIds(unseen, 20, newSeed()))] : null,
    wrong.length ? ['arrow-counter-clockwise', 'Rever as que errei', plural(wrong.length, 'questão', 'questões'), () => start('Revisão de erros', pickIds(wrong, 40, newSeed()))] : null,
    starred.length ? ['star', 'Questões marcadas', plural(starred.length, 'questão', 'questões'), () => start('Questões marcadas', starred.map((q) => q.id))] : null,
  ].filter(Boolean);
  const now = h('div', { class: 'side-col now-col' }, layerCard({ title: h('span', { class: 'kcard-title' }, icon('play'), 'Começar já'), class: 'side-card', bodyClass: 'flush' },
    list(quick.map(([ic, title, sub, fn]) => listRow({ onclick: fn, lead: h('span', { class: 'row-icon' }, icon(ic)), title, sub })))));

  /* pontos fracos: os tópicos com mais erros na última tentativa */
  if (weak.length) {
    now.append(layerCard({ title: h('span', { class: 'kcard-title' }, icon('target'), 'Pontos fracos'), class: 'side-card weak-card', bodyClass: 'flush' },
      list(weak.map((t) => listRow({
        href: `#/d/${s.id}/novo?t=${encodeURIComponent(t.id)}`, title: label(s, 'topic', t.id),
        sub: `${t.right} de ${t.n} certas`, trail: bar(t.right / t.n, 'success'),
      }))),
      h('div', { class: 'card-foot' }, button({ variant: 'secondary', class: 'block', icon: 'play', onclick: () => startWeak(ctx, s, weak.map((t) => t.id)) }, 'Treinar pontos fracos'))));
  }

  /* predefinições */
  if (presets.length) {
    mainCol.append(h('section', { 'aria-labelledby': 'h-presets' },
      sectionHead({ title: 'Predefinições', id: 'h-presets', icon: 'star', sub: `Testes prontos com foco nos principais assuntos de ${s.name}.` }),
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
      sectionHead({ title: 'Tópicos', id: 'h-topics', icon: 'stack', sub: 'Toque num tópico para criar um teste só com ele.' }),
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
          store.removeImport(s.id); forget(s.id); resetCatalog(); prune(store.imports()); toast('Banco importado apagado.'); ctx.navigate('#/');
        },
      }, 'Apagar banco importado')));
  }
  root.append(h('div', { class: 'home-grid has-now section' }, progress, now, mainCol, aside.childElementCount ? aside : null));
  return root;
}
