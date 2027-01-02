// Descarregar um teste em PDF: todas as questões numa folha simples,
// com as opções pela mesma ordem e as mesmas letras do teste no ecrã (a
// semente). Pode levar as soluções no fim ou a correção depois de cada questão.
import { h, icon, sheet, toast, button } from './ui.js';
import { md } from './md.js';
import { questionsByIds, label, topicPath, formatOf } from './data.js';
import { choiceOrder, clozeBank, orderStart } from './engine.js';
import { resolveSrc } from './images.js';

const LETTERS = 'ABCDEFGHIJ';
const MODES = [
  ['none', 'file-text', 'Só as questões', 'Para resolver sem ajuda, sem respostas.'],
  ['key', 'list-checks', 'Com as soluções no fim', 'Uma grelha com as respostas certas na última página.'],
  ['full', 'lightbulb', 'Com a correção', 'A resposta certa e a explicação depois de cada questão.'],
];

/** Folha «Descarregar PDF»: escolhe o que leva e abre o diálogo do browser para guardar o PDF. */
export function printSheet(test) {
  let mode = test.mode || 'none';
  const cards = h('div', { class: 'mode-cards print-modes', role: 'radiogroup', 'aria-label': 'O que leva o PDF' });
  const draw = () => cards.replaceChildren(...MODES.map(([v, ic, title, text], i) => {
    const on = mode === v;
    return h('button', {
      type: 'button', role: 'radio', class: `mode-card${on ? ' on' : ''}`, 'aria-checked': String(on), tabindex: on ? '0' : '-1',
      onclick: () => { mode = v; draw(); cards.querySelector('[aria-checked="true"]')?.focus(); },
      onkeydown: (e) => {
        const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!dir) return;
        e.preventDefault();
        mode = MODES[(i + dir + MODES.length) % MODES.length][0]; draw();
        cards.querySelector('[aria-checked="true"]')?.focus();
      },
    },
    h('span', { class: 'gtile sm' }, icon(ic)),
    h('span', { class: 'mode-text' }, h('b', null, title), h('span', null, text)),
    icon(on ? 'check-circle' : 'circle', 'mode-check'));
  }));
  draw();
  const go = button({
    variant: 'primary', icon: 'download-simple', onclick: async () => {
      go.disabled = true;
      try { await printTest({ ...test, mode }); sh.close(); }
      catch { toast('Não foi possível preparar o PDF. Verifique a ligação.'); }
      finally { go.disabled = false; }
    },
  }, 'Descarregar');
  const n = test.ids.length;
  const sh = sheet({
    title: 'Descarregar PDF',
    body: h('div', { class: 'print-body' },
      h('p', null, n === 1 ? 'A questão sai' : `As ${n} questões saem`, ' pela ordem do teste e com as mesmas letras nas opções. No diálogo que se abre, escolha «Guardar como PDF» como destino.'),
      cards),
    foot: [button({ variant: 'secondary', onclick: () => sh.close() }, 'Cancelar'), go],
  });
  return sh;
}

/** Monta a folha de impressão, espera pelas imagens e abre o diálogo do browser. */
export async function printTest({ title, ids, seed = 0, mode = 'none' }) {
  const map = await questionsByIds(ids);
  const pending = [];
  const list = ids.filter((id) => map.has(id)).map((id) => map.get(id));
  const subjects = [...new Set(list.map((x) => x.subject.name))];
  const date = new Date().toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
  const body = h('div', { class: 'pr-body' },
    h('header', { class: 'pr-head' },
      h('div', null,
        h('h1', null, title || 'Teste'),
        h('p', null, [subjects.join(', '), `${list.length} ${list.length === 1 ? 'questão' : 'questões'}`, date].filter(Boolean).join(' · '))),
      h('span', { class: 'pr-brand' }, 'Véspera')),
    list.map(({ q, subject }, i) => printQuestion(q, subject, i + 1, seed, mode === 'full', pending)));
  // As margens da página são nossas (@page sem margens tira o cabeçalho e o
  // rodapé do browser: título, endereço, data). A tabela repete o espaço de
  // cima e de baixo em todas as páginas. As soluções vão numa tabela à parte:
  // o Firefox não muda de página dentro de uma célula, só entre blocos.
  const frame = (content, cls = '') => h('table', { class: `pr-frame ${cls}`.trim(), role: 'presentation' },
    h('thead', null, h('tr', null, h('td', null, h('div', { class: 'pr-space' })))),
    h('tfoot', null, h('tr', null, h('td', null, h('div', { class: 'pr-space' })))),
    h('tbody', null, h('tr', null, h('td', null, content))));
  const root = h('div', { id: 'print-root', class: 'print-root' },
    frame(body), mode === 'key' ? frame(answerKey(list, seed, title), 'pr-break') : null);
  // O Firefox só deixa de imprimir o título, o endereço, as páginas e a data
  // quando a margem da página por defeito é zero (não olha para @page pr).
  const pageRule = h('style', { id: 'print-page' }, '@page { size: A4; margin: 0; }');

  document.getElementById('print-root')?.remove();
  document.getElementById('print-page')?.remove();
  document.head.append(pageRule);
  document.body.append(root);
  document.body.classList.add('printing');
  // O nome do PDF guardado vem do título da página.
  const pageTitle = document.title;
  document.title = [title || 'Teste', subjects.length === 1 ? subjects[0] : null].filter(Boolean).join(' - ');
  await Promise.all(pending);
  await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode?.().catch(() => null)));
  const done = () => { root.remove(); pageRule.remove(); document.body.classList.remove('printing'); document.title = pageTitle; };
  addEventListener('afterprint', done, { once: true });
  window.print();
  // Alguns browsers (no telemóvel) não avisam quando o diálogo fecha.
  setTimeout(() => { if (!matchMedia('print').matches) { removeEventListener('afterprint', done); done(); } }, 60000);
}

function printQuestion(q, subject, n, seed, full, pending) {
  const src = (q.tags?.source || []).map((x) => label(subject, 'source', x));
  const topic = (q.tags?.topic || []).map((t) => topicPath(subject, t));
  const el = h('section', { class: 'pr-q' },
    h('div', { class: 'pr-num' }, h('b', null, `${n}.`), h('span', null, [...src, ...topic].join(' · '))));
  if (q.image?.src) {
    const img = h('img', { alt: q.image.alt || '' });
    if (q.image.src.startsWith('idb:')) pending.push(resolveSrc(q.image.src).then((u) => { img.src = u; }).catch(() => null));
    else img.src = q.image.src;
    el.append(h('figure', { class: 'pr-fig' }, img, q.image.caption ? h('figcaption', null, q.image.caption) : null));
  }
  if (q.case) el.append(h('div', { class: 'pr-case md', html: md(q.case) }));
  if (q.labs?.length) {
    el.append(h('table', { class: 'pr-labs' }, h('tbody', null, q.labs.map((l) => h('tr', null,
      h('th', { scope: 'row' }, l.param), h('td', null, l.value), h('td', null, l.ref || ''))))));
  }
  el.append(h('div', { class: 'pr-prompt md', html: md(q.prompt) }));

  if (q.type === 'choice') {
    const order = choiceOrder(q, seed);
    if (formatOf(q) === 'multi' && !/selecione todas/i.test(q.prompt)) el.append(h('p', { class: 'pr-hint' }, 'Selecione todas as corretas.'));
    el.append(h('ol', { class: 'pr-choices' }, order.map((orig, pos) => {
      const c = q.choices[orig];
      return h('li', { class: full && c.correct ? 'is-right' : null },
        h('span', { class: 'pr-letter' }, LETTERS[pos]),
        h('span', null, c.text, full && c.correct ? h('b', { class: 'pr-tick' }, icon('check-circle'), 'correta') : null,
          full && !c.correct && c.why ? h('span', { class: 'pr-why' }, c.why) : null));
    })));
  } else if (q.type === 'cloze') {
    el.append(h('ol', { class: 'pr-cloze' }, q.sentences.map((x) => h('li', null,
      x.text.replace('___', full ? `[${x.answer}]` : '________________')))));
    el.append(h('p', { class: 'pr-bank' }, h('b', null, 'Palavras: '), clozeBank(q, seed).join(' · ')));
  } else if (q.type === 'open') {
    el.append(full
      ? h('p', { class: 'pr-line' }, h('b', null, 'Resposta: '), q.answers.join(', '))
      : h('p', { class: 'pr-line' }, 'Resposta: ', h('span', { class: 'pr-blank' })));
  } else if (q.type === 'order') {
    const items = full ? q.items.map((_, i) => i) : orderStart(q, seed);
    el.append(h('p', { class: 'pr-hint' }, full ? 'Ordem certa:' : 'Ordene, numerando de 1 a ' + q.items.length + ':'));
    el.append(h('ul', { class: 'pr-order' }, items.map((i, k) => h('li', null,
      h('span', { class: 'pr-box' }, full ? String(k + 1) : ''),
      full ? null : h('span', { class: 'pr-letter' }, String.fromCharCode(97 + k)), q.items[i]))));
  }
  if (full && (q.explanation || q.ref)) {
    el.append(h('div', { class: 'pr-sol' },
      q.explanation ? h('div', { class: 'md', html: md(q.explanation) }) : null,
      q.ref ? h('p', { class: 'pr-ref' }, `Fonte: ${q.ref}`) : null));
  }
  return el;
}

/** Grelha de soluções: «1. C», «2. A, D», «3. aferente»… */
function answerKey(list, seed, title) {
  const key = (q) => {
    if (q.type === 'choice') return choiceOrder(q, seed).map((orig, pos) => (q.choices[orig].correct ? LETTERS[pos] : null)).filter(Boolean).join(', ');
    if (q.type === 'cloze') return q.sentences.map((x, i) => `${i + 1}) ${x.answer}`).join('; ');
    if (q.type === 'open') return q.answers[0];
    if (q.type === 'order') {
      const start = orderStart(q, seed);
      return q.items.map((_, i) => String.fromCharCode(97 + start.indexOf(i))).join(' → ');
    }
    return '';
  };
  return h('section', { class: 'pr-key' },
    h('header', { class: 'pr-head' },
      h('div', null, h('h2', null, 'Soluções'), h('p', null, `${title || 'Teste'} · ${list.length} ${list.length === 1 ? 'questão' : 'questões'}`)),
      h('span', { class: 'pr-brand' }, 'Véspera')),
    h('ol', { class: 'pr-keylist' }, list.map(({ q }, i) => h('li', null,
      h('b', null, String(i + 1)), h('span', null, key(q))))));
}
