import { h, icon, confirmDialog, toast, download, pickFile, plural, button, segmented, applyTextSize } from '../ui.js';
import { K, badge, layerCard } from '../kumo.js';
import { pageHeader, sectionHead, list, listRow } from '../components/blocks.js';
import * as store from '../store.js';
import { loadCatalog, resetCatalog } from '../data.js';
import { buildImport } from '../legacy.js';

export default async function settingsView(ctx) {
  ctx.setTitle('Definições');
  const root = h('div');
  root.append(pageHeader({ title: 'Definições' }));
  const col = h('div', { class: 'settings-col' });

  /* aparência */
  col.append(h('section', { 'aria-labelledby': 'h-look' },
    sectionHead({ title: 'Tamanho do texto', id: 'h-look', icon: 'text-aa', sub: 'Aumenta tudo por igual: texto, botões e espaços. Fica guardado neste browser.' }),
    layerCard({ tag: 'div' },
      h('div', { class: 'option-row flush' }, h('span', { id: 'lbl-size' }, 'Tamanho'),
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
        onclick: () => { download(`vespera-progresso-${new Date().toISOString().slice(0, 10)}.json`, store.exportAll()); toast('Cópia de segurança descarregada.'); },
      }),
      listRow({
        lead: h('span', { class: 'row-icon' }, icon('upload-simple')), title: 'Importar progresso', sub: 'Junta as respostas de um ficheiro exportado.', chevron: false,
        onclick: async () => {
          const file = await pickFile();
          if (!file) return;
          try {
            const { added } = store.importAll(JSON.parse(await file.text()));
            resetCatalog();
            toast(added ? `${plural(added, 'resposta recuperada', 'respostas recuperadas')}. Nada foi apagado.` : 'Este ficheiro não tinha respostas novas.');
            ctx.navigate('#/definicoes', { replace: true });
          } catch (e) { toast(e instanceof SyntaxError ? 'O ficheiro não é JSON válido.' : e.message); }
        },
      }),
    ])),
    h('div', { class: 'danger-zone' },
      button({
        variant: 'destructive', icon: 'trash', disabled: !n, onclick: async () => {
          if (!await confirmDialog({ title: 'Apagar todo o progresso?', message: `${plural(n, 'resposta', 'respostas')}, testes e questões marcadas deste browser. Não pode ser desfeito. Exporte primeiro se quiser guardar uma cópia.`, confirm: 'Apagar', destructive: true })) return;
          store.clearAll(); toast('Progresso apagado.'); ctx.navigate('#/definicoes', { replace: true });
        },
      }, 'Apagar progresso'))));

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
    sectionHead({ title: 'Escrever questões', id: 'h-content', icon: 'stethoscope', sub: 'Referência para quem acrescenta casos clínicos ao banco.' }),
    layerCard({ tag: 'div', bodyClass: 'flush' }, list([
      listRow({ href: '#/valores', lead: h('span', { class: 'row-icon' }, icon('stethoscope')), title: 'Índice de valores clínicos', sub: 'Sinais vitais, escalas, antropometria e análises: como escrever e como aparecem.' }),
    ]))));

  /* atalhos */
  const keys = [['1 a 5 ou A a E', 'Escolher uma opção'], ['Enter', 'Confirmar ou passar à seguinte'], ['← →', 'Questão anterior ou seguinte'], ['S', 'Marcar a questão (fica em «Questões marcadas»)'], ['F', 'Assinalar a questão só neste teste'], ['M', 'Abrir ou recolher a lista de questões'], ['Ctrl B', 'Recolher ou expandir a barra lateral']];
  col.append(h('section', { class: 'section', 'aria-labelledby': 'h-keys' },
    sectionHead({ title: 'Atalhos de teclado', id: 'h-keys', icon: 'keyboard' }),
    layerCard({ tag: 'div', bodyClass: 'flush' }, list(keys.map(([k, d]) => listRow({ title: d, chevron: false, trail: h('kbd', { class: 'kbd' }, k) }))))));

  /* sobre */
  const catalog = await loadCatalog();
  const total = catalog.filter((s) => !s.local).reduce((a, s) => a + s.count, 0);
  col.append(h('section', { class: 'section', 'aria-labelledby': 'h-about' },
    sectionHead({ title: 'Sobre', id: 'h-about', icon: 'info', sub: 'Interface com os estilos do Kumo (Cloudflare, MIT) e ícones Phosphor (MIT).' }),
    layerCard({ tag: 'div', bodyClass: 'flush' }, list([
      listRow({ title: 'Questões no banco', chevron: false, trail: badge('secondary', String(total)) }),
      h('a', { class: 'klist-row', href: 'https://github.com/Locktupus/vesperaquiz', target: '_blank', rel: 'noopener' },
        h('span', { class: 'grow' }, h('span', { class: 'row-title' }, 'Código e questões no GitHub')), icon('arrow-square-out', 'chev')),
    ]))));

  /* reiniciar */
  col.append(h('section', { class: 'section', 'aria-labelledby': 'h-reset' },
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
            await refreshSite();
          },
        }, 'Apagar tudo')))));

  root.append(col);
  return root;
}

/**
 * Recarrega o site com os ficheiros mais recentes: pede de novo ao servidor
 * (sem cache) tudo o que esta página carregou, tira um eventual service worker
 * deste caminho e abre o início.
 */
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
    if (!store.saveImport(bank)) { toast('Não há espaço no browser para guardar este banco.'); return; }
    resetCatalog();
    toast(`«${bank.name}» importado: ${plural(bank.questions.length, 'questão', 'questões')}${skipped ? `, ${skipped} ignoradas por estarem incompletas` : ''}.`);
    ctx.navigate(`#/d/${bank.id}`);
  } catch (e) {
    toast(e instanceof SyntaxError ? 'O ficheiro não é JSON válido.' : e.message);
  }
}
