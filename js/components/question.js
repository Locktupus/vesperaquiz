// Uma questão, em qualquer formato, no modo de responder ou de rever.
import { h, icon } from '../ui.js';
import { md } from '../md.js';
import { FORMATS, formatOf, label, topicPath } from '../data.js';
import { choiceOrder, clozeBank, orderStart, grade, isAnswered } from '../engine.js';

const LETTERS = 'ABCDEFGHIJ';

/**
 * @param {object} o
 * @param o.q            questão
 * @param o.subject      disciplina carregada (para rótulos)
 * @param o.seed         semente da sessão (ordem das opções)
 * @param o.answer       resposta atual (ou undefined)
 * @param o.result       resultado se já corrigida (mostra a correção)
 * @param o.reveal       mostrar a solução sem resposta do utilizador (explorador)
 * @param o.immediate    corrigir ao confirmar (modo treino)
 * @param o.onAnswer     (answer, {submit}) => void
 * @param o.onOverride   () => void   (aceitar uma resposta aberta como certa)
 * @param o.showMeta     mostrar tópico e origem
 */
export function renderQuestion(o) {
  const { q, subject } = o;
  const locked = !!o.result || !!o.reveal;
  const wrap = h('article', { class: 'q', 'aria-labelledby': `p-${q.id}` });
  const left = h('div', { class: 'q-left' });
  const right = h('div', { class: 'q-right' });

  if (o.number) {
    left.append(h('div', { class: 'q-num' },
      `Questão ${o.number}${o.total ? ` de ${o.total}` : ''}`,
      q.case ? h('span', { class: 'pill' }, icon('activity', 'sm'), 'Caso clínico') : null));
  }
  if (o.showMeta !== false) {
    left.append(h('div', { class: 'q-head' },
      ...(q.tags?.topic || []).map((t) => h('span', null, topicPath(subject, t))),
      ...(q.tags?.source || []).map((x) => h('span', null, label(subject, 'source', x))),
      h('span', null, FORMATS[formatOf(q)])));
  }
  if (q.case || q.labs?.length) {
    left.append(h('div', { class: 'q-case' },
      h('div', { class: 'label' }, 'Caso clínico'),
      q.case ? h('div', { class: 'md', html: md(q.case) }) : null,
      q.labs?.length ? labsTable(q.labs) : null));
  }
  left.append(h('div', { class: 'q-prompt md', id: `p-${q.id}`, html: md(q.prompt) }));

  const body = { choice: choiceBody, cloze: clozeBody, open: openBody, order: orderBody }[q.type];
  right.append(body(o, locked));
  if (locked) right.append(...explanation(o));
  wrap.append(left, right);
  return wrap;
}

function labsTable(rows) {
  return h('table', { class: 'labs' },
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Parâmetro'), h('th', { scope: 'col' }, 'Valor'), h('th', { scope: 'col' }, 'Referência'))),
    h('tbody', null, rows.map((r) => h('tr', null, h('td', null, r.param), h('td', null, r.value ?? ''), h('td', null, r.ref ?? '')))));
}

/* ---------- escolha múltipla ---------- */
function choiceBody(o, locked) {
  const { q } = o;
  const multi = formatOf(q) === 'multi';
  const order = choiceOrder(q, o.seed ?? 0);
  const chosen = new Set(o.answer || []);
  const list = h('div', { class: 'choices', role: multi ? 'group' : 'radiogroup', 'aria-labelledby': `p-${q.id}` });
  const frag = [];
  if (multi && !locked) frag.push(h('p', { class: 'q-hint' }, 'Selecione todas as opções corretas.'));

  order.forEach((orig, pos) => {
    const c = q.choices[orig];
    const picked = chosen.has(orig);
    let cls = `choice${multi ? ' multi' : ''}`, markIcon = null, srState = '';
    if (locked) {
      const showUser = !!o.result;
      if (c.correct && (picked || !showUser)) { cls += ' is-correct'; markIcon = 'circle-check'; srState = 'Correta'; }
      else if (c.correct) { cls += ' is-missed'; markIcon = 'circle-check'; srState = 'Correta, não escolhida'; }
      else if (picked) { cls += ' is-wrong'; markIcon = 'circle-x'; srState = 'Errada, escolhida'; }
    }
    const btn = h('button', {
      type: 'button', class: cls, disabled: locked, dataset: { pos },
      role: multi ? 'checkbox' : 'radio', 'aria-checked': String(picked),
    },
      h('span', { class: 'letter', 'aria-hidden': 'true' }, LETTERS[pos]),
      h('span', { class: 'ctext' }, h('span', { class: 'sr-only' }, `${LETTERS[pos]}. `), c.text),
      markIcon ? icon(markIcon, 'mark', srState) : h('span'),
      locked && c.why && (o.result || o.reveal) ? h('span', { class: 'why' }, c.why) : null);
    if (!locked) {
      btn.addEventListener('click', () => {
        if (multi) {
          picked ? chosen.delete(orig) : chosen.add(orig);
          o.onAnswer([...chosen].sort(), { submit: false });
        } else {
          o.onAnswer([orig], { submit: !!o.immediate });
        }
      });
    }
    list.append(btn);
  });
  frag.push(list);
  if (!locked && multi && o.immediate) frag.push(confirmButton(chosen.size > 0, () => o.onAnswer([...chosen].sort(), { submit: true })));
  return h('div', null, frag);
}

function confirmButton(enabled, onClick, text = 'Confirmar resposta') {
  return h('div', { style: { marginTop: 'var(--s4)' } },
    h('button', { type: 'button', class: 'btn btn-primary block lg', disabled: !enabled, 'data-confirm': '', onclick: onClick }, text));
}

/* ---------- completar frases ---------- */
function clozeBody(o, locked) {
  const { q } = o;
  const words = clozeBank(q, o.seed ?? 0);
  const answer = Array.isArray(o.answer) ? o.answer.slice() : q.sentences.map(() => null);
  const ok = o.result?.detail?.ok;
  let active = answer.findIndex((a) => !a);
  if (active < 0) active = 0;

  const root = h('div');
  const draw = () => {
    root.replaceChildren();
    const box = h('div', { class: 'cloze' });
    q.sentences.forEach((s, i) => {
      const [before, after] = s.text.split('___');
      let blank;
      if (locked) {
        const val = o.reveal && !o.result ? s.answer : answer[i];
        const good = o.reveal && !o.result ? true : ok?.[i];
        blank = h('span', { class: `blank ${good ? 'ok' : 'bad'}` },
          val ? val : '(vazio)',
          !good ? h('span', { class: 'sr-only' }, ', errado') : null);
        const fix = !good ? h('span', { class: 'blank ok' }, icon('check', 'sm'), s.answer) : null;
        box.append(h('p', { class: 'cloze-s' }, before, blank, fix, after));
      } else {
        blank = h('button', {
          type: 'button', class: `blank${answer[i] ? ' filled' : ''}${i === active ? ' active' : ''}`,
          'aria-label': `Espaço ${i + 1}: ${answer[i] || 'vazio'}${i === active ? ', selecionado' : ''}`,
          onclick: () => {
            if (answer[i] && i === active) { answer[i] = null; save(false); }
            active = i; draw();
            root.querySelector('.blank.active')?.focus();
          },
        }, answer[i] || ' ');
        box.append(h('p', { class: 'cloze-s' }, before, blank, after));
      }
    });
    root.append(box);
    if (!locked) {
      const used = new Map();
      answer.forEach((a) => a && used.set(a, (used.get(a) || 0) + 1));
      root.append(h('p', { class: 'bank-label', id: `bank-${q.id}` }, `Toque num espaço e depois na palavra. Há ${words.length - q.sentences.length > 0 ? 'mais palavras do que espaços' : 'uma palavra por espaço'}.`));
      root.append(h('div', { class: 'bank', role: 'group', 'aria-labelledby': `bank-${q.id}` }, words.map((w) =>
        h('button', {
          type: 'button', class: `chip${used.has(w) ? ' used' : ''}`,
          'aria-label': `${w}${used.has(w) ? ' (já usada)' : ''}`,
          onclick: () => {
            answer[active] = w;
            const next = answer.findIndex((a, k) => !a && k > active);
            const any = answer.findIndex((a) => !a);
            active = next >= 0 ? next : any >= 0 ? any : active;
            save(false); draw();
          },
        }, w))));
      if (o.immediate) root.append(confirmButton(answer.some(Boolean), () => save(true), answer.every(Boolean) ? 'Confirmar resposta' : 'Confirmar com espaços vazios'));
    }
  };
  const save = (submit) => o.onAnswer(answer.slice(), { submit, keepView: !submit });
  draw();
  return root;
}

/* ---------- resposta curta ---------- */
function openBody(o, locked) {
  const { q } = o;
  const text = o.answer?.text || '';
  if (locked) {
    const frag = h('div');
    if (o.result) {
      const d = o.result.detail || {};
      const cls = o.result.correct ? 'ok' : 'bad';
      frag.append(h('div', { class: 'open-form' }, h('input', { class: `field ${cls}`, value: text || '(sem resposta)', disabled: true, 'aria-label': 'A sua resposta' })));
      if (d.result === 'fuzzy') frag.append(h('p', { class: 'answer-key muted' }, `Aceite como «${d.matched}», com um pequeno erro de escrita.`));
      if (d.override) frag.append(h('p', { class: 'answer-key muted' }, 'Contada como certa por si.'));
      if (!o.result.correct) {
        frag.append(h('p', { class: 'answer-key' }, h('b', null, 'Resposta: '), q.answers[0]));
        if (o.onOverride && text.trim()) frag.append(h('button', { type: 'button', class: 'btn btn-plain', style: { marginTop: 'var(--s2)', marginLeft: '-8px' }, onclick: o.onOverride }, 'A minha resposta também está certa'));
      }
    } else {
      frag.append(h('p', { class: 'answer-key' }, h('b', null, 'Resposta: '), q.answers[0]));
    }
    if (q.answers.length > 1) frag.append(h('p', { class: 'answer-key muted small' }, `Também aceite: ${q.answers.slice(1).join(', ')}`));
    return frag;
  }
  const input = h('input', {
    class: 'field', type: 'text', value: text, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    enterkeyhint: o.immediate ? 'done' : 'next', 'aria-label': 'A sua resposta', placeholder: 'Escreva a resposta',
  });
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => o.onAnswer({ text: input.value }, { submit: false, keepView: true }), 250); });
  const submit = () => { clearTimeout(t); if (input.value.trim()) o.onAnswer({ text: input.value }, { submit: !!o.immediate }); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } });
  const form = h('div', { class: 'open-form' }, input,
    o.immediate ? h('button', { type: 'button', class: 'btn btn-primary lg', onclick: submit }, 'Responder') : null);
  const note = h('p', { class: 'answer-key muted small' }, 'Uma ou duas palavras. Pequenos erros de escrita são aceites.');
  queueMicrotask(() => { if (document.activeElement === document.body || !document.activeElement) input.focus({ preventScroll: true }); });
  return h('div', null, form, note);
}

/* ---------- ordenar ---------- */
function orderBody(o, locked) {
  const { q } = o;
  const current = Array.isArray(o.answer) && o.answer.length === q.items.length ? o.answer.slice() : orderStart(q, o.seed ?? 0);
  const ok = o.result?.detail?.ok;
  const root = h('div');
  let moved = -1;
  const draw = () => {
    root.replaceChildren();
    const list = h('ol', { class: 'order', 'aria-label': 'Itens a ordenar' });
    const seq = o.reveal && !o.result ? q.items.map((_, i) => i) : current;
    seq.forEach((orig, pos) => {
      let cls = 'order-item';
      if (locked) cls += (o.reveal && !o.result) || ok?.[pos] ? ' ok' : ' bad';
      if (pos === moved) cls += ' moved';
      const item = h('li', { class: cls },
        h('span', { class: 'pos', 'aria-hidden': 'true' }, pos + 1),
        h('span', null, q.items[orig],
          locked && o.result && !ok?.[pos] ? h('span', { class: 'should' }, ` (posição correta: ${orig + 1})`) : null),
        locked ? icon(((o.reveal && !o.result) || ok?.[pos]) ? 'circle-check' : 'circle-x', 'mark', ((o.reveal && !o.result) || ok?.[pos]) ? 'Na posição certa' : 'Fora de posição')
          : h('span', { class: 'moves' },
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Subir ${q.items[orig]}`, disabled: pos === 0, onclick: () => move(pos, -1) }, icon('arrow-up')),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Descer ${q.items[orig]}`, disabled: pos === seq.length - 1, onclick: () => move(pos, 1) }, icon('arrow-down'))));
      list.append(item);
    });
    root.append(list);
    if (!locked && o.immediate) root.append(confirmButton(true, () => o.onAnswer(current.slice(), { submit: true })));
    if (!locked && !o.immediate && !Array.isArray(o.answer) && !touched) {
      root.append(h('div', { style: { marginTop: 'var(--s4)' } },
        h('button', { type: 'button', class: 'btn btn-tinted', onclick: () => { touched = true; o.onAnswer(current.slice(), { submit: false }); } }, 'Esta é a minha ordem')));
    }
  };
  let touched = false;
  const move = (pos, dir) => {
    const to = pos + dir;
    [current[pos], current[to]] = [current[to], current[pos]];
    moved = to; touched = true;
    o.onAnswer(current.slice(), { submit: false, keepView: true });
    draw();
    root.querySelectorAll('.order-item')[to]?.querySelector(`[aria-label^="${dir < 0 ? 'Subir' : 'Descer'}"]:not([disabled])`)?.focus();
  };
  draw();
  return root;
}

/* ---------- correção e explicação ---------- */
function explanation(o) {
  const { q, result } = o;
  const out = [];
  if (result) {
    const part = !result.correct && result.score > 0;
    const unanswered = result.detail?.unanswered;
    const cls = result.correct ? 'ok' : part ? 'part' : 'bad';
    const text = unanswered ? 'Sem resposta' : result.correct ? 'Certa' : part ? `Parcialmente certa (${Math.round(result.score * 100)}%)` : 'Errada';
    out.push(h('p', { class: `verdict ${cls}`, role: 'status' }, icon(result.correct ? 'circle-check' : unanswered || part ? 'circle-alert' : 'circle-x'), text));
  } else {
    out.push(h('div', { style: { height: 'var(--s4)' } }));
  }
  if (q.explanation) out.push(h('section', { class: 'explain' }, h('h3', null, icon('book-open', 'sm'), 'Explicação'), h('div', { class: 'md', html: md(q.explanation) })));
  if (q.reasoning) out.push(h('section', { class: 'explain' }, h('h3', null, icon('arrow-up-down', 'sm'), 'Raciocínio'), h('div', { class: 'md', html: md(q.reasoning) })));
  const refs = [q.ref].filter(Boolean);
  if (refs.length) out.push(h('p', { class: 'ref muted small' }, `Fonte: ${refs.join('; ')}`));
  return out;
}

export { isAnswered, grade };
