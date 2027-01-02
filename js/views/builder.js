import { h, icon, stepper, numberInput, plural, sheet, toast, button, subjectTile } from '../ui.js';
import { K, layerCard, input as kinput, field } from '../kumo.js';
import { pageHeader } from '../components/blocks.js';
import { termLabel } from '../curriculum.js';
import * as store from '../store.js';
import { loadSubject, label, topicPath } from '../data.js';
import { filterQuestions, filtersFromParams, filtersToParams, createSession, pickIds, newSeed, EMPTY_FILTERS } from '../engine.js';
import { filterPanel } from '../components/filters.js';
import { shareSheet } from '../share.js';
import { printSheet } from '../print.js';

/* Ritmos de exame (minutos por questão) para calcular o tempo total. */
const PACES = [[1, '1 min'], [1.5, '1,5 min'], [2, '2 min'], [2.5, '2,5 min']];
const TIME_PRESETS = [30, 45, 60, 90];
const snap5 = (v) => Math.max(5, Math.round(v / 5) * 5);
const fmtMin = (m) => {
  const whole = Math.floor(m), sec = Math.round((m - whole) * 60);
  if (!whole) return `${sec} s`;
  return sec ? `${whole} min ${sec} s` : `${whole} min`;
};

export default async function builder(ctx) {
  const [id] = ctx.params;
  const s = await loadSubject(id);
  if (!s.questions.length) {
    // Disciplina em preparação: não há nada para escolher; volta à página da disciplina.
    setTimeout(() => ctx.navigate(`#/d/${s.id}`, { replace: true }));
    return h('div');
  }
  ctx.setTitle(`Novo teste, ${s.name}`);
  ctx.actionBar(true);
  ctx.setAccent(s);

  /* estado inicial: predefinição, ligação partilhada ou vazio */
  let q = ctx.query;
  let presetName = null;
  if (q.get('preset')) {
    const p = [...(s.presets || []), ...store.userPresets(s.id)].find((x) => x.id === q.get('preset'));
    if (p) {
      presetName = p.name;
      q = filtersToParams({ ...EMPTY_FILTERS, ...p.filters });
      if (p.n) q.set('n', p.n);
      q.set('m', p.mode || 'treino');
      if (p.timer) q.set('tm', p.timer);
      q.set('nome', p.name);
    }
  }
  presetName = presetName || q.get('nome');
  const f = filtersFromParams(q);
  const cfg = {
    // Sem número no endereço, o teste leva todas as questões que os filtros deixam.
    all: !(+q.get('n') > 0),
    n: Math.max(1, +q.get('n') || 1),
    mode: q.get('m') === 'exame' ? 'exame' : 'treino',
    timer: +q.get('tm') > 0 ? Math.min(300, Math.round(+q.get('tm'))) : 0,
    seed: q.get('s') ? +q.get('s') : null,
  };
  // Treino corrige cada resposta logo; exame só no fim. O tempo é à parte.
  const feedbackOf = (mode) => (mode === 'exame' ? 'fim' : 'imediato');

  const syncUrl = () => {
    const p = filtersToParams(f);
    if (!cfg.all) p.set('n', cfg.n);
    p.set('m', cfg.mode);
    if (cfg.timer) p.set('tm', cfg.timer);
    if (cfg.seed != null) p.set('s', cfg.seed);
    if (presetName) p.set('nome', presetName);
    history.replaceState({ ...history.state, keepScroll: true }, '', `#/d/${s.id}/novo?${p}`);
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
  const nStepper = stepper({ value: cfg.all ? Math.max(1, s.questions.length) : cfg.n, min: 1, max: 999, label: 'Número de questões',
    onChange: (v) => { cfg.n = v; cfg.all = v >= pool().length; update(); } });
  const quick = h('div', { class: 'quick-n' });
  const timeBox = h('div', { class: 'time-box' });

  const pool = () => filterQuestions(s.questions, f);
  const update = () => {
    const n = pool().length;
    countEl.textContent = n;
    countLabel.textContent = n === 1 ? 'questão corresponde aos filtros' : 'questões correspondem aos filtros';
    if (cfg.all) cfg.n = Math.max(1, n);
    const take = Math.min(cfg.n, n);
    nStepper.setMax(Math.max(1, n), true);
    nStepper.setValue(Math.max(1, take), true);
    quick.replaceChildren(...[...[10, 20, 40].filter((x) => x < n).map((x) => button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(!cfg.all && cfg.n === x), onclick: () => { nStepper.setValue(x); } }, String(x))),
      n ? button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(cfg.all || cfg.n >= n), onclick: () => { cfg.all = true; update(); } }, `Todas (${n})`) : null].filter(Boolean));
    startBtns.forEach((b) => {
      b.disabled = n === 0;
      b.querySelector('.start-label').textContent = n === 0 ? 'Nenhuma questão' : `Começar com ${plural(take, 'questão', 'questões')}`;
    });
    drawTime();
    syncUrl();
  };

  /* Tempo limite: em passos de 5 min; abaixo de 5 fica sem limite, e voltar a
     subir recomeça nos 5. Atalhos de tempo total e de ritmo por questão. */
  const take = () => Math.max(1, Math.min(cfg.n, pool().length));
  const setTimer = (v) => { cfg.timer = v > 0 ? snap5(v) : 0; drawTime(); syncUrl(); };
  function drawTime() {
    const t = cfg.timer, n = take();
    const minus = button({ variant: 'secondary', square: true, icon: 'minus', 'aria-label': 'Menos 5 minutos', disabled: !t, onclick: () => setTimer(t <= 5 ? 0 : (Math.ceil(t / 5) - 1) * 5) });
    const plus = button({ variant: 'secondary', square: true, icon: 'plus', 'aria-label': 'Mais 5 minutos', disabled: t >= 300, onclick: () => setTimer(t ? (Math.floor(t / 5) + 1) * 5 : 5) });
    const pace = t ? t / n : null;
    timeBox.replaceChildren(
      h('div', { class: 'option-row' },
        h('span', { class: 'opt-label' }, icon('timer'), 'Tempo limite'),
        h('div', { class: 'stepper', role: 'group', 'aria-label': 'Tempo limite' },
          minus, numberInput({
            value: t, min: 0, max: 300, emptyValue: 0, label: 'Tempo limite em minutos (0 ou vazio: sem limite)', class: `time${t ? '' : ' off'}`,
            format: (v) => (v ? `${v} min` : 'Sem limite'),
            // Escrito à mão, fica o valor exato (os botões é que andam de 5 em 5).
            onCommit: (v) => { cfg.timer = v; drawTime(); syncUrl(); },
          }), plus)),
      h('div', { class: 'quick-n', role: 'group', 'aria-label': 'Tempo total' },
        button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(!t), onclick: () => setTimer(0) }, 'Sem limite'),
        TIME_PRESETS.map((m) => button({ variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(t === m), onclick: () => setTimer(m) }, `${m} min`))),
      h('div', { class: 'pace' },
        h('div', { class: 'pace-head' },
          h('span', { class: 'opt-label' }, icon('gauge'), 'Ritmo'),
          h('b', { class: 'pace-value', 'aria-live': 'polite' }, pace ? `${fmtMin(pace)} por questão` : 'Ao seu ritmo')),
        h('p', { class: 'pace-help' }, pace
          ? `${plural(n, 'questão', 'questões')} em ${t} min.`
          : `Escolha um ritmo para calcular o tempo de ${plural(n, 'questão', 'questões')}. Nos exames costuma ser 1,5 a 2 min por questão.`),
        h('div', { class: 'quick-n', role: 'group', 'aria-label': 'Minutos por questão' },
          PACES.map(([m, txt]) => button({
            variant: 'secondary', size: 'sm', class: 'toggle', 'aria-pressed': String(!!t && t === snap5(n * m)),
            onclick: () => setTimer(n * m),
          }, `${txt}/questão`)))));
  }

  /* Modo: dois cartões. Treino corrige logo; exame corrige no fim. */
  const MODES = [
    ['treino', 'lightbulb', 'Treino', 'Vê se acertou e a explicação logo depois de cada resposta.'],
    ['exame', 'exam', 'Exame', 'A correção só aparece no fim. Pode mudar respostas até terminar.'],
  ];
  const modeBox = h('div', { class: 'mode-cards', role: 'radiogroup', 'aria-label': 'Modo' });
  function drawMode() {
    modeBox.replaceChildren(...MODES.map(([v, ic, title, text]) => {
      const on = cfg.mode === v;
      return h('button', {
        type: 'button', role: 'radio', class: `mode-card${on ? ' on' : ''}`, 'aria-checked': String(on), tabindex: on ? '0' : '-1',
        onclick: () => { cfg.mode = v; cfg.feedback = feedbackOf(v); drawMode(); syncUrl(); },
        onkeydown: (e) => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
          e.preventDefault();
          const next = MODES[(MODES.findIndex((m) => m[0] === v) + 1) % MODES.length][0];
          cfg.mode = next; cfg.feedback = feedbackOf(next); drawMode(); syncUrl();
          modeBox.querySelector('[aria-checked="true"]')?.focus();
        },
      },
      h('span', { class: 'gtile sm' }, icon(ic)),
      h('span', { class: 'mode-text' }, h('b', null, title), h('span', null, text)),
      icon(on ? 'check-circle' : 'circle', 'mode-check'));
    }));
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
    layerCard({ tag: 'div', title: h('span', { class: 'kcard-title' }, icon('sliders-horizontal'), 'Modo'), class: 'options-card' }, modeBox),
    layerCard({ tag: 'div', title: h('span', { class: 'kcard-title' }, icon('timer'), 'Questões e tempo'), class: 'options-card', bodyClass: 'flush' },
      h('div', { class: 'options' },
        h('div', { class: 'option-row' }, h('span', { class: 'opt-label' }, icon('list-checks'), 'Número de questões'), nStepper),
        quick,
        timeBox)),
    h('div', { class: 'start-stack' },
      makeStart('block'),
      h('div', { class: 'btn-row' },
        button({ variant: 'secondary', icon: 'star', class: 'grow', onclick: () => savePreset(s, f, cfg, (name) => { presetName = name; syncUrl(); }) }, 'Guardar predefinição'),
        button({
          variant: 'secondary', icon: 'share-network', class: 'grow', 'aria-haspopup': 'dialog',
          // Fixa a semente: quem recebe a ligação e quem carrega em «Começar» fazem o mesmo teste.
          onclick: () => {
            const list = pool();
            if (!list.length) return;
            if (cfg.seed == null) cfg.seed = newSeed();
            syncUrl();
            shareSheet({ subject: s.id, title: presetName || titleFor(s, f), ids: pickIds(list, Math.min(cfg.n, list.length), cfg.seed), seed: cfg.seed, mode: cfg.mode, timer: cfg.timer });
          },
        }, 'Partilhar teste'),
        button({
          variant: 'secondary', icon: 'file-pdf', class: 'grow', 'aria-haspopup': 'dialog',
          onclick: () => {
            const list = pool();
            if (!list.length) return;
            if (cfg.seed == null) cfg.seed = newSeed();
            syncUrl();
            printSheet({ title: presetName || titleFor(s, f), ids: pickIds(list, Math.min(cfg.n, list.length), cfg.seed), seed: cfg.seed });
          },
        }, 'Descarregar PDF'))));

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
  cfg.feedback = feedbackOf(cfg.mode);
  drawMode();
  update();
  return root;
}

function titleFor(s, f) {
  const parts = [];
  if (f.topic.length) parts.push(...f.topic.slice(0, 2).map((t) => (t.endsWith('=') ? label(s, 'topic', t.slice(0, -1)) : topicPath(s, t).split(', ').pop())));
  if (f.topic.length > 2) parts.push(`mais ${f.topic.length - 2}`);
  if (!parts.length && f.area.length) parts.push(...f.area.map((a) => label(s, 'area', a)));
  if (!parts.length && f.source.length === 1) parts.push(label(s, 'source', f.source[0]));
  if (!parts.length && f.repeat >= 2) parts.push('Mais frequentes nos exames');
  if (!parts.length && f.status === 'due') parts.push('Rever hoje');
  return parts.length ? parts.join(', ') : 'Teste personalizado';
}

function savePreset(s, f, cfg, onSaved) {
  const input = kinput({ id: 'preset-name', maxlength: 60, autocomplete: 'off', value: titleFor(s, f) === 'Teste personalizado' ? '' : titleFor(s, f) });
  const error = h('p', { class: `${K.text.error} field-error`, role: 'alert' });
  const save = () => {
    const name = input.value.trim();
    if (!name) { error.textContent = 'Dê um nome à predefinição.'; input.focus(); return; }
    store.addPreset({ subject: s.id, name, filters: structuredClone({ topic: f.topic, area: f.area, source: f.source, format: f.format, status: f.status, ...(f.repeat >= 2 ? { repeat: f.repeat } : {}) }), n: cfg.all ? null : cfg.n, mode: cfg.mode, timer: cfg.timer });
    sh.close(); onSaved(name);
    toast(`«${name}» guardada. Aparece no início e na página da disciplina.`);
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  input.addEventListener('input', () => { error.textContent = ''; });
  const sh = sheet({
    title: 'Guardar predefinição', grouped: true, closeLabel: 'Cancelar',
    body: h('div', null, field({ label: 'Nome', control: input, description: 'Guarda os filtros, o número de questões, o modo e o tempo.' }), error),
    foot: button({ variant: 'primary', onclick: save }, 'Guardar'),
  });
  setTimeout(() => input.focus(), 50);
}
