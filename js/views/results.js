import { h, icon, notFound, segmented, plural, fmtDate, fmtClock, toast, focusIfKeyboard, button, bar } from '../ui.js';
import { K, badge, layerCard } from '../kumo.js';
import { pageHeader, sectionHead, list as klist, listRow } from '../components/blocks.js';
import * as store from '../store.js';
import { questionsByIds, subjectMeta, label } from '../data.js';
import { sessionScore, createSession, grade, filtersToParams, pointsOf } from '../engine.js';
import { renderQuestion } from '../components/question.js';
import { applyHighlights } from '../components/highlight.js';
import { plain } from '../md.js';
import { shareSheet } from '../share.js';
import { startWeak } from './home.js';
import { printSheet } from '../print.js';

export default async function results(ctx) {
  const [sid] = ctx.params;
  const s = store.getSession(sid);
  if (!s) throw notFound('Este resultado já não existe. Os resultados mais antigos são apagados automaticamente.');
  if (!s.finished) { ctx.navigate(`#/teste/${s.id}`, { replace: true }); return h('div'); }
  const map = await questionsByIds(s.ids);
  const ids = s.ids.filter((id) => map.has(id));
  const meta = s.subject ? await subjectMeta(s.subject) : null;
  ctx.setTitle(`Resultado, ${s.title}`);

  const sc = sessionScore({ ...s, ids });
  const frac = sc.total ? sc.correct / sc.total : 0;
  const times = s.times || {};
  const hasTimes = ids.some((id) => times[id] > 0);
  const timeOf = (id) => (times[id] > 0 ? times[id] : null);
  const stateOf = (id) => {
    const r = s.results[id];
    if (!r || r.detail?.unanswered) return 'none';
    if (r.correct) return 'ok';
    return r.score > 0 ? 'part' : 'bad';
  };
  const STATE = { ok: ['Certa', 'var(--ok)'], part: ['Parcial', 'var(--part)'], bad: ['Errada', 'var(--bad)'], none: ['Sem resposta', 'var(--none)'] };
  if (meta) ctx.setAccent(meta);

  const root = h('div');
  root.append(button({ variant: 'ghost', size: 'sm', icon: 'caret-left', href: meta ? `#/d/${meta.id}` : '#/', class: 'backlink' }, meta ? meta.name : 'Início'));
  root.append(pageHeader({ title: 'Resultado', sub: `${s.title}, ${fmtDate(s.finished)}` }));

  // Pontos: só se mostram quando o teste tem questões que valem mais de 1 ponto
  // (várias corretas, completar frases, ordenar); senão seriam iguais às certas.
  const pts = ids.reduce((acc, id) => {
    const p = pointsOf(map.get(id).q, s.results[id]);
    return { points: acc.points + p.points, max: acc.max + p.max };
  }, { points: 0, max: 0 });
  const showPoints = pts.max > ids.length;
  const fmtPts = (n) => (Number.isInteger(n) ? String(n) : n.toLocaleString('pt-PT', { maximumFractionDigits: 1 }));

  const counts = { ok: 0, part: 0, bad: 0, none: 0 };
  ids.forEach((id) => counts[stateOf(id)]++);
  const totalTime = hasTimes ? ids.reduce((n, id) => n + (timeOf(id) || 0), 0) : s.elapsed;
  const answeredTimes = ids.map(timeOf).filter((t) => t != null);
  const avg = answeredTimes.length ? answeredTimes.reduce((a, b) => a + b, 0) / answeredTimes.length : null;

  root.append(h('section', { class: `${K.layerCard.root} score`, 'aria-labelledby': 'h-score' }, h('div', { class: `${K.layerCard.primary} score-in` },
    donut(ids, stateOf, timeOf, STATE, frac, (i) => openQuestion(i)),
    h('div', null,
      h('h2', { id: 'h-score', class: K.text.heading2 }, `${sc.correct} de ${sc.total} certas`),
      h('div', { class: 'legend-inline' }, Object.entries(STATE).filter(([k]) => counts[k]).map(([k, [text, color]]) =>
        h('span', null, h('i', { style: { background: color } }), `${text} (${counts[k]})`))),
      h('div', { class: 'score-facts' },
        h('div', { class: 'score-fact ok' }, h('b', null, String(counts.ok)), h('span', null, 'certas')),
        showPoints ? h('div', { class: 'score-fact' }, h('b', null, `${fmtPts(pts.points)}/${pts.max}`), h('span', null, 'pontos')) : null,
        h('div', { class: 'score-fact bad' }, h('b', null, String(counts.bad + counts.part)), h('span', null, 'erradas')),
        counts.none ? h('div', { class: 'score-fact' }, h('b', null, String(counts.none)), h('span', null, 'sem resposta')) : null,
        h('div', { class: 'score-fact' }, h('b', null, fmtClock(s.elapsed)), h('span', null, s.config.timer ? `de ${s.config.timer} min` : 'tempo total')),
        avg != null ? h('div', { class: 'score-fact' }, h('b', null, fmtClock(avg)), h('span', null, 'por resposta, em média')) : null)))));

  const wrongIds = ids.filter((id) => !s.results[id]?.correct);
  const actions = h('div', { class: 'btn-row result-actions' },
    wrongIds.length ? button({
      variant: 'primary', icon: 'arrow-counter-clockwise',
      onclick: () => {
        const n = createSession({ subject: s.subject, title: `Repetir erradas: ${s.title}`, ids: wrongIds, config: { ...s.config, n: wrongIds.length, feedback: 'imediato', mode: 'treino', timer: 0, seed: undefined } });
        ctx.navigate(`#/teste/${n.id}`);
      },
    }, `Repetir as que falhei (${wrongIds.length})`) : null,
    meta && s.config.filters ? button({
      variant: 'secondary', icon: 'shuffle',
      href: `#/d/${meta.id}/novo?${(() => { const p = filtersToParams(s.config.filters); p.set('n', s.config.n); p.set('m', s.config.mode); p.set('c', s.config.feedback === 'fim' ? 'fim' : 'imediata'); if (s.config.timer) p.set('tm', s.config.timer); return p; })()}`,
    }, 'Novo teste igual') : null,
    button({ variant: 'secondary', icon: 'share-network', 'aria-haspopup': 'dialog', onclick: () => shareSheet({ subject: s.subject, title: s.title, ids: s.ids, seed: s.seed, mode: s.config.feedback === 'fim' ? 'exame' : 'treino', timer: s.config.timer || 0 }) }, 'Partilhar teste'),
    button({ variant: 'secondary', icon: 'printer', 'aria-haspopup': 'dialog', onclick: () => printSheet({ title: s.title, ids, seed: s.seed, mode: 'full' }) }, 'Imprimir'),
    button({ variant: 'secondary', href: meta ? `#/d/${meta.id}` : '#/' }, 'Concluir'));
  root.append(actions);

  /* por tópico */
  const byTopic = new Map();
  for (const id of ids) {
    const { q, subject } = map.get(id);
    const roots = [...new Set((q.tags.topic || []).map((t) => t.split('/')[0]))];
    for (const t of roots) {
      const key = `${subject.id}:${t}`;
      const e = byTopic.get(key) || { name: label(subject, 'topic', t), id: t, subject, n: 0, ok: 0 };
      e.n++; if (s.results[id]?.correct) e.ok++;
      byTopic.set(key, e);
    }
  }
  if (byTopic.size > 1) {
    const rows = [...byTopic.values()].sort((a, b) => a.ok / a.n - b.ok / b.n);
    // Treinar os tópicos com erros (até três), só nos testes de uma disciplina.
    const weak = meta ? rows.filter((r) => r.ok < r.n && r.subject.id === meta.id).slice(0, 3) : [];
    root.append(h('section', { class: 'section', 'aria-labelledby': 'h-topic' },
      sectionHead({
        title: 'Por tópico', id: 'h-topic', icon: 'stack', sub: 'Ordenado do tópico com mais erros para o com menos.',
        actions: weak.length ? button({ variant: 'secondary', icon: 'target', onclick: () => startWeak(ctx, weak[0].subject, weak.map((r) => r.id)) }, weak.length === 1 ? 'Treinar este tópico' : `Treinar os ${weak.length} mais fracos`) : null,
      }),
      layerCard({ tag: 'div', bodyClass: 'flush' }, klist(rows.map((r) => listRow({
        title: r.name, chevron: false, trail: h('span', { class: 'topic-trail' }, bar(r.ok / r.n, 'success'), badge('secondary', `${r.ok} de ${r.n}`)),
      }))))));
  }

  /* questões */
  let view = wrongIds.length ? 'wrong' : 'all';
  // Assinaladas durante o teste (só deste teste), para rever depois.
  const flags = new Set((s.flags || []).filter((id) => ids.includes(id)));
  const inView = (id) => view === 'all' || (view === 'flag' ? flags.has(id) : view === 'wrong' ? !s.results[id]?.correct : s.results[id]?.correct);
  const list = h('div', { class: `${K.layerCard.root} qlist` });
  const drawList = () => {
    const shown = ids.filter(inView);
    if (!shown.length) { list.replaceChildren(h('p', { class: `klist-row ${K.text.secondary}` }, view === 'wrong' ? 'Nenhuma errada.' : view === 'flag' ? 'Nenhuma assinalada.' : 'Nenhuma.')); return; }
    list.replaceChildren(...shown.map((id) => {
      const i = s.ids.indexOf(id);
      const { q, subject } = map.get(id);
      const r = s.results[id];
      const state = r?.detail?.unanswered ? ['warning-circle', 'Sem resposta', 'bad'] : r?.correct ? ['check-circle', 'Certa', 'ok'] : ['x-circle', r?.score > 0 ? 'Parcial' : 'Errada', 'bad'];
      const body = h('div', { class: 'qdetail' });
      const det = h('details', { class: 'qitem', id: `rq-${i}` },
        h('summary', { class: 'klist-row' },
          h('span', { class: 'row-num' }, String(i + 1)),
          h('span', { class: 'grow' }, h('span', { class: 'qrow-text' }, plain(q.prompt)),
            h('span', { class: 'qrow-meta' }, h('span', { class: `state ${state[2]}` }, icon(state[0]), state[1]),
              flags.has(id) ? h('span', { class: 'state flagged' }, icon('flag-fill'), 'Assinalada') : null,
              timeOf(id) != null ? h('span', { class: 'qtime' }, icon('timer'), fmtClock(timeOf(id))) : null)),
          icon('caret-down', 'chev')),
        body);
      det.addEventListener('toggle', () => {
        if (!det.open || body.childElementCount) return;
        const drawQ = () => body.replaceChildren(renderQuestion({
          q, subject, seed: s.seed, answer: s.answers[id], result: s.results[id], showMeta: true, number: i + 1, total: s.ids.length,
          onOverride: () => {
            s.answers[id] = { ...s.answers[id], override: true };
            s.results[id] = grade(q, s.answers[id]);
            store.amendLastAttempt(id, 1); store.saveSession(s); toast('Contada como certa.');
            ctx.navigate(`#/resultado/${s.id}`, { replace: true });
          },
        }));
        drawQ();
        applyHighlights(body, s.hl?.[id]); // os realces feitos durante o teste
      });
      return det;
    }));
  };
  root.append(h('section', { class: 'section', 'aria-labelledby': 'h-qs' },
    sectionHead({ title: 'Questões', id: 'h-qs', icon: 'list-checks' }),
    h('div', { class: 'view-tabs' }, segmented({
      label: 'Mostrar', value: view,
      options: [['wrong', `Erradas (${wrongIds.length})`], ['right', `Certas (${sc.correct})`], ...(flags.size ? [['flag', `Assinaladas (${flags.size})`]] : []), ['all', `Todas (${ids.length})`]],
      onChange: (v) => { view = v; drawList(); },
    })),
    list));
  drawList();

  function openQuestion(i) {
    const id = s.ids[i];
    const shownNow = inView(id);
    if (!shownNow) {
      view = 'all';
      root.querySelector('.view-tabs [role="radio"]:last-child')?.click();
      drawList();
    }
    const det = root.querySelector(`#rq-${i}`);
    if (!det) return;
    det.open = true;
    det.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    focusIfKeyboard(det.querySelector('summary'));
  }
  return root;
}

/* Anel com um segmento por questão, pela ordem do teste. */
function donut(ids, stateOf, timeOf, STATE, frac, onPick) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Resultado de cada questão');
  const n = ids.length, cx = 100, cy = 100, r = 82;
  const gap = n > 1 ? Math.min(3, 90 / n) : 0;
  const pt = (deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  ids.forEach((id, i) => {
    const st = stateOf(id);
    const a0 = -90 + (i * 360) / n + gap / 2;
    const a1 = -90 + ((i + 1) * 360) / n - gap / 2;
    let el;
    if (n === 1) {
      el = document.createElementNS(NS, 'circle');
      el.setAttribute('cx', cx); el.setAttribute('cy', cy); el.setAttribute('r', r);
    } else {
      const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
      el = document.createElementNS(NS, 'path');
      el.setAttribute('d', `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`);
    }
    const t = timeOf(id);
    const text = `Questão ${i + 1}: ${STATE[st][0].toLowerCase()}${t != null ? `, ${fmtClock(t)}` : ''}`;
    el.setAttribute('class', 'seg');
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke-width', '18');
    el.style.stroke = STATE[st][1];
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', text);
    const title = document.createElementNS(NS, 'title');
    title.textContent = text;
    el.append(title);
    el.addEventListener('click', () => onPick(i));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i); } });
    svg.append(el);
  });
  return h('div', { class: 'donut' }, svg,
    h('div', { class: 'donut-center' }, h('div', null, h('b', null, `${Math.round(frac * 100)}%`), h('span', null, 'certas'))));
}
