import { h, icon, notFound, SHORTCUTS, sheet, confirmDialog, toast, fmtClock, focusIfKeyboard, button, subjectTile } from '../ui.js';
import { K, TRIGGER_BAR, tooltip, badge, empty as kempty, banner as kbanner } from '../kumo.js';
import * as store from '../store.js';
import { questionsByIds, subjectMeta } from '../data.js';
import { commit, grade, isAnswered, choiceOrder } from '../engine.js';
import { renderQuestion } from '../components/question.js';
import { applyHighlights, attachHighlighter } from '../components/highlight.js';
import { list, listRow } from '../components/blocks.js';
import { shareSheet } from '../share.js';

// Arco do relógio: 6/7 do círculo, com a abertura centrada em baixo.
const ARC_R = 43, ARC_C = 700, ARC_LEN = 600, ARC_START = 90 + 360 / 14;

export default async function quiz(ctx) {
  const [sid] = ctx.params;
  const s = store.getSession(sid);
  if (!s) {
    ctx.setTitle('Teste não encontrado');
    return kempty({ icon: 'question', heading: 'h1', title: 'Este teste já não existe', text: 'Pode ter sido descartado ou criado noutro browser.', action: button({ variant: 'primary', icon: 'house', href: '#/' }, 'Ir para o início') });
  }
  if (s.finished) { ctx.navigate(`#/resultado/${s.id}`, { replace: true }); return h('div'); }

  const map = await questionsByIds(s.ids);
  const missing = s.ids.filter((id) => !map.has(id));
  if (missing.length) { s.ids = s.ids.filter((id) => map.has(id)); s.cur = Math.min(s.cur, s.ids.length - 1); store.saveSession(s); }
  if (!s.ids.length) throw notFound('As questões deste teste já não existem no banco.');

  const meta = s.subject ? await subjectMeta(s.subject) : null;
  const exitHref = meta ? `#/d/${meta.id}` : '#/';
  const immediate = s.config.feedback !== 'fim';
  ctx.setTitle(s.title);
  ctx.focusMode(true);

  const root = h('div');
  const qBox = h('div', { class: 'q-wrap' });
  const modeTxt = immediate ? 'Correção imediata' : 'Correção no fim';
  const headTile = h('span', { class: 'quiz-tile' });
  const headTitle = h('h1', { class: K.text.heading3 });
  const headSub = h('p', { class: `${K.text.secondary} sub` });
  // Relógio do teste: com tempo limite, contagem decrescente num anel que se
  // esvazia; sem limite, só o tempo decorrido, sem anel.
  const limited = s.config.timer > 0;
  const clockText = h('b');
  // Relógio com limite: arco de 6/7 de círculo, aberto em baixo, que se esvazia.
  const gauge = h('span', { class: 'countdown-arc', 'aria-hidden': 'true' });
  gauge.innerHTML = `<svg viewBox="0 0 100 100"><defs><linearGradient id="cd-grad" x1="0" y1="1" x2="1" y2="0">
    <stop offset="0" style="stop-color: var(--accent-lo)"/><stop offset="0.55" style="stop-color: var(--accent)"/><stop offset="1" style="stop-color: var(--accent-hi)"/></linearGradient></defs>
    <circle class="cd-track" cx="50" cy="50" r="${ARC_R}" pathLength="${ARC_C}" stroke-dasharray="${ARC_LEN} ${ARC_C}" transform="rotate(${ARC_START} 50 50)"/>
    <circle class="cd-fill" cx="50" cy="50" r="${ARC_R}" pathLength="${ARC_C}" stroke-dasharray="${ARC_LEN} ${ARC_C}" transform="rotate(${ARC_START} 50 50)"/></svg>`;
  const clock = limited
    ? h('div', { class: 'countdown', role: 'timer', 'aria-live': 'off' }, gauge, h('span', { class: 'countdown-in' }, clockText, h('small', null, 'restam')))
    : h('div', { class: 'clock-up', role: 'timer', 'aria-live': 'off' }, icon('timer'), h('span', null, clockText, h('small', null, 'decorrido')));
  // Tocar no relógio esconde-o (fica em settings.hideClock) e volta a mostrá-lo.
  // O tempo continua a contar; escondido, só fica vermelho nos últimos minutos.
  let clockHidden = !!store.settings().hideClock;
  const clockBtn = tooltip(h('button', { type: 'button', class: 'clock-btn' },
    clock, h('span', { class: 'clock-eye', 'aria-hidden': 'true' }, icon('eye-slash')),
    h('span', { class: 'clock-hidden', 'aria-hidden': 'true' }, icon('eye-slash'), h('span', null, 'Mostrar tempo'))),
  () => (clockHidden ? 'Mostrar o tempo' : 'Esconder o tempo (continua a contar)'));
  const paintClock = () => {
    clockBtn.classList.toggle('is-hidden', clockHidden);
    clockBtn.setAttribute('aria-pressed', String(clockHidden));
    clockBtn.setAttribute('aria-label', clockHidden ? 'Mostrar o tempo' : 'Esconder o tempo');
  };
  clockBtn.addEventListener('click', () => {
    clockHidden = !clockHidden;
    store.setSetting('hideClock', clockHidden);
    paintClock();
  });
  paintClock();
  // Pausa: o relógio e o tempo de cada questão param, e a questão fica
  // desfocada por trás de um cartão com «Retomar» (não se lê com o tempo
  // parado). Fica na sessão (s.paused), por isso sobrevive a recarregar.
  const pauseBtn = tooltip(button({ variant: 'ghost', square: true, class: 'qicon pause-btn', onclick: () => setPaused(!s.paused) }, icon('pause')),
    () => (s.paused ? 'Retomar o teste' : 'Pausar o teste'), { key: 'P' });
  const resumeBtn = button({ variant: 'primary', icon: 'play', onclick: () => setPaused(false) }, 'Retomar');
  const pauseCard = h('div', { class: 'pause-cover', hidden: true },
    h('div', { class: `${K.layerCard.root} pause-card`, role: 'status' },
      kempty({ icon: 'pause', title: 'Teste em pausa', text: 'O tempo parou. Quando quiser, continue de onde ficou.', action: resumeBtn })));
  const runnerBody = h('div', { class: 'runner-body' }, pauseCard, qBox);
  function setPaused(on, { quiet = false } = {}) {
    if (on) s.paused = true; else delete s.paused;
    runnerBody.classList.toggle('is-paused', !!on);
    pauseCard.hidden = !on;
    qBox.inert = !!on;
    clock.classList.toggle('paused', !!on);
    pauseBtn.setAttribute('aria-pressed', String(!!on));
    pauseBtn.setAttribute('aria-label', on ? 'Retomar o teste' : 'Pausar o teste');
    pauseBtn.replaceChildren(icon(on ? 'play' : 'pause'));
    if (quiet) return;
    save();
    if (on) focusIfKeyboard(resumeBtn);
  }
  const progressFill = h('div', { class: `${K.meter.fill} kfill`, style: { width: '0%' } });
  const track = h('div', { class: `${K.meter.track} track`, role: 'progressbar', 'aria-label': 'Questões respondidas', 'aria-valuemin': '0', 'aria-valuemax': String(s.ids.length) }, progressFill);
  const countEl = h('span', { class: 'count', 'aria-hidden': 'true' });
  s.times = s.times || {};
  // Só deste teste: assinaladas, opções riscadas e realces. Ficam na sessão
  // (para o resultado e para continuar mais tarde), não no progresso geral.
  s.flags = s.flags || [];
  s.strike = s.strike || {};
  s.hl = s.hl || {};
  // Ações só com ícone, como «Partilhar» e «Descartar»; o nome aparece num
  // tooltip do Kumo ao passar o rato (e com o foco pelo teclado).
  const starBtn = tooltip(button({ variant: 'ghost', square: true, class: 'qicon qtool-q star', 'aria-pressed': 'false', onclick: () => toggleStar() }, icon('star')),
    () => (starBtn.getAttribute('aria-pressed') === 'true' ? 'Desmarcar a questão' : 'Marcar para rever'), { key: 'S' });
  const flagBtn = tooltip(button({ variant: 'ghost', square: true, class: 'qicon qtool-q flag', 'aria-pressed': 'false', onclick: () => toggleFlag() }, icon('flag')),
    () => (flagBtn.getAttribute('aria-pressed') === 'true' ? 'Tirar a bandeira' : 'Assinalar neste teste'), { key: 'F' });
  const shareBtn = tooltip(button({ variant: 'ghost', square: true, class: 'qicon share', 'aria-label': 'Partilhar este teste', 'aria-haspopup': 'dialog', onclick: () => shareSheet({ subject: s.subject, title: s.title, ids: s.ids, seed: s.seed, mode: immediate ? 'treino' : 'exame', timer: s.config.timer || 0, pos: s.cur }) }, icon('share-network')), 'Partilhar o teste');
  const discardBtn = tooltip(button({ variant: 'ghost', square: true, class: 'qicon discard', 'aria-label': 'Descartar este teste', onclick: () => discard() }, icon('trash')), 'Descartar o teste');
  const prevBtn = button({ variant: 'secondary', size: 'lg', icon: 'caret-left', class: 'prev', 'aria-label': 'Questão anterior', onclick: () => go(s.cur - 1) }, h('span', { class: 'prev-label' }, 'Anterior'));
  let mainBtn = button({ variant: 'primary', size: 'lg', class: 'next' });
  const gridBtn = button({ variant: 'secondary', size: 'lg', icon: 'list-numbers', class: 'nav-btn', 'aria-label': 'Lista de questões', 'aria-haspopup': 'dialog', onclick: () => openNav() }, h('span', { class: 'prev-label' }, 'Questões'));

  /* Lista de questões: painel encostado à direita (como a barra lateral, à
     esquerda), recolhível até ficar só com os números. Em ecrãs estreitos não
     aparece; abre-se numa folha pelo botão do rodapé. */
  const railList = h('ol', { class: 'qr-list', id: 'qrail-list', 'aria-label': 'Questões do teste' });
  const railCount = h('span', { class: 'qr-count' });
  const footLeft = h('span', { class: 'foot-left' });
  // Mesmo botão e mesmo ícone da barra lateral, em espelho.
  const railOpen = () => document.body.dataset.qrail === 'expanded';
  const railToggle = tooltip(h('button', { type: 'button', class: `${K.sidebar.trigger} qrail-toggle`, html: K.sidebar.triggerSvg, 'aria-controls': 'qrail-list', onclick: () => setRail(!railOpen()) }),
    () => (railOpen() ? 'Recolher a lista de questões' : 'Expandir a lista de questões'), { key: 'M', side: 'left' });
  const finishBtn = tooltip(h('button', { type: 'button', class: `${K.sidebar.button} bar-row qrail-finish`, dataset: { sidebar: 'menu-button' }, 'aria-label': 'Terminar teste', onclick: () => finish() },
    h('div', { class: K.sidebar.buttonInner }, icon('flag-checkered', K.sidebar.buttonIcon),
      h('span', { class: K.sidebar.buttonText }, h('span', { class: K.sidebar.buttonTextInner }, 'Terminar teste')))),
    'Terminar teste', { side: 'left', when: () => !railOpen() });
  const rail = h('aside', { class: 'qrail', 'aria-labelledby': 'qrail-title' },
    h('div', { class: 'qrail-head' }, railToggle, h('span', { class: 'qrail-title', id: 'qrail-title' }, 'Questões'), railCount),
    h('div', { class: 'qrail-body' }, railList),
    h('div', { class: 'qrail-foot' }, finishBtn));
  // No rodapé do teste, entre «Anterior» e «Seguinte» (só com a lista à direita).
  const footInfo = h('p', { class: 'foot-info' }, footLeft,
    matchMedia('(any-pointer: fine)').matches ? h('span', { class: 'foot-keys' }, 'Prima ', h('kbd', { class: 'kbd' }, '?'), ' para ver os atalhos') : null);
  function setRail(open, persist = true) {
    document.body.dataset.qrail = open ? 'expanded' : 'collapsed';
    railToggle.setAttribute('aria-expanded', String(open));
    railToggle.setAttribute('aria-label', open ? 'Recolher a lista de questões' : 'Expandir a lista de questões');
    railToggle.querySelector('path:last-child')?.setAttribute('class', `${TRIGGER_BAR} ${open ? 'translate-x-px' : 'translate-x-[10.5px]'}`);
    if (persist) store.setSetting('qrail', open ? 'expanded' : 'collapsed');
  }
  document.body.classList.add('has-qrail');
  setRail(store.settings().qrail === 'expanded', false);
  ctx.onLeave(() => { document.body.classList.remove('has-qrail'); delete document.body.dataset.qrail; });

  const chips = [badge('secondary', icon('list-checks'), `${s.ids.length} questões`), badge('secondary', icon(immediate ? 'check-circle' : 'clipboard-text'), modeTxt)];
  if (s.config.timer) chips.unshift(badge('secondary', icon('timer'), `${s.config.timer} min`));

  root.append(...[
    h('section', { class: `${K.layerCard.root} quiz-head`, 'aria-labelledby': 'quiz-title' },
      h('div', { class: `${K.layerCard.secondary} kcard-head runner-nav` },
        button({ variant: 'ghost', size: 'sm', icon: 'caret-left', href: exitHref, class: 'backlink', onclick: () => { save(); toast('Progresso guardado. Pode continuar mais tarde.'); } }, 'Sair', h('span', { class: 'sr-only' }, ' do teste (o progresso fica guardado)')),
        h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Ações do teste' },
          // no topo só as ações do teste; marcar e assinalar vivem na própria questão
          shareBtn, discardBtn)),
      h('div', { class: `${K.layerCard.primary} quiz-head-in` },
        headTile,
        h('div', { class: 'quiz-head-text' }, h('div', { id: 'quiz-title' }, headTitle), headSub, h('div', { class: 'quiz-chips' }, chips)),
        h('div', { class: 'clock-group' }, pauseBtn, clockBtn)),
      h('div', { class: 'quiz-progress' }, track, countEl)),
    missing.length ? kbanner({ variant: 'alert', icon: 'info', class: 'quiz-note' }, `${missing.length === 1 ? 'Uma questão foi removida' : `${missing.length} questões foram removidas`} do banco desde que este teste começou.`) : null,
    runnerBody,
    rail,
    h('div', { class: 'runner-foot' }, h('div', { class: 'runner-foot-in' }, prevBtn, gridBtn, footInfo, mainBtn))].filter(Boolean));

  const current = () => map.get(s.ids[s.cur]);
  const setProgress = (n) => {
    progressFill.style.width = `${(n / s.ids.length) * 100}%`;
    track.setAttribute('aria-valuenow', String(n));
    countEl.textContent = `${n} / ${s.ids.length}`;
  };

  /* estado de cada questão, para a lista lateral e a folha */
  const answeredAt = (id) => (immediate ? !!s.results[id] && !s.results[id].detail?.unanswered : isAnswered(map.get(id).q, s.answers[id]));
  function stateOf(id) {
    const r = s.results[id];
    if (immediate && r && !r.detail?.unanswered) {
      if (r.correct) return ['ok', 'certa', 'check'];
      if (r.score > 0) return ['part', 'parcialmente certa', 'minus'];
      return ['bad', 'errada', 'x'];
    }
    if (isAnswered(map.get(id).q, s.answers[id])) return ['answered', 'respondida', null];
    return ['none', 'por responder', null];
  }
  const snippet = (q) => String(q.prompt || '').replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();

  /* Uma linha da lista (lateral ou folha). A assinatura diz quando é preciso
     redesenhá-la: com 800 questões, refazer a lista toda a cada resposta
     custava mais do que a própria questão. */
  const rowSig = (id, i, flags) => `${stateOf(id)[0]}|${store.isStarred(id) ? 1 : 0}|${flags.has(id) ? 1 : 0}|${i === s.cur ? 1 : 0}`;
  function listItem(id, i, onPick, flags) {
    const { q } = map.get(id);
    const [key, label, ic] = stateOf(id);
    const starred = store.isStarred(id);
    const flagged = flags.has(id);
    const cur = i === s.cur;
    const li = h('li', null, h('button', {
      type: 'button', class: `qr-item is-${key}${cur ? ' is-current' : ''}`, 'aria-current': cur ? 'step' : null,
      'aria-label': `Questão ${i + 1}, ${label}${flagged ? ', assinalada' : ''}${starred ? ', marcada' : ''}${cur ? ', atual' : ''}: ${snippet(q).slice(0, 90)}`,
      onclick: () => onPick(i),
    },
    h('span', { class: `qr-num${i >= 99 ? ' n3' : ''}`, 'aria-hidden': 'true' }, String(i + 1)),
    h('span', { class: 'qr-text', 'aria-hidden': 'true' }, snippet(q)),
    h('span', { class: 'qr-side', 'aria-hidden': 'true' },
      flagged ? icon('flag-fill', 'qr-flag') : null,
      starred ? icon('star-fill', 'qr-star') : null,
      h('span', { class: `qr-mark ${key}` }, ic ? icon(ic) : null))));
    // recolhida, a lista só tem números: o início do enunciado aparece ao lado
    const text = snippet(q);
    tooltip(li.firstChild, `${i + 1}. ${text.length > 110 ? `${text.slice(0, 110).trimEnd()}…` : text}`,
      { side: 'left', when: () => !railOpen() && !!li.closest('.qrail') });
    li._sig = rowSig(id, i, flags);
    return li;
  }
  function listItems(onPick) {
    const flags = new Set(s.flags);
    return s.ids.map((id, i) => listItem(id, i, onPick, flags));
  }

  // Só se refazem as linhas que mudaram (estado, marca, bandeira, atual).
  let railCur = -1;
  // A lista lateral só existe em ecrãs com 1100 px ou mais; mais estreito, não se desenha.
  const wideMq = matchMedia('(min-width: 1100px)');
  const onWide = () => { if (wideMq.matches) drawRail(); };
  wideMq.addEventListener('change', onWide);
  ctx.onLeave(() => wideMq.removeEventListener('change', onWide));
  function drawRail() {
    if (!wideMq.matches) { railCur = -1; return; }
    const flags = new Set(s.flags);
    const rows = railList.children;
    if (rows.length !== s.ids.length) {
      railList.replaceChildren(...listItems((i) => go(i)));
    } else {
      s.ids.forEach((id, i) => {
        if (rows[i]._sig !== rowSig(id, i, flags)) rows[i].replaceWith(listItem(id, i, (k) => go(k), flags));
      });
    }
    const done = s.ids.filter(answeredAt).length;
    railCount.textContent = `${done} / ${s.ids.length}`;
    const left = s.ids.length - done;
    footLeft.textContent = left ? `${left === 1 ? 'Falta 1 questão' : `Faltam ${left} questões`} por responder` : 'Todas respondidas';
    // a questão atual fica sempre à vista na lista, sem mexer na página
    if (railCur === s.cur) return;
    railCur = s.cur;
    const it = railList.querySelector('.is-current');
    if (it && railList.clientHeight) {
      const lr = railList.getBoundingClientRect(), r = it.getBoundingClientRect();
      if (r.top < lr.top + 4) railList.scrollTop -= lr.top - r.top + 8;
      else if (r.bottom > lr.bottom - 4) railList.scrollTop += r.bottom - lr.bottom + 8;
    }
  }
  const railShown = () => getComputedStyle(rail).display !== 'none';
  const save = () => store.saveSession(s);

  function draw({ keepFocus = false } = {}) {
    // A opção tocada fica com o foco; se o redesenho a tirasse da página, o
    // browser do telemóvel saltava. Guarda-se qual era para a focar outra vez,
    // sem deslocar a página.
    const ae = document.activeElement;
    const focusKey = keepFocus && ae && qBox.contains(ae) && ae.matches('.choice, .blank') ? `${ae.className.split(' ')[0]}:${ae.dataset.pos ?? [...qBox.querySelectorAll('.blank')].indexOf(ae)}` : null;
    const { q, subject } = current();
    const result = immediate ? s.results[q.id] : undefined;
    const answered = s.ids.filter((id) => (immediate ? s.results[id] : isAnswered(map.get(id).q, s.answers[id]))).length;
    setProgress(answered);
    ctx.setAccent(subject);
    headTile.replaceChildren(subjectTile(subject));
    headTitle.textContent = subject.name;
    headSub.textContent = s.subject ? s.title : `${s.title}, várias disciplinas`;
    const starred = store.isStarred(q.id);
    starBtn.setAttribute('aria-pressed', String(starred));
    starBtn.replaceChildren(icon(starred ? 'star-fill' : 'star'));
    starBtn.setAttribute('aria-label', 'Marcar esta questão para rever');
    const flagged = s.flags.includes(q.id);
    flagBtn.setAttribute('aria-pressed', String(flagged));
    flagBtn.replaceChildren(icon(flagged ? 'flag-fill' : 'flag'));
    flagBtn.setAttribute('aria-label', 'Assinalar esta questão neste teste');
    prevBtn.disabled = s.cur === 0;

    drawRail();
    const node = renderQuestion({
      q, subject, seed: s.seed, answer: s.answers[q.id], result, immediate, number: s.cur + 1, total: s.ids.length,
      onAnswer: (a, opts = {}) => onAnswer(q, a, opts),
      onOverride: () => override(q),
      struck: new Set(s.strike[q.id] || []),
      onStrike: (orig) => toggleStrike(q, orig),
      tools: [starBtn, flagBtn],
    });
    qBox.replaceChildren(node);
    applyHighlights(qBox, s.hl[q.id]);

    setMain(immediate ? !!result : isAnswered(q, s.answers[q.id]));
    if (!keepFocus) focusIfKeyboard(qBox.querySelector('.choice:not([aria-disabled="true"]), .blank, input.open-input, .order button:not([disabled])'));
    else if (focusKey) {
      const [kind, key] = focusKey.split(':');
      const el = kind === 'choice' ? qBox.querySelector(`.choice[data-pos="${key}"]`) : qBox.querySelectorAll('.blank')[+key];
      el?.focus({ preventScroll: true });
    }
  }

  /* botão principal: cheio quando já há resposta, discreto quando é para saltar */
  function setMain(done) {
    const last = s.cur === s.ids.length - 1;
    const hadFocus = document.activeElement === mainBtn;
    const next = button({
      variant: done ? 'primary' : 'secondary', size: 'lg', class: 'next', iconEnd: last ? null : 'caret-right',
      onclick: () => (last ? finish() : go(s.cur + 1)),
    }, last ? (done ? 'Ver resultado' : 'Terminar') : done ? 'Seguinte' : 'Saltar');
    mainBtn.replaceWith(next);
    mainBtn = next;
    if (hadFocus) mainBtn.focus({ preventScroll: true });
  }

  // Depois de corrigir, se o veredito ficar abaixo do meio do ecrã, sobe-o até
  // cerca de um terço da altura, para se ler logo o início da explicação.
  // Espera pelo fim da animação de altura (smoothRedraw), senão a página ainda não cresceu.
  function revealFeedback() {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      const v = qBox.querySelector('.q-fb .verdict');
      if (!v) return;
      const top = v.getBoundingClientRect().top;
      if (top > innerHeight * 0.55) scrollBy({ top: top - innerHeight * 0.33, behavior: reduce ? 'auto' : 'smooth' });
    }, reduce ? 0 : 460);
  }

  function onAnswer(q, a, { submit = false, keepView = false } = {}) {
    s.answers[q.id] = a;
    if (immediate && submit) {
      commit(s, q);
      save();
      smoothRedraw(() => draw({ keepFocus: true }));
      revealFeedback();
      focusIfKeyboard(mainBtn);
      return;
    }
    save();
    if (!keepView) smoothRedraw(() => draw({ keepFocus: true }), 'just-changed');
    else {
      setProgress(s.ids.filter((id) => (immediate ? s.results[id] : isAnswered(map.get(id).q, s.answers[id]))).length);
      setMain(!immediate && isAnswered(q, a));
    }
  }

  /* Redesenho suave: a altura acompanha a mudança e o que aparece entra com
     um desvanecer curto, em vez de saltar. */
  let revealTimer;
  // Estado de cada opção e espaço antes do redesenho: depois, só a que mudou
  // assenta com a animação (antes piscavam todas as escolhidas).
  const pickSig = () => [...qBox.querySelectorAll('.q-ans .choice, .q-ans .blank')].map((el) => `${el.getAttribute('aria-checked')}|${el.textContent}`);
  function smoothRedraw(fn, cls = 'just-graded') {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { fn(); return; }
    const before = qBox.offsetHeight;
    const was = cls === 'just-changed' ? pickSig() : null;
    fn();
    if (was) {
      qBox.querySelectorAll('.q-ans .choice, .q-ans .blank').forEach((el, i) => {
        if (`${el.getAttribute('aria-checked')}|${el.textContent}` !== was[i] && (el.getAttribute('aria-checked') === 'true' || el.classList.contains('filled'))) el.classList.add('just-picked');
      });
    }
    qBox.classList.remove('just-graded', 'just-changed');
    void qBox.offsetWidth;
    qBox.classList.add(cls);
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => qBox.classList.remove(cls), 1400);
    const after = qBox.offsetHeight;
    if (Math.abs(after - before) < 6) return;
    qBox.style.height = `${before}px`;
    qBox.style.overflow = 'clip';
    qBox.style.overflowClipMargin = '0.5rem';
    requestAnimationFrame(() => {
      qBox.style.transition = 'height 0.42s cubic-bezier(0.2, 0.8, 0.2, 1)';
      qBox.style.height = `${after}px`;
    });
    const done = (e) => {
      if (e && e.target !== qBox) return;
      qBox.style.height = ''; qBox.style.overflow = ''; qBox.style.transition = ''; qBox.style.overflowClipMargin = '';
      qBox.removeEventListener('transitionend', done);
    };
    qBox.addEventListener('transitionend', done);
    setTimeout(done, 700);
  }

  let discarded = false;
  async function discard() {
    const answered = s.ids.filter((id) => s.answers[id] != null).length;
    const ok = await confirmDialog({
      title: 'Descartar este teste?',
      message: answered ? `Tem ${answered} de ${s.ids.length} respondidas. As respostas já corrigidas continuam nas estatísticas.` : 'Ainda não respondeu a nenhuma questão.',
      confirm: 'Descartar', destructive: true,
    });
    if (!ok) return;
    discarded = true;
    tick.stop();
    store.deleteSession(s.id);
    toast('Teste descartado.');
    ctx.navigate(exitHref, { replace: true });
  }

  function override(q) {
    s.answers[q.id] = { ...s.answers[q.id], override: true };
    s.results[q.id] = grade(q, s.answers[q.id]);
    store.amendLastAttempt(q.id, 1);
    save(); draw({ keepFocus: true });
    toast('Contada como certa.');
  }

  function go(i) {
    if (i < 0 || i >= s.ids.length) return;
    s.cur = i; save(); draw();
    window.scrollTo({ top: 0 });
  }

  /* Repor a questão (tecla R): como se ainda não lhe tivesse tocado neste
     teste. Apaga a resposta, a correção, os riscos, os realces, a bandeira e o
     tempo; se a resposta já tinha contado (treino), tira essa tentativa das
     estatísticas. A estrela fica: é das «Questões marcadas», não do teste.
     O aviso traz «Desfazer». */
  function resetQuestion() {
    const id = current().q.id;
    const before = {
      answer: s.answers[id], result: s.results[id], strike: s.strike[id], hl: s.hl[id],
      time: s.times[id], flagged: s.flags.includes(id),
    };
    if (before.answer == null && !before.result && !before.strike && !before.hl && !before.flagged) {
      toast('Esta questão já está como nova.'); return;
    }
    const counted = immediate && before.result && !before.result.detail?.unanswered;
    const attempt = counted ? store.removeLastAttempt(id) : null;
    delete s.answers[id]; delete s.results[id]; delete s.strike[id]; delete s.hl[id]; delete s.times[id];
    s.flags = s.flags.filter((x) => x !== id);
    save(); smoothRedraw(() => draw({ keepFocus: true }), 'just-changed');
    toast('Questão reposta.', {
      action: 'Desfazer',
      onAction: () => {
        if (s.finished || discarded) return;
        const put = (o, v) => { if (v == null) delete o[id]; else o[id] = v; };
        put(s.answers, before.answer); put(s.results, before.result); put(s.strike, before.strike);
        put(s.hl, before.hl); put(s.times, before.time);
        if (before.flagged && !s.flags.includes(id)) s.flags = [...s.flags, id];
        store.restoreAttempt(attempt);
        save(); smoothRedraw(() => draw({ keepFocus: true }), 'just-changed');
      },
    });
  }

  function toggleFlag() {
    const id = current().q.id;
    const on = !s.flags.includes(id);
    s.flags = on ? [...s.flags, id] : s.flags.filter((x) => x !== id);
    save(); draw({ keepFocus: true });
    toast(on ? 'Assinalada neste teste.' : 'Já não está assinalada.');
  }

  function toggleStrike(q, orig) {
    const cur = new Set(s.strike[q.id] || []);
    cur.has(orig) ? cur.delete(orig) : cur.add(orig);
    if (cur.size) s.strike[q.id] = [...cur]; else delete s.strike[q.id];
    save(); draw({ keepFocus: true });
    focusIfKeyboard(qBox.querySelector(`.strike-btn[data-orig="${orig}"]`));
  }

  function toggleStar() {
    const on = store.toggleStar(current().q.id);
    draw({ keepFocus: true });
    toast(on ? 'Marcada. Encontra-a em «Questões marcadas».' : 'Desmarcada.');
  }

  function openNav() {
    const list = h('ol', { class: 'qr-list in-sheet', 'aria-label': 'Questões do teste' }, listItems((i) => { sh.close(); go(i); }));
    const left = s.ids.filter((id) => !answeredAt(id)).length;
    const sh = sheet({
      title: 'Questões',
      body: h('div', { class: 'qr-sheet' },
        list,
        h('div', { class: 'qr-legend' },
          immediate ? [
            h('span', null, h('span', { class: 'qr-mark ok' }, icon('check')), 'Certa'),
            h('span', null, h('span', { class: 'qr-mark bad' }, icon('x')), 'Errada'),
          ] : h('span', null, h('span', { class: 'qr-mark answered' }), 'Respondida'),
          h('span', null, h('span', { class: 'qr-mark none' }), 'Por responder'),
          h('span', null, icon('flag-fill', 'qr-flag'), 'Assinalada'),
          h('span', null, icon('star-fill', 'qr-star'), 'Marcada')),
        left ? h('p', { class: `${K.text.secondary} nav-left` }, `${left === 1 ? 'Falta 1 questão' : `Faltam ${left} questões`} por responder.`) : null),
      foot: [
        button({ variant: 'secondary', icon: 'trash', class: 'discard', onclick: () => { sh.close(); discard(); } }, 'Descartar'),
        button({ variant: 'primary', icon: 'flag-checkered', onclick: () => { sh.close(); finish(); } }, 'Terminar teste'),
      ],
    });
    requestAnimationFrame(() => list.querySelector('.is-current')?.scrollIntoView({ block: 'center' }));
  }

  async function finish({ timeUp = false } = {}) {
    const pending = s.ids.filter((id) => !(immediate ? s.results[id] : isAnswered(map.get(id).q, s.answers[id])));
    if (!timeUp && pending.length) {
      const ok = await confirmDialog({
        title: 'Terminar o teste?',
        message: pending.length === 1 ? 'Falta uma questão por responder. Conta como errada.' : `Faltam ${pending.length} questões por responder. Contam como erradas.`,
        confirm: 'Terminar', cancel: 'Continuar',
      });
      if (!ok) return;
    }
    for (const id of s.ids) if (!s.results[id] || !immediate) commit(s, map.get(id).q);
    s.finished = Date.now();
    tick.stop();
    save();
    if (timeUp) toast('O tempo acabou. As respostas foram corrigidas.');
    ctx.navigate(`#/resultado/${s.id}`, { replace: true });
  }

  /* temporizador: só conta enquanto o teste está aberto e visível */
  const tick = (() => {
    let last = performance.now(), saveAt = 0, handle = null;
    const step = () => {
      const now = performance.now();
      if (!document.hidden && !s.paused) {
        const dt = (now - last) / 1000;
        s.elapsed += dt;
        // tempo por questão: conta enquanto a questão está aberta e ainda não foi corrigida
        const qid = s.ids[s.cur];
        if (!(immediate && s.results[qid])) s.times[qid] = (s.times[qid] || 0) + dt;
      }
      last = now;
      const limit = s.config.timer * 60;
      if (limit) {
        const left = Math.max(0, limit - s.elapsed);
        clockText.textContent = fmtClock(left);
        gauge.querySelector('.cd-fill').setAttribute('stroke-dasharray', `${(ARC_LEN * Math.max(0, left) / limit).toFixed(2)} ${ARC_C}`);
        clock.classList.toggle('long', left >= 3600);
        const low = left < Math.min(300, limit * 0.1);
        clock.classList.toggle('low', low);
        clockBtn.classList.toggle('low', low);
        clock.setAttribute('aria-label', `Faltam ${fmtClock(left)} de ${s.config.timer} min`);
        if (left <= 0) { stop(); finish({ timeUp: true }); return; }
      } else {
        clockText.textContent = fmtClock(s.elapsed);
        clock.setAttribute('aria-label', `Tempo decorrido ${fmtClock(s.elapsed)}`);
      }
      if (now - saveAt > 5000) { saveAt = now; save(); }
    };
    // Ao esconder ou fechar a página, grava já (senão perdiam-se até 5 s de tempo).
    const vis = () => { if (document.hidden && !s.finished && !discarded) save(); last = performance.now(); };
    document.addEventListener('visibilitychange', vis);
    handle = setInterval(step, 1000);
    step();
    function stop() { clearInterval(handle); document.removeEventListener('visibilitychange', vis); }
    return { stop };
  })();
  ctx.onLeave(() => { tick.stop(); if (!s.finished && !discarded) save(); });

  ctx.setKeys((e) => {
    const { q } = current();
    const key = e.key.toLowerCase();
    if (key === 'p' && !e.metaKey && !e.ctrlKey && !e.altKey) { setPaused(!s.paused); e.preventDefault(); return; }
    // em pausa, as teclas não respondem nem mudam de questão
    if (s.paused) { if (e.key === 'Enter' && document.activeElement !== resumeBtn) { setPaused(false); e.preventDefault(); } return; }
    if (q.type === 'choice' && !(immediate && s.results[q.id])) {
      const order = choiceOrder(q, s.seed);
      const idx = /^[1-9]$/.test(key) ? +key - 1 : 'abcdefghij'.indexOf(key);
      if (idx >= 0 && idx < order.length && key.length === 1) { qBox.querySelectorAll('.choice')[idx]?.click(); e.preventDefault(); return; }
    }
    if (e.key === 'ArrowRight') { go(s.cur + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { go(s.cur - 1); e.preventDefault(); }
    else if (e.key === 'Enter') {
      const confirm = qBox.querySelector('[data-confirm]:not([disabled])');
      if (confirm && !e.target.closest('button')) { confirm.click(); e.preventDefault(); }
      else if (!e.target.closest('button, a')) { mainBtn.click(); e.preventDefault(); }
    } else if (key === 'h' && detachHl.highlight()) { e.preventDefault(); }
    else if (key === 's') { toggleStar(); e.preventDefault(); }
    else if (key === 'f') { toggleFlag(); e.preventDefault(); }
    else if (key === 'r' && !e.metaKey && !e.ctrlKey) { resetQuestion(); e.preventDefault(); }
    else if (key === 'm') { if (railShown()) setRail(document.body.dataset.qrail !== 'expanded'); else openNav(); e.preventDefault(); }
    else if (e.key === '?') {
      sheet({ title: 'Atalhos de teclado', grouped: true, body: list(SHORTCUTS.map(([k, d]) => listRow({ title: d, trail: h('kbd', { class: 'kbd' }, k) })), 'in-dialog') });
      e.preventDefault();
    }
  });

  const detachHl = attachHighlighter(qBox, {
    get: () => s.hl[current().q.id],
    set: (d) => { const id = current().q.id; if (Object.keys(d).length) s.hl[id] = d; else delete s.hl[id]; save(); },
  });
  ctx.onLeave(detachHl);

  draw();
  if (s.paused) setPaused(true, { quiet: true });
  return root;
}
