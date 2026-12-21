import { h, icon, plural, sheet, toast, button } from '../ui.js';
import { K, input as kinput, banner as kbanner, empty as kempty } from '../kumo.js';
import { pageHeader } from '../components/blocks.js';
import * as store from '../store.js';
import { loadCatalog, loadSubject, FORMATS, formatOf, topicPath, loadCurriculum } from '../data.js';
import { groupSubjects } from '../curriculum.js';
import { filterQuestions, filtersFromParams, filtersToParams, normQuery, createSession, pickIds, newSeed } from '../engine.js';
import { filterPanel } from '../components/filters.js';
import { renderQuestion, copyButton } from '../components/question.js';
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
  const head = pageHeader({ title: 'Questões', sub: ' ' });
  const titleSub = head.querySelector('.page-sub');
  root.append(head);

  const subjectSelect = h('select', { class: `${K.input.base} kselect`, 'aria-label': 'Disciplina' },
    h('option', { value: '' }, 'Todas as disciplinas'),
    groupSubjects(await loadCurriculum(), catalog).map((g) => h('optgroup', { label: g.label },
      g.subjects.map((c) => h('option', { value: c.id, selected: c.id === subjectId }, c.name)))));
  const search = kinput({ type: 'search', placeholder: 'Pesquisar no texto das questões', value: f.q || '', autocomplete: 'off', 'aria-label': 'Pesquisar no texto das questões' });
  const filterBtn = button({ variant: 'secondary', icon: 'sliders-horizontal', class: 'filter-btn', onclick: () => openFilterSheet() }, 'Filtros');
  const listWrap = h('div');
  const aside = h('aside');
  const startRow = h('div');

  root.append(h('div', { class: 'toolbar' },
    h('label', { class: 'search-field' }, icon('magnifying-glass'), search),
    h('span', { class: 'select-field' }, subjectSelect, icon('caret-down')), filterBtn));
  root.append(h('div', { class: 'browse' }, aside, h('div', null, startRow, listWrap)));

  let limit = PAGE;
  const syncUrl = () => {
    const p = filtersToParams(f);
    if (subjectId) p.set('d', subjectId);
    history.replaceState({ ...history.state, keepScroll: true }, '', `#/questoes${p.toString() ? `?${p}` : ''}`);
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
      kbanner({ icon: 'info', class: 'scope-note' }, 'Escolha uma disciplina para filtrar por tópico e origem.'),
      filterPanel({ subject: null, questions, filters: f, onChange: () => { limit = PAGE; drawList(); } })));
    drawList();
  }

  function subjectOf(q) { return all.find((s) => s.byId.has(q.id)); }

  function drawList() {
    syncUrl();
    const found = filterQuestions(questions, f);
    titleSub.textContent = `${plural(found.length, 'questão', 'questões')}${found.length !== questions.length ? ` de ${questions.length}` : ''}`;
    startRow.replaceChildren(...[found.length && subject ? h('div', { class: 'start-strip' },
      h('span', null, `Fazer um teste com ${found.length > 40 ? '40 destas' : found.length === 1 ? 'esta questão' : `estas ${found.length}`}`),
      button({
        variant: 'primary', icon: 'play', onclick: () => {
          const ids = pickIds(found, Math.min(40, found.length), newSeed());
          const sess = createSession({ subject: subject.id, title: f.q ? `Pesquisa: ${f.q}` : 'Teste do explorador', ids, config: { filters: structuredClone(f), n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0 } });
          ctx.navigate(`#/teste/${sess.id}`);
        },
      }, 'Começar')) : null].filter(Boolean));
    if (!found.length) {
      listWrap.replaceChildren(kempty({ icon: 'magnifying-glass', heading: 'h2', title: 'Nenhuma questão encontrada', text: f.q ? 'Experimente outras palavras ou limpe os filtros.' : 'Experimente limpar alguns filtros.' }));
      return;
    }
    const terms = normQuery(f.q).split(/\s+/).filter((t) => t.length > 1);
    const group = h('div', { class: `${K.layerCard.root} qlist` }, found.slice(0, limit).map((q) => qRow(q, subjectOf(q), terms)));
    listWrap.replaceChildren(...[group,
      found.length > limit ? h('div', { class: 'more' },
        button({ variant: 'secondary', onclick: () => { limit += PAGE; drawList(); } }, `Mostrar mais ${Math.min(PAGE, found.length - limit)}`),
        h('p', { class: K.text.secondary }, `A mostrar ${limit} de ${found.length}`)) : null].filter(Boolean));
  }

  function qRow(q, s, terms) {
    const st = store.statusOf(q.id);
    const starred = store.isStarred(q.id);
    const body = h('div', { class: 'qdetail' });
    let revealed = false;
    const det = h('details', { class: 'qitem' },
      h('summary', { class: 'klist-row' },
        h('span', { class: 'grow' },
          h('span', { class: 'qrow-text', html: highlight(plain(q.prompt), terms) }),
          h('span', { class: 'qrow-meta' },
            !subject ? h('span', null, s.name) : null,
            h('span', null, (q.tags.topic || []).map((t) => topicPath(s, t)).join('; ')),
            h('span', null, FORMATS[formatOf(q)]),
            q._rep ? h('span', { class: 'state rep' }, icon('repeat'), `Saiu em ${q._rep.n} exames`) : null,
            st === 'right' ? h('span', { class: 'state ok' }, icon('check-circle'), 'Certa') : st === 'wrong' ? h('span', { class: 'state bad' }, icon('x-circle'), 'Errada') : null,
            starred ? h('span', { class: 'state star' }, icon('star-fill'), 'Marcada') : null)),
        icon('caret-down', 'chev')),
      body);
    const drawBody = () => {
      body.replaceChildren(
        renderQuestion({ q, subject: s, seed: 0, reveal: revealed, showMeta: false, immediate: false, onAnswer: () => {} }),
        h('div', { class: 'btn-row qdetail-actions' },
          revealed ? null : button({ variant: 'secondary', icon: 'eye', onclick: () => { revealed = true; drawBody(); } }, 'Mostrar resposta'),
          copyButton({ q, subject: s, seed: 0, reveal: revealed }, { class: 'q-copy-row' }),
          button({
            variant: 'secondary', icon: store.isStarred(q.id) ? 'star-fill' : 'star', class: 'star-btn', 'aria-pressed': String(store.isStarred(q.id)),
            onclick: () => { const on = store.toggleStar(q.id); toast(on ? 'Marcada.' : 'Desmarcada.'); drawBody(); },
          }, store.isStarred(q.id) ? 'Desmarcar' : 'Marcar'),
          h('span', { class: `${K.text['mono-secondary']} qid` }, q.id)));
      body.querySelectorAll('.choice, .blank, .order button, input.open-input, .word').forEach((el) => { el.disabled = true; });
      body.querySelectorAll('.choice').forEach((el) => { el.setAttribute('aria-disabled', 'true'); el.removeAttribute('tabindex'); });
    };
    det.addEventListener('toggle', () => { if (det.open && !body.childElementCount) drawBody(); });
    return det;
  }

  function openFilterSheet() {
    const scopeQs = questions;
    sheet({
      title: 'Filtros', grouped: true, closeLabel: 'OK',
      body: subject ? filterPanel({ subject, questions: scopeQs, filters: f, onChange: () => { limit = PAGE; } })
        : h('div', null, kbanner({ icon: 'info', class: 'scope-note' }, 'Escolha uma disciplina para filtrar por tópico e origem.'), filterPanel({ subject: null, questions: scopeQs, filters: f, onChange: () => { limit = PAGE; } })),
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
