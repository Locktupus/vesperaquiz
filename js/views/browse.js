import { h, icon, plural, sheet, toast } from '../ui.js';
import * as store from '../store.js';
import { loadCatalog, loadSubject, FORMATS, formatOf, topicPath } from '../data.js';
import { filterQuestions, filtersFromParams, filtersToParams, normQuery, createSession, pickIds, newSeed } from '../engine.js';
import { filterPanel } from '../components/filters.js';
import { renderQuestion } from '../components/question.js';
import { plain } from '../md.js';
import { esc } from '../ui.js';

const PAGE = 40;

export default async function browse(ctx) {
  ctx.setTitle('Questões');
  const catalog = await loadCatalog();
  let subjectId = ctx.query.get('d') && catalog.some((c) => c.id === ctx.query.get('d')) ? ctx.query.get('d') : null;
  const f = filtersFromParams(ctx.query);
  let subject = null, questions = [], all = [];

  const root = h('div');
  const titleSub = h('p', { class: 'title-sub' });
  root.append(h('div', { class: 'titlebar' }, h('div', null, h('h1', { class: 'large-title' }, 'Questões'), titleSub)));

  const subjectSelect = h('select', { class: 'field', 'aria-label': 'Disciplina', style: { width: 'auto', minWidth: '14rem' } },
    h('option', { value: '' }, 'Todas as disciplinas'),
    catalog.map((c) => h('option', { value: c.id, selected: c.id === subjectId }, c.name)));
  const search = h('input', { type: 'search', placeholder: 'Pesquisar no texto das questões', value: f.q || '', autocomplete: 'off', 'aria-label': 'Pesquisar no texto das questões' });
  const filterBtn = h('button', { class: 'btn btn-gray filter-btn', type: 'button', onclick: () => openFilterSheet() }, icon('sliders-horizontal', 'sm'), 'Filtros');
  const listWrap = h('div');
  const aside = h('aside');
  const startRow = h('div');

  root.append(h('div', { class: 'toolbar' },
    h('label', { class: 'search' }, icon('search', 'sm'), search),
    subjectSelect, filterBtn));
  root.append(h('div', { class: 'browse' }, aside, h('div', null, startRow, listWrap)));

  let limit = PAGE;
  const syncUrl = () => {
    const p = filtersToParams(f);
    if (subjectId) p.set('d', subjectId);
    history.replaceState({ keepScroll: true }, '', `#/questoes${p.toString() ? `?${p}` : ''}`);
  };

  async function loadScope() {
    listWrap.replaceChildren(h('div', { class: 'skeleton' }));
    if (subjectId) {
      subject = await loadSubject(subjectId);
      questions = subject.questions;
      all = [subject];
    } else {
      subject = null;
      all = await Promise.all(catalog.map((c) => loadSubject(c.id)));
      questions = all.flatMap((s) => s.questions);
      for (const k of ['topic', 'area', 'source']) f[k] = [];
    }
    aside.replaceChildren(subject ? filterPanel({ subject, questions, filters: f, onChange: () => { limit = PAGE; drawList(); } }) : h('div', null,
      h('p', { class: 'muted small', style: { padding: 'var(--s4)' } }, 'Escolha uma disciplina para filtrar por tópico e origem.'),
      filterPanel({ subject: null, questions, filters: f, onChange: () => { limit = PAGE; drawList(); } })));
    drawList();
  }

  function subjectOf(q) { return all.find((s) => s.byId.has(q.id)); }

  function drawList() {
    syncUrl();
    const found = filterQuestions(questions, f);
    titleSub.textContent = `${plural(found.length, 'questão', 'questões')}${found.length !== questions.length ? ` de ${questions.length}` : ''}`;
    startRow.replaceChildren(...[found.length && subject ? h('div', { class: 'card', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--s3)', marginBottom: 'var(--s3)', flexWrap: 'wrap' } },
      h('span', null, `Fazer um teste com ${found.length > 40 ? '40 destas' : found.length === 1 ? 'esta questão' : `estas ${found.length}`}`),
      h('button', {
        class: 'btn btn-primary', type: 'button', onclick: () => {
          const ids = pickIds(found, Math.min(40, found.length), newSeed());
          const sess = createSession({ subject: subject.id, title: f.q ? `Pesquisa: ${f.q}` : 'Teste do explorador', ids, config: { filters: structuredClone(f), n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0 } });
          ctx.navigate(`#/teste/${sess.id}`);
        },
      }, icon('play', 'sm'), 'Começar')) : null].filter(Boolean));
    if (!found.length) {
      listWrap.replaceChildren(h('div', { class: 'empty' }, icon('search'), h('h3', null, 'Nenhuma questão encontrada'), h('p', null, f.q ? 'Experimente outras palavras ou limpe os filtros.' : 'Experimente limpar alguns filtros.')));
      return;
    }
    const terms = normQuery(f.q).split(/\s+/).filter((t) => t.length > 1);
    const group = h('div', { class: 'group qlist' }, found.slice(0, limit).map((q) => qRow(q, subjectOf(q), terms)));
    listWrap.replaceChildren(...[group,
      found.length > limit ? h('div', { style: { textAlign: 'center', marginTop: 'var(--s4)' } },
        h('button', { class: 'btn btn-gray', type: 'button', onclick: () => { limit += PAGE; drawList(); } }, `Mostrar mais ${Math.min(PAGE, found.length - limit)}`),
        h('p', { class: 'muted small', style: { marginTop: 'var(--s2)' } }, `A mostrar ${limit} de ${found.length}`)) : null].filter(Boolean));
  }

  function qRow(q, s, terms) {
    const st = store.statusOf(q.id);
    const starred = store.isStarred(q.id);
    const body = h('div', { class: 'qdetail' });
    let revealed = false;
    const det = h('details', { class: 'row-wrap' },
      h('summary', { class: 'row', style: { cursor: 'pointer', listStyle: 'none' } },
        h('span', { class: 'grow' },
          h('span', { class: 'qrow-text', html: highlight(plain(q.prompt), terms) }),
          h('span', { class: 'qrow-meta' },
            !subject ? h('span', null, s.name) : null,
            h('span', null, (q.tags.topic || []).map((t) => topicPath(s, t)).join('; ')),
            h('span', null, FORMATS[formatOf(q)]),
            st === 'right' ? h('span', { class: 'state ok' }, icon('circle-check'), 'Certa') : st === 'wrong' ? h('span', { class: 'state bad' }, icon('circle-x'), 'Errada') : null,
            starred ? h('span', { class: 'state', style: { color: 'var(--warning)' } }, icon('star'), 'Marcada') : null)),
        icon('chevron-down', 'chev')),
      body);
    const drawBody = () => {
      body.replaceChildren(
        renderQuestion({ q, subject: s, seed: 0, reveal: revealed, showMeta: false, immediate: false, onAnswer: () => {} }),
        h('div', { class: 'btn-row', style: { marginTop: 'var(--s4)' } },
          revealed ? null : h('button', { class: 'btn btn-tinted', type: 'button', onclick: () => { revealed = true; drawBody(); } }, icon('eye', 'sm'), 'Mostrar resposta'),
          h('button', {
            class: 'btn btn-gray', type: 'button', 'aria-pressed': String(store.isStarred(q.id)),
            onclick: () => { const on = store.toggleStar(q.id); toast(on ? 'Marcada.' : 'Desmarcada.'); drawBody(); },
          }, icon('star', 'sm'), store.isStarred(q.id) ? 'Desmarcar' : 'Marcar'),
          h('span', { class: 'muted small', style: { alignSelf: 'center' } }, q.id)));
      body.querySelectorAll('.choice, .blank, .order button, input.field').forEach((el) => { el.disabled = true; });
    };
    det.addEventListener('toggle', () => { if (det.open && !body.childElementCount) drawBody(); });
    return det;
  }

  function openFilterSheet() {
    const scopeQs = questions;
    sheet({
      title: 'Filtros', grouped: true, closeLabel: 'OK',
      body: subject ? filterPanel({ subject, questions: scopeQs, filters: f, onChange: () => { limit = PAGE; } })
        : h('div', null, h('p', { class: 'muted small' }, 'Escolha uma disciplina para filtrar por tópico e origem.'), filterPanel({ subject: null, questions: scopeQs, filters: f, onChange: () => { limit = PAGE; } })),
      onClose: () => { aside.replaceChildren(); loadScope(); },
    });
  }

  let t;
  search.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { f.q = search.value; limit = PAGE; drawList(); }, 200); });
  subjectSelect.addEventListener('change', () => { subjectId = subjectSelect.value || null; limit = PAGE; loadScope(); });

  await loadScope();
  return root;
}

function highlight(text, terms) {
  let out = esc(text);
  if (!terms.length) return out;
  const fold = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const folded = fold(text);
  const marks = [];
  for (const t of terms) { let i = folded.indexOf(t); while (i >= 0) { marks.push([i, i + t.length]); i = folded.indexOf(t, i + t.length); } }
  if (!marks.length) return out;
  marks.sort((a, b) => a[0] - b[0]);
  let res = '', pos = 0;
  for (const [a, b] of marks) { if (a < pos) continue; res += esc(text.slice(pos, a)) + `<mark>${esc(text.slice(a, b))}</mark>`; pos = b; }
  return res + esc(text.slice(pos));
}
