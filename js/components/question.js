// Uma questão, em qualquer formato, no modo de responder ou de rever.
import { h, icon, focusIfKeyboard, usingKeyboard, copyText, toast } from '../ui.js';
import { button, badge, input as kinput, tooltip } from '../kumo.js';
import { md } from '../md.js';
import { caseCard } from './case.js';
import { questionFigure } from '../images.js';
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
 * @param o.struck       Set com as opções riscadas (índices originais)
 * @param o.onStrike     (índice original) => void; sem isto não há botão de riscar
 * @param o.tools        botões da questão no topo, antes de «Copiar» (no teste: marcar e assinalar)
 */
export function renderQuestion(o) {
  const { q, subject } = o;
  const locked = !!o.result || !!o.reveal;
  const hasImage = !!(q.image && (q.image.src || q.image.pending));
  const hasCaseText = !!q.case;
  const hasLabs = !!q.labs?.length;
  const hasCtx = hasImage || hasCaseText || hasLabs;
  // Disposição conforme o conteúdo. Lê-se primeiro o contexto (imagem, caso,
  // análises) e o enunciado fica logo antes das opções: na vertical, um a
  // seguir ao outro; na horizontal, contexto à esquerda e enunciado com as
  // respostas à direita.
  // Um caso curto (uma ou duas frases, sem análises nem imagem) não ganha
  // coluna própria: ficava ao lado do enunciado com meio ecrã vazio por baixo.
  const shortCase = hasCaseText && !hasLabs && !hasImage && q.case.length < 360;
  const kind = !hasCtx ? 'stem' : shortCase ? 'case-short' : hasImage && (hasCaseText || hasLabs) ? 'image-case' : hasImage ? 'image' : hasCaseText ? 'case' : 'labs';
  // Duas colunas só quando todas as opções cabem numa linha; senão ficavam
  // caixas de alturas diferentes lado a lado.
  const shortChoices = q.type === 'choice' && q.choices.length >= 4 && q.choices.every((c) => c.text.length <= 30);
  const wrap = h('article', { class: `q layout-${kind}${shortChoices && (!hasCtx || shortCase) ? ' short-choices' : ''}`, 'aria-labelledby': `p-${q.id}` });

  /* enunciado */
  const top = h('header', { class: 'q-top' });
  if (o.number || o.topRight || o.showMeta !== false) {
    // à direita: as ações desta questão (marcar, assinalar, no teste) e copiar
    top.append(h('div', { class: 'q-topline' },
      h('div', { class: 'q-actions' }, ...(o.tools || []), copyButton(o)),
      o.number ? h('span', { class: 'q-pill' }, h('b', null, String(o.number)), o.total ? h('span', null, ` de ${o.total}`) : null) : null,
      o.showMeta !== false ? h('div', { class: 'q-head' },
        ...(q.tags?.topic || []).map((t) => badge('secondary', topicPath(subject, t))),
        ...(q.tags?.source || []).map((x) => { const b = badge('outline', label(subject, 'source', x)); b.classList.add('q-src'); return b; }),
        repeatBadge(q, subject),
        badge('outline', FORMATS[formatOf(q)])) : h('span', { class: 'q-head' }),
      o.topRight || null));
  }
  top.append(h('div', { class: 'q-prompt md', id: `p-${q.id}`, html: md(q.prompt), dataset: { hl: 'p' } }));

  /* contexto */
  if (hasCtx) {
    const ctx = h('div', { class: 'q-ctx' });
    if (hasImage) {
      ctx.append(questionFigure(q.image));
    }
    if (hasCaseText || hasLabs) ctx.append(caseCard(q));
    wrap.append(ctx);
  }
  wrap.append(top);

  /* respostas e correção */
  const body = { choice: choiceBody, cloze: clozeBody, open: openBody, order: orderBody }[q.type];
  wrap.append(h('div', { class: 'q-ans' }, body(o, locked)));
  if (locked) {
    const fb = feedback(o);
    if (fb) wrap.append(fb);
  }
  return wrap;
}

/* «Saiu em N exames»: a mesma pergunta noutros exames (data/<disciplina>/repeats.json). */
export function repeatBadge(q, subject) {
  if (!q._rep) return null;
  const b = badge('outline', icon('repeat'), `Saiu em ${q._rep.n} exames`);
  b.classList.add('q-rep');
  return tooltip(b, `Saiu em: ${q._rep.sources.map((x) => label(subject, 'source', x)).join('; ')}`);
}

/* ---------- copiar a questão ---------- */
/**
 * Botão «Copiar»: põe na área de transferência tudo o que a questão mostra,
 * em texto simples (para colar numas notas, numa mensagem ou noutra IA).
 * Com a questão corrigida, leva também a resposta certa, os porquês e a
 * explicação; antes disso, só o enunciado e as opções.
 */
export function copyButton(o, extra = {}) {
  const label = h('span', { class: 'q-copy-label' }, 'Copiar');
  const btn = button({
    variant: 'ghost', size: 'sm', class: `q-copy${extra.class ? ` ${extra.class}` : ''}`,
    'aria-label': 'Copiar a questão',
    onclick: async (e) => {
      e.stopPropagation();
      const ok = await copyText(questionText(o));
      if (!ok) { toast('Não foi possível copiar. Tente outra vez.'); return; }
      btn.classList.add('done');
      btn.replaceChildren(icon('check'), h('span', { class: 'q-copy-label' }, 'Copiada'));
      toast('Questão copiada.');
      setTimeout(() => { btn.classList.remove('done'); btn.replaceChildren(icon('copy'), label); }, 1800);
    },
  }, icon('copy'), label);
  return tooltip(btn, 'Copiar a questão, as opções e o que está à vista');
}

/** A questão em texto simples, com o que está à vista (a correção só se já houver). */
export function questionText(o) {
  const { q, subject } = o;
  const locked = !!o.result || !!o.reveal;
  const seed = o.seed ?? 0;
  const out = [];
  const head = [subject?.name, o.number ? `Questão ${o.number}${o.total ? ` de ${o.total}` : ''}` : null,
    ...(q.tags?.source || []).map((x) => label(subject, 'source', x))].filter(Boolean);
  if (head.length) out.push(head.join(' · '));
  if (q._rep) out.push(`Saiu em ${q._rep.n} exames: ${q._rep.sources.map((x) => label(subject, 'source', x)).join('; ')}`);
  const topics = (q.tags?.topic || []).map((t) => topicPath(subject, t));
  if (topics.length) out.push(`Tópico: ${topics.join('; ')}`);
  if (q.case) out.push('', 'Caso clínico:', q.case);
  if (q.labs?.length) out.push('', 'Análises:', ...q.labs.map((l) => `- ${l.param}: ${l.value}${l.ref ? ` (${l.ref})` : ''}`));
  if (q.image && (q.image.alt || q.image.caption)) out.push('', `[Imagem: ${[q.image.alt, q.image.caption].filter(Boolean).join('. ')}]`);
  out.push('', 'Pergunta:', q.prompt);

  if (q.type === 'choice') {
    const multi = formatOf(q) === 'multi';
    const order = choiceOrder(q, seed);
    const chosen = new Set(o.answer || []);
    if (multi) out.push('(Selecione todas as corretas.)');
    out.push('');
    order.forEach((orig, pos) => {
      const c = q.choices[orig];
      const marks = [];
      if (chosen.has(orig)) marks.push('escolhida');
      if (locked) marks.push(c.correct ? 'correta' : 'errada');
      out.push(`${LETTERS[pos]}) ${c.text}${marks.length ? ` [${marks.join(', ')}]` : ''}`);
      if (locked && !c.correct && c.why) out.push(`   Porquê: ${c.why}`);
    });
    if (locked) out.push('', `Resposta certa: ${order.map((orig, pos) => (q.choices[orig].correct ? LETTERS[pos] : null)).filter(Boolean).join(', ')}`);
  } else if (q.type === 'cloze') {
    out.push('', ...q.sentences.map((x, i) => `${i + 1}. ${x.text}`), '', `Palavras: ${clozeBank(q, seed).join(', ')}`);
    if (Array.isArray(o.answer) && o.answer.some(Boolean)) out.push(`A minha resposta: ${o.answer.map((a, i) => `${i + 1}. ${a || '—'}`).join('; ')}`);
    if (locked) out.push(`Respostas certas: ${q.sentences.map((x, i) => `${i + 1}. ${x.answer}`).join('; ')}`);
  } else if (q.type === 'open') {
    out.push('(Resposta curta)');
    if (o.answer?.text) out.push('', `A minha resposta: ${o.answer.text}`);
    if (locked) out.push(`Resposta certa: ${q.answers[0]}${q.answers.length > 1 ? ` (também: ${q.answers.slice(1).join(', ')})` : ''}`);
  } else if (q.type === 'order') {
    const cur = Array.isArray(o.answer) && o.answer.length === q.items.length ? o.answer : orderStart(q, seed);
    out.push('(Ordenar)', '', ...cur.map((i) => `- ${q.items[i]}`));
    if (locked) out.push('', 'Ordem certa:', ...q.items.map((x, i) => `${i + 1}. ${x}`));
  }

  if (o.result) out.push('', `Resultado: ${o.result.correct ? 'Certa' : o.result.score > 0 ? 'Parcialmente certa' : 'Errada'}`);
  if (locked) {
    if (q.explanation) out.push('', 'Explicação:', q.explanation);
    if (q.reasoning) out.push('', 'Raciocínio:', q.reasoning);
    if (q.ref) out.push('', `Fonte: ${q.ref}`);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------- escolha múltipla ---------- */
function choiceBody(o, locked) {
  const { q } = o;
  const multi = formatOf(q) === 'multi';
  const order = choiceOrder(q, o.seed ?? 0);
  const chosen = new Set(o.answer || []);
  const list = h('div', { class: 'choices', role: multi ? 'group' : 'radiogroup', 'aria-labelledby': `p-${q.id}` });
  const frag = [];
  if (multi && !locked) {
    frag.push(h('p', { class: 'q-hint multi-hint' }, icon('list-checks'),
      h('span', null, h('b', null, 'Selecione todas as corretas.'))));
  }

  const struck = o.struck || new Set();
  order.forEach((orig, pos) => {
    const c = q.choices[orig];
    const picked = chosen.has(orig);
    const isStruck = !locked && struck.has(orig);
    let cls = `choice${multi ? ' multi' : ''}${isStruck ? ' is-struck' : ''}`, markIcon = null, srState = '';
    if (locked) {
      const showUser = !!o.result;
      if (c.correct && (picked || !showUser)) { cls += ' is-correct'; markIcon = 'check-circle'; srState = 'Correta'; }
      else if (c.correct) { cls += ' is-missed'; markIcon = 'check-circle'; srState = 'Correta, não escolhida'; }
      else if (picked) { cls += ' is-wrong'; markIcon = 'x-circle'; srState = 'Errada, escolhida'; }
    }
    // A opção é um elemento com papel de rádio (e não um <button>) para o texto
    // se poder selecionar e realçar; responde a clique, Espaço e Enter.
    const opt = h('div', {
      class: cls, tabindex: locked ? null : '0', dataset: { pos },
      role: multi ? 'checkbox' : 'radio', 'aria-checked': String(picked), 'aria-disabled': locked ? 'true' : null,
    },
      h('span', { class: 'letter', 'aria-hidden': 'true' }, LETTERS[pos]),
      h('span', { class: 'ctext', dataset: { hl: `o${orig}` } }, h('span', { class: 'sr-only' }, `${LETTERS[pos]}. `), c.text, isStruck ? h('span', { class: 'sr-only' }, ' (riscada)') : null),
      markIcon ? icon(markIcon, 'mark', srState) : h('span'),
      locked && c.why && (o.result || o.reveal) ? h('span', { class: 'why', dataset: { hl: `w${orig}` } }, c.why) : null);
    if (!locked) {
      const pick = () => {
        if (multi) {
          picked ? chosen.delete(orig) : chosen.add(orig);
          o.onAnswer([...chosen].sort(), { submit: false });
        } else {
          o.onAnswer([orig], { submit: !!o.immediate });
        }
      };
      // Um toque com o dedo não dá foco à opção: o redesenho a seguir tirava-a
      // da página com o foco dentro, e o browser do telemóvel fazia saltar o
      // ecrã. O teclado continua a focar (tabindex) e o toque longo continua a
      // selecionar texto (não passa por aqui).
      let touch = false;
      opt.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; });
      opt.addEventListener('mousedown', (e) => { if (touch) e.preventDefault(); });
      opt.addEventListener('click', () => {
        const sel = getSelection();
        if (sel && !sel.isCollapsed && opt.contains(sel.anchorNode)) return; // a selecionar texto, não a responder
        pick();
      });
      opt.addEventListener('keydown', (e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault(); e.stopPropagation(); pick();
      });
    }
    const strike = o.onStrike && !locked ? tooltip(h('button', {
      type: 'button', class: 'strike-btn', dataset: { orig }, 'aria-pressed': String(isStruck),
      'aria-label': `${isStruck ? 'Voltar a mostrar' : 'Riscar'} a opção ${LETTERS[pos]}`,
      onclick: (e) => { e.stopPropagation(); o.onStrike(orig); },
    }, icon('text-strikethrough')), isStruck ? 'Tirar o risco' : 'Riscar esta opção') : null;
    list.append(h('div', { class: `choice-row${strike ? ' has-strike' : ''}` }, opt, strike));
  });
  frag.push(list);
  if (!locked && multi && o.immediate) frag.push(confirmButton(chosen.size > 0, () => o.onAnswer([...chosen].sort(), { submit: true })));
  return h('div', null, frag);
}

function confirmButton(enabled, onClick, text = 'Confirmar resposta') {
  return h('div', { style: { marginTop: 'var(--s4)' } },
    button({ variant: 'primary', size: 'lg', class: 'block', disabled: !enabled, 'data-confirm': '', onclick: onClick }, text));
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
            focusIfKeyboard(root.querySelector('.blank.active'));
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
        button({
          variant: 'secondary', class: `word${used.has(w) ? ' used' : ''}`,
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
      frag.append(h('div', { class: 'open-form' }, kinput({ size: 'lg', class: `open-input ${cls}`, value: text || '(sem resposta)', disabled: true, 'aria-label': 'A sua resposta' })));
      if (d.result === 'fuzzy') frag.append(h('p', { class: 'answer-key muted' }, `Aceite como «${d.matched}», com um pequeno erro de escrita.`));
      if (d.override) frag.append(h('p', { class: 'answer-key muted' }, 'Contada como certa por si.'));
      if (!o.result.correct) {
        frag.append(h('p', { class: 'answer-key' }, h('b', null, 'Resposta: '), q.answers[0]));
        if (o.onOverride && text.trim()) frag.append(button({ variant: 'ghost', class: 'override', onclick: o.onOverride }, 'A minha resposta também está certa'));
      }
    } else {
      frag.append(h('p', { class: 'answer-key' }, h('b', null, 'Resposta: '), q.answers[0]));
    }
    if (q.answers.length > 1) frag.append(h('p', { class: 'answer-key muted small' }, `Também aceite: ${q.answers.slice(1).join(', ')}`));
    return frag;
  }
  const input = kinput({
    size: 'lg', class: 'open-input', type: 'text', value: text, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    enterkeyhint: o.immediate ? 'done' : 'next', 'aria-label': 'A sua resposta', placeholder: 'Escreva a resposta',
  });
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => o.onAnswer({ text: input.value }, { submit: false, keepView: true }), 250); });
  const submit = () => { clearTimeout(t); if (input.value.trim()) o.onAnswer({ text: input.value }, { submit: !!o.immediate }); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } });
  const form = h('div', { class: 'open-form' }, input,
    o.immediate ? button({ variant: 'primary', size: 'lg', onclick: submit }, 'Responder') : null);
  const note = h('p', { class: 'answer-key muted small' }, 'Uma ou duas palavras. Pequenos erros de escrita são aceites.');
  queueMicrotask(() => { if ((usingKeyboard() || matchMedia('(pointer: fine)').matches) && (document.activeElement === document.body || !document.activeElement)) input.focus({ preventScroll: true }); });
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
        locked ? icon(((o.reveal && !o.result) || ok?.[pos]) ? 'check-circle' : 'x-circle', 'mark', ((o.reveal && !o.result) || ok?.[pos]) ? 'Na posição certa' : 'Fora de posição')
          : h('span', { class: 'moves' },
            button({ variant: 'ghost', square: true, icon: 'arrow-up', 'aria-label': `Subir ${q.items[orig]}`, disabled: pos === 0, onclick: () => move(pos, -1) }),
            button({ variant: 'ghost', square: true, icon: 'arrow-down', 'aria-label': `Descer ${q.items[orig]}`, disabled: pos === seq.length - 1, onclick: () => move(pos, 1) })));
      list.append(item);
    });
    root.append(list);
    if (!locked && o.immediate) root.append(confirmButton(true, () => o.onAnswer(current.slice(), { submit: true })));
    if (!locked && !o.immediate && !Array.isArray(o.answer) && !touched) {
      root.append(h('div', { style: { marginTop: 'var(--s4)' } },
        button({ variant: 'secondary', onclick: () => { touched = true; o.onAnswer(current.slice(), { submit: false }); } }, 'Esta é a minha ordem')));
    }
  };
  let touched = false;
  const move = (pos, dir) => {
    const to = pos + dir;
    [current[pos], current[to]] = [current[to], current[pos]];
    moved = to; touched = true;
    o.onAnswer(current.slice(), { submit: false, keepView: true });
    draw();
    focusIfKeyboard(root.querySelectorAll('.order-item')[to]?.querySelector(`[aria-label^="${dir < 0 ? 'Subir' : 'Descer'}"]:not([disabled])`));
  };
  draw();
  return root;
}

/* ---------- correção e explicação ---------- */
/* Painel de correção: veredito em cima, explicação, raciocínio (abre-se) e fonte. */
function feedback(o) {
  const { q, result } = o;
  let cls = 'neutral', text = 'Resposta e explicação', ic = 'book-open';
  if (result) {
    const part = !result.correct && result.score > 0;
    const unanswered = result.detail?.unanswered;
    cls = result.correct ? 'ok' : part ? 'part' : 'bad';
    text = unanswered ? 'Sem resposta' : result.correct ? 'Certa' : part ? 'Parcialmente certa' : 'Errada';
    ic = result.correct ? 'check-circle' : unanswered || part ? 'warning-circle' : 'x-circle';
  }
  if (!result && !q.explanation && !q.reasoning && !q.ref) return null;
  return h('section', { class: `q-fb feedback ${cls}`, 'aria-label': 'Correção' },
    h('header', { class: 'verdict', role: result ? 'status' : null }, icon(ic), h('span', null, text)),
    q.explanation ? h('div', { class: 'fb-explain' },
      h('h3', null, icon('lightbulb'), 'Explicação'),
      h('div', { class: 'md', html: md(q.explanation), dataset: { hl: 'e' } })) : null,
    q.reasoning ? h('details', { class: 'fb-reasoning' },
      h('summary', null, icon('arrows-down-up'), 'Raciocínio passo a passo', icon('caret-down', 'chev')),
      h('div', { class: 'md', html: md(q.reasoning), dataset: { hl: 'r' } })) : null,
    q.ref ? h('p', { class: 'fb-ref' }, icon('book-open'), h('span', null, q.ref)) : null);
}

export { isAnswered, grade };
