import { h, icon, confirmDialog, toast, download, pickFile, plural, button, segmented, applyTextSize, applyTheme, toggleSwitch, sheet, copyText, SHORTCUTS } from '../ui.js';
import { K, badge, layerCard } from '../kumo.js';
import { pageHeader, sectionHead, list, listRow, iconTile } from '../components/blocks.js';
import { termLabel } from '../curriculum.js';
import * as store from '../store.js';
import { storeEmbedded, embedForExport, prune, wipeImages } from '../images.js';
import { loadCatalog, loadSubject, resetCatalog } from '../data.js';
import { buildImport } from '../legacy.js';

export default async function settingsView(ctx) {
  ctx.setTitle('Definições');
  const root = h('div');
  root.append(pageHeader({ title: 'Definições' }));
  // No computador, duas colunas: o que se usa (esquerda) e informação (direita).
  const col = h('div', { class: 'settings-col' });
  const side = h('div', { class: 'settings-col' });

  /* aparência */
  col.append(h('section', { 'aria-labelledby': 'h-look' },
    sectionHead({ title: 'Aparência', id: 'h-look', icon: 'text-aa', sub: 'O tamanho do texto aumenta tudo por igual: texto, botões e espaços. Tudo fica guardado neste browser.' }),
    layerCard({ tag: 'div', class: 'look-card' },
      h('div', { class: 'option-row flush' }, h('span', { class: 'opt-label' }, icon('moon'), 'Modo escuro'),
        toggleSwitch({
          label: 'Modo escuro', checked: store.settings().theme === 'dark',
          onChange: (on) => {
            store.setSetting('theme', on ? 'dark' : 'light');
            applyTheme(on ? 'dark' : 'light');
            // Os tons das disciplinas calculam-se ao desenhar: desenha-se outra vez.
            ctx.navigate(location.hash, { replace: true });
          },
        })),
      h('div', { class: 'option-row flush' }, h('span', { id: 'lbl-size' }, 'Tamanho do texto'),
        segmented({
          label: 'Tamanho do texto', value: store.settings().textSize || 'm',
          options: [['m', 'Normal'], ['l', 'Grande'], ['xl', 'Muito grande']],
          onChange: (v) => { store.setSetting('textSize', v); applyTextSize(v); },
        })),
      h('p', { class: 'size-sample' }, 'Exemplo: Um homem de 58 anos com FC 88/min e PA 142/90 mmHg.'))));

  /* progresso */
  const n = store.allAttempts().length;
  col.append(h('section', { class: 'section', 'aria-labelledby': 'h-prog' },
    sectionHead({ title: 'Progresso', id: 'h-prog', icon: 'chart-bar', sub: `${plural(n, 'resposta guardada', 'respostas guardadas')} neste browser. Para continuar noutro dispositivo, exporte aqui e importe lá. Importar junta as respostas, não substitui.` }),
    layerCard({ tag: 'div', bodyClass: 'flush' }, list([
      listRow({
        lead: h('span', { class: 'row-icon' }, icon('download-simple')), title: 'Exportar progresso', sub: 'Descarrega um ficheiro JSON com tudo o que está guardado.', chevron: false,
        onclick: async () => {
          // As imagens dos bancos importados vivem no IndexedDB: vão dentro do ficheiro.
          const data = JSON.parse(store.exportAll());
          await embedForExport(data.imports);
          download(`vespera-progresso-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data));
          toast('Cópia de segurança descarregada.');
        },
      }),
      listRow({
        lead: h('span', { class: 'row-icon' }, icon('upload-simple')), title: 'Importar progresso', sub: 'Junta as respostas de um ficheiro exportado.', chevron: false,
        onclick: async () => {
          const file = await pickFile();
          if (!file) return;
          try {
            const data = JSON.parse(await file.text());
            for (const b of Array.isArray(data?.imports) ? data.imports : []) await storeEmbedded(b.questions || []);
            const { added } = store.importAll(data);
            resetCatalog();
            toast(added ? `${plural(added, 'resposta recuperada', 'respostas recuperadas')}. Nada foi apagado.` : 'Este ficheiro não tinha respostas novas.');
            ctx.navigate('#/definicoes', { replace: true });
          } catch (e) { toast(e instanceof SyntaxError ? 'O ficheiro não é JSON válido.' : e.message); }
        },
      }),
      listRow({
        lead: h('span', { class: 'row-icon' }, icon('eraser')), title: 'Apagar o progresso de uma disciplina', sub: 'As respostas e os testes de uma só disciplina; as outras ficam como estão.',
        onclick: () => clearSubjectFlow(ctx),
      }),
      // Apagar tudo fica na mesma lista, em vermelho e com confirmação.
      n ? listRow({
        cls: 'danger', lead: h('span', { class: 'row-icon' }, icon('trash')), title: 'Apagar todo o progresso', sub: 'Respostas, testes e questões marcadas de todas as disciplinas.',
        onclick: async () => {
          if (!await confirmDialog({ title: 'Apagar todo o progresso?', message: `${plural(n, 'resposta', 'respostas')}, testes e questões marcadas deste browser. Não pode ser desfeito. Exporte primeiro se quiser guardar uma cópia.`, confirm: 'Apagar', destructive: true })) return;
          store.clearAll(); toast('Progresso apagado.'); ctx.navigate('#/definicoes', { replace: true });
        },
      }) : null,
    ].filter(Boolean)))));


  /* bancos importados */
  const local = (await loadCatalog()).filter((s) => s.local);
  col.append(h('section', { class: 'section', 'aria-labelledby': 'h-banks' },
    sectionHead({ title: 'Bancos importados', id: 'h-banks', icon: 'folder-open', sub: 'Aceita ficheiros JSON no formato antigo (opções A a E) e no novo. Ficam só neste browser.' }),
    layerCard({ tag: 'div', bodyClass: 'flush' }, list([
      ...local.map((s) => listRow({ href: `#/d/${s.id}`, title: s.name, sub: plural(s.count, 'questão', 'questões') })),
      listRow({ onclick: () => importBankFlow(ctx), lead: h('span', { class: 'row-icon' }, icon('file-arrow-up')), title: 'Importar ficheiro de questões', chevron: false }),
    ]))));

  /* conteúdo */
  col.append(h('section', { class: 'section', 'aria-labelledby': 'h-content' },
    sectionHead({ title: 'Escrever questões', id: 'h-content', icon: 'stethoscope', sub: 'Criar questões com uma IA e escrever casos clínicos.' }),
    layerCard({ tag: 'div', bodyClass: 'flush' }, list([
      listRow({ onclick: () => generatorData(ctx), lead: h('span', { class: 'row-icon' }, icon('file-code')), title: 'Dados para gerar questões', sub: 'Como criar o seu teste com uma IA, e os dados de cada disciplina: primeiro ID livre, taxonomia e especificação.' }),
      listRow({ href: '#/valores', lead: h('span', { class: 'row-icon' }, icon('stethoscope')), title: 'Índice de valores clínicos', sub: 'Sinais vitais, escalas, antropometria e análises: como escrever e como aparecem.' }),
    ]))));

  /* atalhos */
  // Só onde há rato ou teclado físico: num telemóvel, os atalhos não servem de nada.
  if (matchMedia('(any-pointer: fine)').matches) {
    side.append(h('section', { class: 'section', 'aria-labelledby': 'h-keys' },
      sectionHead({ title: 'Atalhos de teclado', id: 'h-keys', icon: 'keyboard', sub: 'Durante um teste.' }),
      layerCard({ tag: 'div', bodyClass: 'flush' }, list(SHORTCUTS.map(([k, d]) => listRow({ title: d, chevron: false, trail: h('kbd', { class: 'kbd' }, k) }))))));
  }

  /* sobre */
  const catalog = await loadCatalog();
  const total = catalog.filter((s) => !s.local).reduce((a, s) => a + s.count, 0);
  side.append(h('section', { class: 'section', 'aria-labelledby': 'h-about' },
    sectionHead({ title: 'Sobre', id: 'h-about', icon: 'info', sub: 'Interface com os estilos do Kumo (Cloudflare, MIT) e ícones Phosphor (MIT).' }),
    layerCard({ tag: 'div', bodyClass: 'flush' }, list([
      listRow({ lead: h('span', { class: 'row-icon' }, icon('student')), title: 'Feito por estudantes', sub: 'O Véspera é um projeto de estudantes. Não é um site oficial da NOVA Medical School nem tem ligação à faculdade.', chevron: false }),
      listRow({ title: 'Questões no banco', chevron: false, trail: badge('secondary', String(total)) }),
      h('a', { class: 'klist-row', href: 'https://github.com/Locktupus/vesperaquiz', target: '_blank', rel: 'noopener' },
        h('span', { class: 'grow' }, h('span', { class: 'row-title' }, 'Código e questões no GitHub')), icon('arrow-square-out', 'chev')),
    ]))));

  /* sem ligação */
  if ('serviceWorker' in navigator && 'caches' in window) side.append(offlineSection());

  /* reiniciar */
  side.append(h('section', { class: 'section', 'aria-labelledby': 'h-reset' },
    sectionHead({ title: 'Atualizar e reiniciar', id: 'h-reset', icon: 'arrow-clockwise', sub: 'Se uma novidade do site não aparecer, recarregue a versão mais recente. Reiniciar também apaga tudo o que o site guardou neste browser.' }),
    layerCard({ tag: 'div' },
      h('div', { class: 'reset-row' },
        h('div', { class: 'grow' }, h('b', null, 'Recarregar a versão mais recente'), h('p', { class: K.text.secondary }, 'Volta a descarregar os ficheiros do site. O progresso fica.')),
        button({ variant: 'secondary', icon: 'arrow-clockwise', onclick: () => refreshSite() }, 'Recarregar')),
      h('div', { class: 'reset-row danger' },
        h('div', { class: 'grow' }, h('b', null, 'Apagar tudo e reiniciar'), h('p', { class: K.text.secondary }, 'Apaga respostas, testes, marcadas, predefinições, bancos importados, definições e o progresso da versão antiga, e abre o site de novo como da primeira vez.')),
        button({
          variant: 'destructive', icon: 'trash', onclick: async () => {
            const ok = await confirmDialog({
              title: 'Apagar tudo e reiniciar o site?',
              message: 'Apaga todas as respostas, testes, questões marcadas, predefinições, bancos importados, definições e o progresso da versão antiga deste browser. Não pode ser desfeito. Para guardar uma cópia, use antes «Exportar progresso».',
              confirm: 'Apagar tudo', destructive: true,
            });
            if (!ok) return;
            store.wipeEverything();
            await wipeImages();
            await refreshSite();
          },
        }, 'Apagar tudo')))));

  root.append(h('div', { class: 'settings-grid' }, col, side));
  return root;
}

/* ---------- dados para gerar questões ---------- */

// Tudo pedido de novo ao servidor (sem cache), para estar sempre atualizado
// com o que está publicado, e não com o que esta página carregou antes.
const fresh = (url) => fetch(url, { cache: 'no-cache' }).then((r) => {
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}`);
  return r;
});
const pad = (n) => String(n).padStart(4, '0');

/** Primeiro ID livre: a seguir ao maior já usado (lastId) e ao maior existente. */
async function freeIdOf(subj) {
  let top = Number.isInteger(subj.lastId) ? subj.lastId : 0;
  const shards = await Promise.all((subj.shards || []).map((f) => fresh(`data/${subj.id}/${f}`).then((r) => r.json())));
  let count = 0;
  for (const sh of shards) {
    for (const q of sh.questions || []) {
      count++;
      const m = /^[a-z]{2,4}-(\d+)$/.exec(q.id || '');
      if (m) top = Math.max(top, Number(m[1]));
    }
  }
  return { next: `${subj.prefix}-${pad(top + 1)}`, count };
}

/* Apagar o progresso de uma disciplina: escolhe-se na lista (só as que têm
   alguma coisa guardada) e confirma-se. As questões marcadas ficam. */
async function clearSubjectFlow(ctx) {
  const subjects = (await loadCatalog())
    .map((subj) => ({ subj, use: store.subjectUsage(subj.id, subj.prefix) }))
    .filter(({ use }) => use.answers || use.tests);
  const what = ({ answers, tests }) => [answers ? plural(answers, 'resposta', 'respostas') : null, tests ? plural(tests, 'teste', 'testes') : null].filter(Boolean).join(' e ');
  const sh = sheet({
    title: 'Apagar o progresso de uma disciplina',
    grouped: true,
    body: subjects.length
      ? h('div', null,
        h('p', { class: `${K.text.secondary} clear-intro` }, 'Escolha a disciplina. Apaga as respostas e os testes dela; as questões marcadas e as outras disciplinas ficam como estão.'),
        list(subjects.map(({ subj, use }) => listRow({
          lead: iconTile(subj.icon || 'books', subj, subj.pattern, 'sm'), title: subj.name, sub: what(use),
          onclick: async () => {
            if (!await confirmDialog({
              title: `Apagar o progresso de ${subj.name}?`,
              message: `${what(use).replace(/^./, (c) => c.toUpperCase())} desta disciplina. As questões marcadas ficam. Não pode ser desfeito.`,
              confirm: 'Apagar', destructive: true,
            })) return;
            store.clearSubject(subj.id, subj.prefix);
            sh.close();
            toast(`Progresso de ${subj.name} apagado.`);
            ctx.navigate('#/definicoes', { replace: true });
          },
        })), 'in-dialog'))
      : h('p', { class: K.text.secondary }, 'Ainda não há progresso guardado em nenhuma disciplina.'),
  });
}

/* O que dizer à IA: cola-se tal e qual numa conversa nova, com os três anexos. */
const aiMessage = (subj, next) => `Anexei três ficheiros: a especificação QUESTION-FORMAT.md, a taxonomia de ${subj.name} (${subj.id}.taxonomy.json) e o material de onde saem as questões.

Cria um ficheiro de questões para o Véspera, seguindo a especificação à letra.
- Disciplina: ${subj.name} (ID: ${subj.id})
- Prefixo dos IDs: ${subj.prefix}
- Primeiro ID livre: ${next} (numera a partir daqui, sem saltos)
- Usa só etiquetas da taxonomia; se faltar alguma, pergunta-me antes de a criar.
- Um só ficheiro por fonte: um exame inteiro fica num ficheiro, pela ordem do original.
- Se for um exame, transcreve-o como diz o §10.4 e, depois do JSON, lista numa nota o que mudaste.`;

/* Passos para quem quer fazer o seu teste com uma IA, por cima da lista das disciplinas. */
function aiGuide(ctx, close) {
  const steps = [
    ['Junte os ficheiros', 'Descarregue a especificação («Especificação para a IA», em baixo) e a taxonomia da disciplina («Taxonomia», na lista).'],
    ['Copie a mensagem', '«Copiar mensagem» na disciplina: leva o pedido, o ID da disciplina, o prefixo e o primeiro ID livre.'],
    ['Envie tudo à IA', 'Numa conversa nova (Claude, ChatGPT, Gemini…), anexe a especificação, a taxonomia e o material (o PDF do exame, apontamentos ou slides) e cole a mensagem. A IA devolve um ficheiro JSON por fonte.'],
    ['Importe o ficheiro', 'As questões ficam numa disciplina nova, só neste browser, com testes, revisão e estatísticas.', button({ variant: 'secondary', size: 'sm', icon: 'file-arrow-up', onclick: () => { close(); importBankFlow(ctx); } }, 'Importar ficheiro')],
    ['Partilhe, se quiser', 'Para as questões entrarem no site para todos, envie o ficheiro a quem mantém o Véspera.'],
  ];
  return layerCard({ title: h('span', { class: 'kcard-title' }, icon('lightbulb'), 'Criar o seu teste com uma IA'), class: 'gen-guide', tag: 'div' },
    h('ol', { class: 'gen-steps' }, steps.map(([title, text, extra]) => h('li', null, h('b', null, title), h('span', null, text), extra || null))),
    h('p', { class: `${K.text.secondary} gen-tip` }, 'Disciplina ainda sem taxonomia? Comece pelo «Prompt para criar a taxonomia», em baixo.'));
}

async function generatorData(ctx) {
  const body = h('div', { class: 'gen-data' }, h('p', { class: K.text.secondary }, 'A ler os dados publicados…'));
  const sh = sheet({
    title: 'Dados para gerar questões', body, wide: true,
    foot: [
      button({ variant: 'secondary', icon: 'download-simple', onclick: () => downloadFile('docs/TAXONOMY-PROMPT.md', 'TAXONOMY-PROMPT.md', 'text/markdown') }, 'Prompt para criar a taxonomia'),
      button({ variant: 'secondary', icon: 'download-simple', onclick: () => downloadFile('docs/QUESTION-FORMAT.md', 'QUESTION-FORMAT.md', 'text/markdown') }, 'Especificação para a IA'),
    ],
  });
  let catalog;
  try { catalog = await fresh('data/subjects.json').then((r) => r.json()); }
  catch { body.replaceChildren(h('p', null, 'Não foi possível ler as disciplinas. Verifique a ligação e tente de novo.')); return; }

  const rows = catalog.subjects.map((subj) => {
    const idCell = h('code', { class: 'gen-id' }, '…');
    const meta = h('span', { class: 'gen-meta' }, `ID da disciplina: ${subj.id} · prefixo: ${subj.prefix}`);
    const copyBtn = button({ variant: 'secondary', size: 'sm', icon: 'copy', disabled: true, title: 'Copia a mensagem para a IA, com os dados desta disciplina' }, 'Copiar mensagem');
    const row = h('div', { class: 'gen-row' },
      iconTile(subj.icon, subj, subj.pattern, 'sm'),
      h('div', { class: 'gen-main' },
        h('b', null, subj.name),
        meta,
        h('span', { class: 'gen-term' }, termLabel(subj))),
      h('div', { class: 'gen-next' }, h('span', null, 'Primeiro ID livre'), idCell),
      h('div', { class: 'gen-actions' },
        copyBtn,
        button({ variant: 'secondary', size: 'sm', icon: 'download-simple', onclick: () => downloadFile(`data/${subj.id}/taxonomy.json`, `${subj.id}.taxonomy.json`) }, 'Taxonomia')));
    freeIdOf(subj).then(({ next, count }) => {
      idCell.textContent = next;
      meta.textContent = `ID da disciplina: ${subj.id} · prefixo: ${subj.prefix} · ${plural(count, 'questão', 'questões')}`;
      copyBtn.disabled = false;
      copyBtn.addEventListener('click', async () => {
        toast((await copyText(aiMessage(subj, next))) ? `Mensagem copiada (${subj.name}, a partir de ${next}). Cole-a na conversa com a IA.` : 'Não foi possível copiar.');
      });
    }).catch(() => { idCell.textContent = 'erro'; });
    return row;
  });
  body.replaceChildren(
    aiGuide(ctx, () => sh.close()),
    h('h3', { class: 'gen-list-title' }, 'Disciplinas'),
    h('p', { class: `${K.text.secondary} gen-intro` }, 'O primeiro ID livre vem do site publicado neste momento: questões ainda por publicar não contam.'),
    h('div', { class: 'gen-list' }, rows));
}

async function downloadFile(path, name, type = 'application/json') {
  try {
    const text = await fresh(path).then((r) => r.text());
    download(name, text, type);
  } catch { toast('Não foi possível descarregar o ficheiro.'); }
}

/**
 * Recarrega o site com os ficheiros mais recentes: pede de novo ao servidor
 * (sem cache) tudo o que esta página carregou, tira um eventual service worker
 * deste caminho e abre o início.
 */
/* Sem ligação: o que já se abriu fica guardado sozinho (sw.js); aqui
   descarregam-se de uma vez todas as disciplinas, com as imagens. */
function offlineSection() {
  const status = h('p', { class: K.text.secondary, 'aria-live': 'polite' }, 'O site guarda sozinho o que já abriu. Para ter tudo, descarregue todas as disciplinas de uma vez (alguns MB).');
  const btn = button({
    variant: 'secondary', icon: 'cloud-arrow-down', onclick: async () => {
      btn.disabled = true;
      status.textContent = 'A descarregar…';
      try {
        if (!navigator.serviceWorker.controller) await navigator.serviceWorker.ready;
        const subjects = (await loadCatalog()).filter((s) => !s.local && s.count);
        let done = 0, files = 0;
        for (const s of subjects) {
          const loaded = await loadSubject(s.id);
          const imgs = loaded.questions.map((q) => q.image?.src).filter((src) => src && src.startsWith('data/'));
          await Promise.all(imgs.map((u) => fetch(u).then(() => { files++; }).catch(() => null)));
          done++;
          status.textContent = `A descarregar… ${done} de ${subjects.length} disciplinas`;
        }
        status.textContent = `Pronto: ${plural(done, 'disciplina guardada', 'disciplinas guardadas')}${files ? ` com ${plural(files, 'imagem', 'imagens')}` : ''}. Funcionam sem ligação neste browser.`;
      } catch {
        status.textContent = 'Não foi possível descarregar tudo. Verifique a ligação e tente outra vez.';
      } finally { btn.disabled = false; }
    },
  }, 'Guardar tudo');
  return h('section', { class: 'section', 'aria-labelledby': 'h-offline' },
    sectionHead({ title: 'Sem ligação', id: 'h-offline', icon: 'cloud-check', sub: 'Sem internet, o site abre com o que já guardou neste browser.' }),
    layerCard({ tag: 'div' },
      h('div', { class: 'reset-row' },
        h('div', { class: 'grow' }, h('b', null, 'Guardar tudo para usar sem ligação'), status),
        btn)));
}

async function refreshSite() {
  toast('A recarregar a versão mais recente…');
  const base = new URL('./', location.href).href;
  const urls = new Set([new URL('index.html', base).href]);
  try {
    for (const e of performance.getEntriesByType('resource')) if (e.name.startsWith(base)) urls.add(e.name.split('#')[0]);
  } catch { /* ignorar */ }
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    await Promise.all(regs.filter((r) => r.scope.startsWith(base)).map((r) => r.unregister()));
  } catch { /* ignorar */ }
  try {
    for (const k of (await caches?.keys?.()) || []) if (k.startsWith('vespera-')) await caches.delete(k);
  } catch { /* ignorar */ }
  await Promise.all([...urls].map((u) => fetch(u, { cache: 'reload' }).catch(() => null)));
  history.replaceState(null, '', `${location.pathname}${location.search}#/`);
  location.reload();
}

export async function importBankFlow(ctx) {
  const file = await pickFile();
  if (file) await importBankFile(ctx, file);
}

export async function importBankFile(ctx, file) {
  try {
    const json = JSON.parse(await file.text());
    const { bank, skipped } = await buildImport(json, file.name.replace(/\.json$/i, ''));
    // Imagens que vêm dentro do ficheiro: reduzidas e guardadas à parte (IndexedDB).
    const images = await storeEmbedded(bank.questions);
    if (!store.saveImport(bank)) { await prune(store.imports()); toast('Não há espaço no browser para guardar este banco.'); return; }
    resetCatalog();
    const parts = [plural(bank.questions.length, 'questão', 'questões')];
    if (images) parts.push(plural(images, 'imagem', 'imagens'));
    toast(`«${bank.name}» importado: ${parts.join(', ')}${skipped ? `; ${skipped} ignoradas por estarem incompletas` : ''}.`);
    ctx.navigate(`#/d/${bank.id}`);
  } catch (e) {
    toast(e instanceof SyntaxError ? 'O ficheiro não é JSON válido.' : e.message);
  }
}
