// Página de um teste partilhado (#/partilha?...): mostra o que é e começa-o.
import { h, icon, plural, button, subjectTile, fmtDate } from '../ui.js';
import { layerCard, badge, banner as kbanner, empty as kempty } from '../kumo.js';
import { pageHeader } from '../components/blocks.js';
import { termLabel } from '../curriculum.js';
import * as store from '../store.js';
import { questionsByIds, subjectMeta } from '../data.js';
import { createSession } from '../engine.js';
import { readShare } from '../share.js';

export default async function sharePage(ctx) {
  const t = readShare(ctx.query);
  ctx.setTitle('Teste partilhado');
  if (!t) {
    return kempty({ icon: 'link', heading: 'h1', title: 'Esta ligação está incompleta',
      text: 'Pode ter sido cortada ao copiar. Peça a quem a enviou que a copie outra vez.',
      action: button({ variant: 'primary', icon: 'house', href: '#/' }, 'Ir para o início') });
  }
  const meta = t.subject ? await subjectMeta(t.subject) : null;
  if (meta) ctx.setAccent(meta);
  ctx.setTitle(t.title);

  const map = await questionsByIds(t.ids);
  const ids = t.ids.filter((id) => map.has(id));
  const missing = t.ids.length - ids.length;
  const root = h('div', { class: 'share-page' });
  root.append(pageHeader({
    tile: meta ? subjectTile(meta, 'lg') : h('span', { class: 'gtile lg', 'aria-hidden': 'true' }, icon('users-three')),
    kicker: ['Teste partilhado', meta?.name, meta ? termLabel(meta, true) : null].filter(Boolean).join(' · '),
    title: t.title,
    sub: 'Faz as mesmas questões que quem o partilhou, pela mesma ordem e com as opções na mesma ordem. O progresso e o resultado ficam só neste aparelho.',
  }));

  if (!ids.length) {
    root.append(kempty({ icon: 'question', title: 'Estas questões não existem neste site',
      text: 'Podem vir de um ficheiro que quem partilhou importou no seu browser.',
      action: button({ variant: 'primary', icon: 'house', href: '#/' }, 'Ir para o início') }));
    return root;
  }

  const chips = [
    badge('secondary', icon('list-checks'), plural(ids.length, 'questão', 'questões')),
    badge('secondary', icon(t.mode === 'exame' ? 'clipboard-text' : 'check-circle'), t.mode === 'exame' ? 'Modo exame: correção no fim' : 'Modo treino: correção imediata'),
    badge('secondary', icon('timer'), t.timer ? `${t.timer} min` : 'Sem limite de tempo'),
  ];

  const start = (at = 0) => {
    const s = createSession({
      subject: t.subject && meta ? t.subject : null, title: t.title, ids,
      config: { filters: null, n: ids.length, mode: t.mode, feedback: t.mode === 'exame' ? 'fim' : 'imediato', timer: t.timer, seed: t.seed },
    });
    s.share = t.key;
    s.cur = Math.min(at, ids.length - 1);
    store.saveSession(s);
    ctx.navigate(`#/teste/${s.id}`);
  };

  // Quem já abriu esta ligação continua o teste em vez de começar outro.
  const mine = [...store.activeSessions(), ...store.finishedSessions()].find((s) => s.share === t.key);
  const pos = Math.min(t.pos, ids.length - 1);
  let actions;
  if (mine && !mine.finished) {
    const done = Object.keys(mine.results || {}).length || Object.keys(mine.answers || {}).length;
    actions = [
      h('p', { class: 'share-state' }, icon('clock-counter-clockwise'), `Já começou este teste: ${done} de ${mine.ids.length} respondidas.`),
      h('div', { class: 'btn-row' },
        button({ variant: 'primary', size: 'lg', icon: 'play', href: `#/teste/${mine.id}` }, 'Continuar teste'),
        button({ variant: 'secondary', size: 'lg', icon: 'arrow-counter-clockwise', onclick: () => start(0) }, 'Começar de novo')),
    ];
  } else if (mine) {
    actions = [
      h('p', { class: 'share-state' }, icon('check-circle'), `Já fez este teste (${fmtDate(mine.finished)}).`),
      h('div', { class: 'btn-row' },
        button({ variant: 'primary', size: 'lg', icon: 'chart-bar', href: `#/resultado/${mine.id}` }, 'Ver o meu resultado'),
        button({ variant: 'secondary', size: 'lg', icon: 'arrow-counter-clockwise', onclick: () => start(0) }, 'Fazer outra vez')),
    ];
  } else {
    actions = [h('div', { class: 'btn-row' },
      button({ variant: 'primary', size: 'lg', icon: 'play', onclick: () => start(0) }, 'Começar teste'),
      pos > 0 ? button({ variant: 'secondary', size: 'lg', icon: 'skip-forward', onclick: () => start(pos) }, `Começar na questão ${pos + 1}`) : null)];
  }

  root.append(...[
    missing ? kbanner({ variant: 'alert', icon: 'info', class: 'share-missing' },
      `${missing === 1 ? 'Uma questão não existe' : `${missing} questões não existem`} neste site (podem vir de um ficheiro importado). O teste fica com ${plural(ids.length, 'questão', 'questões')}.`) : null,
    layerCard({ tag: 'section', title: h('span', { class: 'kcard-title' }, icon('users-three'), 'O teste'), class: 'share-card', bodyClass: 'share-card-body' },
      h('div', { class: 'share-chips' }, chips),
      ...actions),
  ].filter(Boolean));
  return root;
}
