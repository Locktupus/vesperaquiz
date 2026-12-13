import { h, icon, segmented, stepper, toggleSwitch, plural, sheet, toast, copyText, button, subjectTile } from '../ui.js';
import { K, layerCard, input as kinput, field } from '../kumo.js';
import { pageHeader } from '../components/blocks.js';
import { termLabel } from '../curriculum.js';
import * as store from '../store.js';
import { loadSubject, label, topicPath } from '../data.js';
import { filterQuestions, filtersFromParams, filtersToParams, createSession, pickIds, newSeed, EMPTY_FILTERS } from '../engine.js';
import { filterPanel } from '../components/filters.js';

const defaultTimer = (n) => Math.max(5, Math.round((n * 1.5) / 5) * 5);

export default async function builder(ctx) {
  const [id] = ctx.params;
  const s = await loadSubject(id);
  ctx.setTitle(`Novo teste, ${s.name}`);
  ctx.actionBar(true);
  ctx.setAccent(s.color);

  /* estado inicial: predefinição, ligação partilhada ou vazio */
  let q = ctx.query;
  let presetName = null;
  if (q.get('preset')) {
    const p = [...(s.presets || []), ...store.userPresets(s.id)].find((x) => x.id === q.get('preset'));
    if (p) {
      presetName = p.name;
      q = filtersToParams({ ...EMPTY_FILTERS, ...p.filters });
      q.set('n', p.n || 20); q.set('m', p.mode || 'treino');
      if (p.timer) q.set('tm', p.timer);
      if (p.feedback) q.set('c', p.feedback);
      q.set('nome', p.name);
    }
  }
  presetName = presetName || q.get('nome');
  const f = filtersFromParams(q);
  const cfg = {
    n: Math.max(1, +q.get('n') || 20),
    mode: q.get('m') === 'exame' ? 'exame' : 'treino',
    feedback: q.get('c') === 'fim' || (q.get('m') === 'exame' && q.get('c') !== 'imediata') ? 'fim' : 'imediato',
    timer: Math.max(0, +q.get('tm') || 0),
    seed: q.get('s') ? +q.get('s') : null,
  };
  if (!q.get('tm') && cfg.mode === 'exame' && !q.get('preset')) cfg.timer = 0;

  const syncUrl = () => {
    const p = filtersToParams(f);
    p.set('n', cfg.n); p.set('m', cfg.mode); p.set('c', cfg.feedback === 'fim' ? 'fim' : 'imediata');
    if (cfg.timer) p.set('tm', cfg.timer);
    if (cfg.seed != null) p.set('s', cfg.seed);
    if (presetName) p.set('nome', presetName);
    history.replaceState({ keepScroll: true }, '', `#/d/${s.id}/novo?${p}`);
  };

  const root = h('div');
  root.append(button({ variant: 'ghost', size: 'sm', icon: 'caret-left', href: `#/d/${s.id}`, class: 'backlink' }, s.name));
  root.append(pageHeader({
    tile: subjectTile(s, 'lg'), kicker: [s.name, termLabel(s, true)].filter(Boolean).join(' · '), title: presetName || 'Novo teste',
    sub: `Escolha o que entra no teste. Há ${plural(s.questions.length, 'questão', 'questões')} nesta disciplina.`,
  }));

  const countEl = h('span', { class: 'summary-num', 'aria-live': 'polite' });
  const countLabel = h('span', { class: 'muted' });
  const startBtns = [];
  const nStepper = stepper({ value: cfg.n, min: 1, max: 999, label: 'Número de questões', onChange: (v) => { cfg.n = v; update(); } });
  const quick = h('div', { class: 'quick-n' });
  const timerRow = h('div');

  const pool = () => filterQuestions(s.questions, f);
  const update = () => {
    const n = pool().length;
    countEl.textContent = n;
    countLabel.textContent = n === 1 ? 'questão corresponde aos filtros' : 'questões correspondem aos filtros';
    nStepper.setMax(Math.max(1, n));
    const take = Math.min(cfg.n, n);
    quick.replaceChildren(...[...[10, 20, 40].filter((x) => x < n).map((x) => button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(cfg.n === x), onclick: () => { nStepper.setValue(x); } }, String(x))),
      n ? button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(cfg.n >= n), onclick: () => nStepper.setValue(n) }, `Todas (${n})`) : null].filter(Boolean));
    startBtns.forEach((b) => {
      b.disabled = n === 0;
      b.querySelector('.start-label').textContent = n === 0 ? 'Nenhuma questão' : `Começar com ${plural(take, 'questão', 'questões')}`;
    });
    drawTimer();
    syncUrl();
  };

  function drawTimer() {
    timerRow.replaceChildren(...[
      h('div', { class: 'option-row' }, h('span', { id: 'lbl-timer' }, 'Tempo limite'),
        toggleSwitch({ checked: cfg.timer > 0, label: 'Tempo limite', onChange: (on) => { cfg.timer = on ? defaultTimer(Math.min(cfg.n, pool().length)) : 0; update(); } })),
      cfg.timer > 0 ? h('div', { class: 'option-row' }, h('span', null, 'Minutos'),
        stepper({ value: cfg.timer, min: 1, max: 600, step: 5, label: 'Minutos', format: (v) => `${v}`, onChange: (v) => { cfg.timer = v; syncUrl(); } })) : null].filter(Boolean));
  }

  const panel = filterPanel({ subject: s, questions: s.questions, filters: f, onChange: () => { cfg.seed = null; update(); } });

  const start = () => {
    const list = pool();
    if (!list.length) return;
    const seed = cfg.seed ?? newSeed();
    const ids = pickIds(list, Math.min(cfg.n, list.length), seed);
    const sess = createSession({
      subject: s.id, title: presetName || titleFor(s, f), ids,
      config: { filters: structuredClone(f), n: ids.length, mode: cfg.mode, feedback: cfg.feedback, timer: cfg.timer, seed },
    });
    ctx.navigate(`#/teste/${sess.id}`);
  };
  const makeStart = (cls) => { const b = button({ variant: 'primary', size: 'lg', icon: 'play', class: cls, onclick: start }, h('span', { class: 'start-label' })); startBtns.push(b); return b; };

  const options = h('div', { class: 'builder-side' },
    layerCard({ tag: 'div', title: h('span', { class: 'kcard-title' }, icon('funnel'), 'Questões disponíveis'), class: 'count-card' }, h('div', { class: 'count-line' }, countEl, countLabel)),
    layerCard({ tag: 'div', title: h('span', { class: 'kcard-title' }, icon('sliders-horizontal'), 'Teste'), class: 'options-card', bodyClass: 'flush' },
      h('div', { class: 'options' },
        h('div', { class: 'option-row' }, h('span', null, 'Número de questões'), nStepper),
        quick,
        h('div', { class: 'option-row' }, h('span', null, 'Modo'),
          segmented({
            label: 'Modo', value: cfg.mode, options: [['treino', 'Treino'], ['exame', 'Exame']],
            onChange: (v) => {
              cfg.mode = v; cfg.feedback = v === 'exame' ? 'fim' : 'imediato';
              cfg.timer = v === 'exame' ? defaultTimer(Math.min(cfg.n, pool().length)) : 0;
              drawFeedback(); update();
            },
          })),
        h('div', { id: 'fb-row' }),
        timerRow),
      h('p', { class: 'options-help', id: 'mode-help' })),
    h('div', { class: 'start-stack' },
      makeStart('block'),
      h('div', { class: 'btn-row' },
        button({ variant: 'secondary', icon: 'star', class: 'grow', onclick: () => savePreset(s, f, cfg, (name) => { presetName = name; syncUrl(); }) }, 'Guardar predefinição'),
        button({
          variant: 'secondary', icon: 'link', class: 'grow',
          onclick: async () => {
            if (cfg.seed == null) cfg.seed = newSeed();
            syncUrl();
            const ok = await copyText(location.href);
            toast(ok ? (f.status === 'all' ? 'Ligação copiada. Quem a abrir recebe as mesmas questões.' : 'Ligação copiada, com os mesmos filtros.') : 'Não foi possível copiar a ligação.');
          },
        }, 'Copiar ligação'))));

  function drawFeedback() {
    const row = options.querySelector('#fb-row');
    row.replaceChildren(h('div', { class: 'option-row' }, h('span', null, 'Correção'),
      segmented({ label: 'Correção', value: cfg.feedback, options: [['imediato', 'Imediata'], ['fim', 'No fim']], onChange: (v) => { cfg.feedback = v; help(); syncUrl(); } })));
    help();
  }
  function help() {
    options.querySelector('#mode-help').textContent = cfg.feedback === 'fim'
      ? 'As respostas só são corrigidas quando terminar. Pode voltar atrás e mudar de ideias até lá.'
      : 'Cada resposta é corrigida logo, com a explicação de cada opção.';
  }

  const actionBar = h('div', { class: 'action-bar' }, makeStart('grow'));
  root.append(h('div', { class: 'builder' }, h('div', null, panel), h('aside', null, options)), actionBar);
  // Só um «Começar» no ecrã: a barra fixa em baixo some quando o botão do
  // painel aparece, e volta quando ele sai de vista.
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(([e]) => {
      const hide = e.isIntersecting;
      actionBar.classList.toggle('is-hidden', hide);
      actionBar.inert = hide;
    }, { rootMargin: `0px 0px -${Math.round(4.5 * parseFloat(getComputedStyle(document.documentElement).fontSize))}px 0px`, threshold: 0.6 });
    io.observe(startBtns[0]);
    ctx.onLeave(() => io.disconnect());
  }
  drawFeedback();
  update();
  return root;
}

function titleFor(s, f) {
  const parts = [];
  if (f.topic.length) parts.push(...f.topic.slice(0, 2).map((t) => (t.endsWith('=') ? label(s, 'topic', t.slice(0, -1)) : topicPath(s, t).split(', ').pop())));
  if (f.topic.length > 2) parts.push(`mais ${f.topic.length - 2}`);
  if (!parts.length && f.area.length) parts.push(...f.area.map((a) => label(s, 'area', a)));
  if (!parts.length && f.source.length === 1) parts.push(label(s, 'source', f.source[0]));
  return parts.length ? parts.join(', ') : 'Teste personalizado';
}

function savePreset(s, f, cfg, onSaved) {
  const input = kinput({ id: 'preset-name', maxlength: 60, autocomplete: 'off', value: titleFor(s, f) === 'Teste personalizado' ? '' : titleFor(s, f) });
  const error = h('p', { class: `${K.text.error} field-error`, role: 'alert' });
  const save = () => {
    const name = input.value.trim();
    if (!name) { error.textContent = 'Dê um nome à predefinição.'; input.focus(); return; }
    store.addPreset({ subject: s.id, name, filters: structuredClone({ topic: f.topic, area: f.area, source: f.source, format: f.format, status: f.status }), n: cfg.n, mode: cfg.mode, feedback: cfg.feedback, timer: cfg.timer });
    sh.close(); onSaved(name);
    toast(`«${name}» guardada. Aparece no início e na página da disciplina.`);
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  input.addEventListener('input', () => { error.textContent = ''; });
  const sh = sheet({
    title: 'Guardar predefinição', grouped: true, closeLabel: 'Cancelar',
    body: h('div', null, field({ label: 'Nome', control: input, description: 'Guarda os filtros, o número de questões e o modo.' }), error),
    foot: button({ variant: 'primary', onclick: save }, 'Guardar'),
  });
  setTimeout(() => input.focus(), 50);
}
