import { h, icon, sheet, confirmDialog, toast, fmtClock, focusIfKeyboard } from '../ui.js';
import * as store from '../store.js';
import { questionsByIds, subjectMeta } from '../data.js';
import { commit, grade, isAnswered, choiceOrder } from '../engine.js';
import { renderQuestion } from '../components/question.js';

export default async function quiz(ctx) {
  const [sid] = ctx.params;
  const s = store.getSession(sid);
  if (!s) {
    ctx.setTitle('Teste não encontrado');
    return h('div', { class: 'empty' }, icon('circle-help'), h('h1', { class: 'section-title' }, 'Este teste já não existe'),
      h('p', null, 'Pode ter sido descartado ou criado noutro browser.'), h('a', { class: 'btn btn-tinted', href: '#/', style: { marginTop: 'var(--s4)' } }, 'Ir para o início'));
  }
  if (s.finished) { ctx.navigate(`#/resultado/${s.id}`, { replace: true }); return h('div'); }

  const map = await questionsByIds(s.ids);
  const missing = s.ids.filter((id) => !map.has(id));
  if (missing.length) { s.ids = s.ids.filter((id) => map.has(id)); s.cur = Math.min(s.cur, s.ids.length - 1); store.saveSession(s); }
  if (!s.ids.length) throw new Error('As questões deste teste já não existem.');

  const meta = s.subject ? await subjectMeta(s.subject) : null;
  const exitHref = meta ? `#/d/${meta.id}` : '#/';
  const immediate = s.config.feedback !== 'fim';
  ctx.setTitle(s.title);
  ctx.focusMode(true);

  const root = h('div');
  const qBox = h('div', { class: 'q-wrap' });
  const modeTxt = immediate ? 'Correção imediata' : 'Correção no fim';
  const headTile = h('span', { class: 'gtile' });
  const headTitle = h('h1');
  const headSub = h('p', { class: 'sub' });
  const headMark = h('span', { class: 'wm', 'aria-hidden': 'true' });
  const ring = h('div', { class: 'ring-mini', role: 'img' }, h('b'));
  const progressFill = h('i', { style: { transform: 'scaleX(0)' } });
  const track = h('div', { class: 'track', role: 'progressbar', 'aria-label': 'Questões respondidas', 'aria-valuemin': '0', 'aria-valuemax': String(s.ids.length) }, progressFill);
  const countEl = h('span', { class: 'count', 'aria-hidden': 'true' });
  s.times = s.times || {};
  const timerEl = h('span', { class: 'timer', role: 'timer', 'aria-live': 'off' });
  const starBtn = h('button', { class: 'icon-btn star', type: 'button', onclick: () => toggleStar() }, icon('star'));
  const prevBtn = h('button', { class: 'btn btn-outline lg', type: 'button', 'aria-label': 'Questão anterior', onclick: () => go(s.cur - 1) }, icon('chevron-left', 'sm'), h('span', { class: 'prev-label' }, 'Anterior'));
  const mainBtn = h('button', { class: 'btn btn-primary lg next', type: 'button' });
  const gridBtn = h('button', { class: 'btn btn-outline lg', type: 'button', 'aria-label': 'Mapa de questões', 'aria-haspopup': 'dialog', onclick: () => openNav() }, icon('layout-grid', 'sm'));

  const chips = [h('span', null, icon('list-checks'), `${s.ids.length} questões`), h('span', null, icon(immediate ? 'circle-check' : 'clipboard-list'), modeTxt)];
  if (s.config.timer) chips.unshift(h('span', null, icon('timer'), `${s.config.timer} min`));

  root.append(...[
    h('div', { class: 'runner-nav' },
      h('a', { class: 'backlink', href: exitHref, onclick: () => { save(); toast('Progresso guardado. Pode continuar mais tarde.'); } }, icon('chevron-left'), 'Sair', h('span', { class: 'sr-only' }, ' do teste (o progresso fica guardado)')),
      h('div', { class: 'tools' }, starBtn)),
    h('section', { class: 'quiz-head', 'aria-labelledby': 'quiz-title' },
      headMark, headTile,
      h('div', null, h('div', { id: 'quiz-title' }, headTitle), headSub, h('div', { class: 'quiz-chips' }, chips)),
      ring),
    h('div', { class: 'quiz-progress' }, track, countEl),
    missing.length ? h('p', { class: 'notice', style: { maxWidth: '50rem', margin: '0 auto var(--s4)' } }, icon('info'), `${missing.length === 1 ? 'Uma questão foi removida' : `${missing.length} questões foram removidas`} do banco desde que este teste começou.`) : null,
    qBox,
    h('div', { class: 'runner-foot' }, h('div', { class: 'runner-foot-in' }, prevBtn, gridBtn, mainBtn))].filter(Boolean));

  const current = () => map.get(s.ids[s.cur]);
  const setProgress = (n) => {
    progressFill.style.transform = `scaleX(${n / s.ids.length})`;
    track.setAttribute('aria-valuenow', String(n));
    countEl.textContent = `${n} / ${s.ids.length}`;
    const p = Math.round((n / s.ids.length) * 100);
    ring.style.setProperty('--p', p);
    ring.firstChild.textContent = `${p}%`;
    ring.setAttribute('aria-label', `${p}% respondido`);
  };
  const save = () => store.saveSession(s);

  function draw({ keepFocus = false } = {}) {
    const { q, subject } = current();
    const result = immediate ? s.results[q.id] : undefined;
    const answered = s.ids.filter((id) => (immediate ? s.results[id] : isAnswered(map.get(id).q, s.answers[id]))).length;
    setProgress(answered);
    ctx.setAccent(subject.color);
    headTile.replaceChildren(icon(subject.icon));
    headMark.replaceChildren(icon(subject.icon, 'watermark'));
    headTitle.textContent = subject.name;
    headSub.textContent = s.subject ? s.title : `${s.title}, várias disciplinas`;
    const starred = store.isStarred(q.id);
    starBtn.setAttribute('aria-pressed', String(starred));
    starBtn.setAttribute('aria-label', starred ? 'Desmarcar questão' : 'Marcar questão para rever');
    prevBtn.disabled = s.cur === 0;

    const node = renderQuestion({
      q, subject, seed: s.seed, answer: s.answers[q.id], result, immediate, number: s.cur + 1, total: s.ids.length, topRight: timerEl,
      onAnswer: (a, opts = {}) => onAnswer(q, a, opts),
      onOverride: () => override(q),
    });
    qBox.replaceChildren(node);

    const last = s.cur === s.ids.length - 1;
    const done = immediate ? !!result : isAnswered(q, s.answers[q.id]);
    mainBtn.className = `btn lg next ${done ? 'btn-primary' : 'btn-outline'}`;
    mainBtn.replaceChildren(...[last ? (done ? 'Ver resultado' : 'Terminar') : done ? 'Seguinte' : 'Saltar', last ? null : icon('chevron-right', 'sm')].filter(Boolean));
    mainBtn.onclick = () => (last ? finish() : go(s.cur + 1));
    if (!keepFocus) focusIfKeyboard(qBox.querySelector('.choice:not([disabled]), .blank, input.field, .order button:not([disabled])'));
  }

  function onAnswer(q, a, { submit = false, keepView = false } = {}) {
    s.answers[q.id] = a;
    if (immediate && submit) {
      commit(s, q);
      save();
      draw({ keepFocus: true });
      qBox.querySelector('.verdict')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      focusIfKeyboard(mainBtn);
      return;
    }
    save();
    if (!keepView) draw({ keepFocus: true });
    else {
      setProgress(s.ids.filter((id) => (immediate ? s.results[id] : isAnswered(map.get(id).q, s.answers[id]))).length);
      const done = !immediate && isAnswered(q, a);
      const last = s.cur === s.ids.length - 1;
      mainBtn.className = `btn lg next ${done ? 'btn-primary' : 'btn-outline'}`;
      mainBtn.replaceChildren(...[last ? (done ? 'Ver resultado' : 'Terminar') : done ? 'Seguinte' : 'Saltar', last ? null : icon('chevron-right', 'sm')].filter(Boolean));
    }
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

  function toggleStar() {
    const on = store.toggleStar(current().q.id);
    draw({ keepFocus: true });
    toast(on ? 'Marcada. Encontra-a em «Questões marcadas».' : 'Desmarcada.');
  }

  function openNav() {
    const cells = s.ids.map((id, i) => {
      const { q } = map.get(id);
      const r = s.results[id];
      let cls = 'navcell', state = 'por responder';
      if (immediate && r && !r.detail?.unanswered) { cls += r.correct ? ' ok' : ' bad'; state = r.correct ? 'certa' : 'errada'; }
      else if (isAnswered(q, s.answers[id])) { cls += ' answered'; state = 'respondida'; }
      if (i === s.cur) cls += ' current';
      const starred = store.isStarred(id);
      return h('button', { class: cls, type: 'button', 'aria-label': `Questão ${i + 1}, ${state}${starred ? ', marcada' : ''}${i === s.cur ? ', atual' : ''}`, onclick: () => { sh.close(); go(i); } },
        String(i + 1), starred ? icon('star', 'badge star') : null);
    });
    const unanswered = s.ids.filter((id) => !(immediate ? s.results[id] : isAnswered(map.get(id).q, s.answers[id]))).length;
    const sh = sheet({
      title: 'Questões', wide: true,
      body: h('div', null,
        h('div', { class: 'navgrid' }, cells),
        h('div', { class: 'legend' },
          immediate ? [
            h('span', null, h('i', { style: { background: 'var(--success-soft)', boxShadow: 'inset 0 0 0 1px var(--success)' } }), 'Certa'),
            h('span', null, h('i', { style: { background: 'var(--danger-soft)', boxShadow: 'inset 0 0 0 1px var(--danger)' } }), 'Errada'),
          ] : h('span', null, h('i', { style: { background: 'var(--accent-soft)', boxShadow: 'inset 0 0 0 1px var(--accent)' } }), 'Respondida'),
          h('span', null, h('i', { style: { background: 'var(--fill)' } }), 'Por responder'),
          h('span', null, icon('star', 'sm'), 'Marcada')),
        unanswered ? h('p', { class: 'muted small', style: { marginTop: 'var(--s4)' } }, `Faltam ${unanswered} por responder.`) : null),
      foot: h('button', { class: 'btn btn-primary lg', type: 'button', onclick: () => { sh.close(); finish(); } }, 'Terminar teste'),
    });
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
      if (!document.hidden) {
        const dt = (now - last) / 1000;
        s.elapsed += dt;
        // tempo por questão: conta enquanto a questão está aberta e ainda não foi corrigida
        const qid = s.ids[s.cur];
        if (!(immediate && s.results[qid])) s.times[qid] = (s.times[qid] || 0) + dt;
      }
      last = now;
      const limit = s.config.timer * 60;
      if (limit) {
        const left = limit - s.elapsed;
        timerEl.replaceChildren(icon('timer', 'sm'), fmtClock(left));
        timerEl.classList.toggle('low', left < 60);
        timerEl.setAttribute('aria-label', `Faltam ${fmtClock(left)}`);
        if (left <= 0) { stop(); finish({ timeUp: true }); return; }
      } else {
        timerEl.replaceChildren(icon('timer', 'sm'), fmtClock(s.elapsed));
        timerEl.setAttribute('aria-label', `Tempo decorrido ${fmtClock(s.elapsed)}`);
      }
      if (now - saveAt > 5000) { saveAt = now; save(); }
    };
    const vis = () => { last = performance.now(); };
    document.addEventListener('visibilitychange', vis);
    handle = setInterval(step, 1000);
    step();
    function stop() { clearInterval(handle); document.removeEventListener('visibilitychange', vis); }
    return { stop };
  })();
  ctx.onLeave(() => { tick.stop(); if (!s.finished) save(); });

  ctx.setKeys((e) => {
    const { q } = current();
    const key = e.key.toLowerCase();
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
    } else if (key === 's') { toggleStar(); e.preventDefault(); }
    else if (key === 'm') { openNav(); e.preventDefault(); }
  });

  draw();
  return root;
}
