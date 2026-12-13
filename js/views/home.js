import { h, icon, bar, plural, pct, fmtDate, confirmDialog, sheet, toast } from '../ui.js';
import * as store from '../store.js';
import { loadCatalog, loadAll, loadSubject } from '../data.js';
import { createSession, pickIds, newSeed, subjectProgress, streakDays, sessionScore, filterQuestions, EMPTY_FILTERS } from '../engine.js';
import { importBankFlow, importBankFile } from './settings.js';

function greeting() {
  const hr = new Date().getHours();
  return hr < 6 ? 'Boa noite' : hr < 13 ? 'Bom dia' : hr < 20 ? 'Boa tarde' : 'Boa noite';
}

export default async function home(ctx) {
  ctx.setTitle('');
  const catalog = await loadCatalog();
  const loaded = (await Promise.all(catalog.map((s) => loadSubject(s.id).catch(() => null)))).filter(Boolean);
  const stats = store.questionStats();
  const attempts = store.allAttempts();
  const total = loaded.reduce((n, s) => n + s.questions.length, 0);
  const seen = loaded.reduce((n, s) => n + s.questions.filter((q) => stats.has(q.id)).length, 0);
  const ok = attempts.filter((a) => a[2] >= 1).length;
  const active = store.activeSessions();
  const randomTest = () => startMixed(ctx, 'Teste aleatório', pickIds(loaded.flatMap((s) => s.questions), Math.min(20, total), newSeed()));
  const root = h('div');

  /* faixa principal */
  const today = new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  const left = h('div', null,
    h('p', { class: 'kicker' }, `${greeting()}. ${today.replace(/^./, (c) => c.toUpperCase())}.`),
    h('div', { class: 'banner-head' },
      h('span', { class: 'emblem' }, icon('book-open')),
      h('div', null, h('h1', null, 'Véspera'), h('p', { class: 'lead' }, 'O seu banco de questões para a NOVA Medicina.'))),
    h('p', { class: 'desc' }, 'Questões organizadas por disciplina: casos clínicos, exames de anos anteriores e bancos temáticos, sempre à mão.'));
  if (active.length) {
    const s = active[0];
    const subj = catalog.find((c) => c.id === s.subject);
    const answered = s.ids.filter((id) => s.answers[id] != null).length;
    left.append(h('div', { class: 'banner-resume' },
      h('div', null,
        h('b', null, s.title),
        h('span', null, `${subj ? `${subj.name}, ` : ''}${answered} de ${s.ids.length} respondidas`),
        h('div', { style: { marginTop: 'var(--s2)' } }, bar(answered / s.ids.length, 'on-color'))),
      h('div', { class: 'btn-row' },
        h('button', {
          class: 'btn btn-glass', type: 'button', onclick: async () => {
            if (await confirmDialog({ title: 'Descartar este teste?', message: 'As respostas já corrigidas continuam nas estatísticas.', confirm: 'Descartar', destructive: true })) {
              store.deleteSession(s.id); ctx.navigate('#/', { replace: true });
            }
          },
        }, 'Descartar'),
        h('a', { class: 'btn btn-white', href: `#/teste/${s.id}` }, icon('play', 'sm'), 'Continuar'))));
  } else if (total) {
    left.append(h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn-white lg', type: 'button', onclick: randomTest }, icon('shuffle', 'sm'), 'Teste aleatório'),
      h('a', { class: 'btn btn-glass lg', href: '#/questoes' }, icon('search', 'sm'), 'Explorar questões')));
  }
  const glass = h('div', { class: 'glass-stats' },
    glassStat('layers', String(loaded.length), loaded.length === 1 ? 'disciplina' : 'disciplinas'),
    glassStat('file-text', String(total), 'questões'),
    attempts.length ? glassStat('circle-check', pct(ok / attempts.length), 'certas') : glassStat('target', String(seen), 'respondidas'));
  root.append(h('section', { class: 'banner', 'aria-label': 'Véspera' }, waveSVG(), h('div', { class: 'banner-grid' }, left, glass)));

  /* coluna principal */
  const mainCol = h('div');
  mainCol.append(h('section', { 'aria-labelledby': 'h-subjects' },
    h('div', { class: 'section-head' }, h('div', null, h('h2', { class: 'section-title', id: 'h-subjects' }, icon('book-open'), 'Disciplinas'), h('p', { class: 'section-sub' }, 'Escolha uma disciplina para ver tópicos, predefinições e progresso.'))),
    loaded.length
      ? h('div', { class: 'subject-list' }, loaded.map((s) => subjectRow(s, active.find((a) => a.subject === s.id))))
      : h('p', { class: 'notice error' }, icon('triangle-alert'), 'Não foi possível carregar as disciplinas. Verifique a ligação e recarregue a página.'),
    dropzone(ctx)));

  const presets = [];
  for (const s of loaded) for (const p of [...(s.presets || []), ...store.userPresets(s.id)]) presets.push({ s, p });
  if (presets.length) {
    mainCol.append(h('section', { class: 'section', 'aria-labelledby': 'h-presets' },
      h('div', { class: 'section-head' }, h('div', null, h('h2', { class: 'section-title', id: 'h-presets' }, icon('star'), 'Predefinições'), h('p', { class: 'section-sub' }, 'Testes prontos a começar. Toque no nome para os ajustar antes.'))),
      h('div', { class: 'preset-grid' }, presets.map(({ s, p }) => presetCard(ctx, s, p)))));
  }

  /* coluna lateral */
  const aside = h('aside');
  aside.append(h('div', { class: 'side-card' },
    h('h2', null, icon('sliders-horizontal'), 'Criar teste personalizado'),
    h('p', null, 'Escolha a disciplina, os tópicos, o número de questões e o formato do teste.'),
    h('button', { class: 'btn btn-primary lg', type: 'button', onclick: () => chooseSubject(ctx, loaded) }, icon('plus', 'sm'), 'Criar teste')));
  aside.append(h('div', { class: 'side-card' },
    h('h2', null, icon('chart-column'), 'O seu progresso'),
    attempts.length
      ? h('div', { class: 'mini-stats' },
        h('div', null, h('b', null, String(seen)), h('span', null, `de ${total} respondidas`)),
        h('div', null, h('b', null, pct(ok / attempts.length)), h('span', null, 'respostas certas')),
        h('div', null, h('b', null, String(streakDays())), h('span', null, streakDays() === 1 ? 'dia seguido' : 'dias seguidos')),
        h('div', null, h('b', null, String(store.finishedSessions().length)), h('span', null, 'testes terminados')))
      : h('p', null, 'Ainda não respondeu a nenhuma questão. O progresso fica guardado neste browser.')));
  aside.append(h('div', { class: 'side-card' },
    h('h2', null, icon('shuffle'), 'Teste aleatório'),
    h('p', null, 'Deixe o Véspera escolher 20 questões de todas as disciplinas, com correção imediata.'),
    h('button', { class: 'btn btn-outline', type: 'button', onclick: randomTest }, 'Gerar teste aleatório', icon('arrow-right', 'sm'))));
  const wrongIds = loaded.flatMap((s) => s.questions.filter((q) => store.statusOf(q.id) === 'wrong').map((q) => q.id));
  if (wrongIds.length) {
    aside.append(h('div', { class: 'side-card' },
      h('h2', null, icon('rotate-ccw'), 'Rever as que errei'),
      h('p', null, `${plural(wrongIds.length, 'questão errada', 'questões erradas')} na última tentativa.`),
      h('button', { class: 'btn btn-outline', type: 'button', onclick: () => startMixed(ctx, 'Revisão de erros', pickIds(wrongIds.map((id) => ({ id })), Math.min(40, wrongIds.length), newSeed())) }, 'Rever agora', icon('arrow-right', 'sm'))));
  }
  const done = store.finishedSessions().slice(0, 3);
  if (done.length) {
    aside.append(h('div', { class: 'side-card' },
      h('h2', null, icon('history'), 'Últimos testes'),
      h('div', { class: 'group', style: { marginTop: 'var(--s3)', boxShadow: 'none', background: 'var(--surface-2)' } }, done.map((s) => {
        const sc = sessionScore(s);
        return h('a', { class: 'row', href: `#/resultado/${s.id}` },
          h('span', { class: 'grow' }, h('span', { class: 'row-title' }, s.title), h('span', { class: 'row-sub' }, fmtDate(s.finished))),
          h('span', { class: 'count' }, `${sc.correct}/${sc.total}`), icon('chevron-right', 'chev'));
      }))));
  }

  root.append(h('div', { class: 'layout-2 section' }, mainCol, aside));
  return root;
}

function glassStat(ic, value, text) {
  return h('div', { class: 'glass-stat' }, icon(ic), h('b', null, value), h('span', null, text));
}

export function waveSVG() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'wave'); svg.setAttribute('viewBox', '0 0 600 300'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  for (const [d, o] of [['M0 260 C 150 170 300 330 600 150 L600 300 L0 300 Z', 0.55], ['M120 300 C 260 200 420 290 600 210 L600 300 Z', 0.8]]) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', '#fff'); p.setAttribute('opacity', o); svg.append(p);
  }
  return svg;
}

function subjectRow(s, activeSession) {
  const p = subjectProgress(s);
  const topics = s.taxonomy.facets.find((f) => f.id === 'topic')?.values.length || 0;
  const state = !p.seen ? ['new', 'Por começar', 'circle'] : p.seen >= p.total ? ['done', 'Concluída', 'circle-check'] : ['going', 'Em progresso', 'activity'];
  const action = activeSession
    ? h('a', { class: 'btn btn-primary', href: `#/teste/${activeSession.id}` }, icon('play', 'sm'), 'Continuar teste')
    : h('a', { class: 'btn btn-primary', href: `#/d/${s.id}/novo` }, icon('play', 'sm'), p.seen ? 'Continuar' : 'Começar');
  return h('article', { class: 'subject-row', style: { '--c': s.color } },
    h('span', { class: 'gtile', style: { '--c': s.color } }, icon(s.icon)),
    h('div', null,
      h('h3', null, h('a', { href: `#/d/${s.id}` }, s.name)),
      h('span', { class: `status-pill ${state[0]}` }, icon(state[2]), state[1]),
      h('div', { class: 'meta-line' },
        h('span', null, icon('list-checks'), plural(s.questions.length, 'questão', 'questões')),
        topics ? h('span', null, icon('layers'), plural(topics, 'tópico', 'tópicos')) : null,
        h('span', null, icon('circle-check'), `${p.total ? Math.round((p.seen / p.total) * 100) : 0}% respondido`),
        p.accuracy != null ? h('span', null, icon('target'), `${pct(p.accuracy)} certas`) : null),
      h('div', { class: 'progress' }, bar(p.total ? p.seen / p.total : 0)),
      h('div', { class: 'btn-row' }, action)),
    h('div', { class: 'side' },
      h('span', { class: 'count-pill' }, s.local ? 'Importado' : plural(s.questions.length, 'questão', 'questões'), icon('chevron-right', 'sm')),
      h('span', { class: 'deco', 'aria-hidden': 'true' }, icon(s.icon))));
}

export function presetCard(ctx, s, p) {
  const count = filterQuestions(s.questions, { ...EMPTY_FILTERS, ...p.filters }).length;
  const n = Math.min(p.n || 20, count);
  const start = () => {
    if (!count) { toast('Esta predefinição não tem questões disponíveis.'); return; }
    const seed = newSeed();
    const sess = createSession({
      subject: s.id, title: p.name, ids: pickIds(filterQuestions(s.questions, { ...EMPTY_FILTERS, ...p.filters }), n, seed),
      config: { filters: { ...EMPTY_FILTERS, ...p.filters }, n, mode: p.mode || 'treino', feedback: p.feedback || (p.mode === 'exame' ? 'fim' : 'imediato'), timer: p.timer || 0, seed },
    });
    ctx.navigate(`#/teste/${sess.id}`);
  };
  const parts = [`${n} questões`, p.mode === 'exame' ? 'modo exame' : 'modo treino'];
  if (p.timer) parts.push(`${p.timer} min`);
  return h('article', { class: 'preset-card', style: { '--accent': s.color } },
    h('span', { class: 'gtile', style: { '--c': s.color } }, icon(s.icon)),
    h('h3', null, h('a', { href: `#/d/${s.id}/novo?preset=${encodeURIComponent(p.id)}`, style: { color: 'inherit', textDecoration: 'none' } }, p.name)),
    h('p', { class: 'meta' }, parts.join(', ')),
    h('p', { class: 'meta' }, s.name),
    h('div', { class: 'foot' },
      h('button', { class: 'btn btn-outline', type: 'button', onclick: start, disabled: !count }, icon('play', 'sm'), 'Iniciar')));
}

function dropzone(ctx) {
  const zone = h('div', { class: 'dropzone section', style: { marginTop: 'var(--s4)' } },
    icon('file-up'),
    h('div', { class: 'grow' }, h('b', null, 'Importar ficheiro JSON'), h('span', null, 'Arraste um ficheiro .json para aqui, ou escolha-o no dispositivo. Fica só neste browser.')),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => importBankFlow(ctx) }, icon('upload', 'sm'), 'Escolher ficheiro'));
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault(); zone.classList.remove('over');
    const f = e.dataTransfer?.files?.[0];
    if (f) importBankFile(ctx, f);
  });
  return zone;
}

function chooseSubject(ctx, subjects) {
  if (subjects.length === 1) { ctx.navigate(`#/d/${subjects[0].id}/novo`); return; }
  const sh = sheet({
    title: 'Escolha a disciplina', grouped: true, closeLabel: 'Cancelar',
    body: h('div', { class: 'group' }, subjects.map((s) => h('button', {
      class: 'row has-tile', type: 'button', onclick: () => { sh.close(); ctx.navigate(`#/d/${s.id}/novo`); },
    }, h('span', { class: 'gtile sm', style: { '--c': s.color } }, icon(s.icon)),
    h('span', { class: 'grow' }, h('span', { class: 'row-title' }, s.name), h('span', { class: 'row-sub' }, plural(s.questions.length, 'questão', 'questões'))),
    icon('chevron-right', 'chev')))),
  });
}

export function presetSummary(p) {
  const parts = [`${p.n || 20} questões`, p.mode === 'exame' ? 'modo exame' : 'modo treino'];
  if (p.timer) parts.push(`${p.timer} min`);
  return parts.join(', ');
}

export async function startMixed(ctx, title, ids) {
  if (!ids.length) { toast('Não há questões para este teste.'); return; }
  await loadAll();
  const s = createSession({ subject: null, title, ids, config: { filters: EMPTY_FILTERS, n: ids.length, mode: 'treino', feedback: 'imediato', timer: 0 } });
  ctx.navigate(`#/teste/${s.id}`);
}
