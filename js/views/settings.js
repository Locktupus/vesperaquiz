import { h, icon, segmented, confirmDialog, toast, download, pickFile, plural } from '../ui.js';
import * as store from '../store.js';
import { loadCatalog, resetCatalog } from '../data.js';
import { buildImport } from '../legacy.js';
import { applyTheme } from '../main.js';

export default async function settingsView(ctx) {
  ctx.setTitle('Definições');
  const root = h('div');
  root.append(h('div', { class: 'titlebar' }, h('div', null, h('h1', { class: 'large-title' }, 'Definições'))));
  const col = h('div', { style: { maxWidth: '640px' } });

  /* aparência */
  col.append(h('div', { class: 'group-wrap' },
    h('p', { class: 'group-label' }, 'Aparência'),
    h('div', { class: 'card' }, segmented({
      label: 'Aparência', value: store.settings().theme,
      options: [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']],
      onChange: (v) => { store.setSetting('theme', v); applyTheme(v); },
    })),
    h('p', { class: 'group-foot' }, 'Automático segue o modo claro ou escuro do sistema.')));

  /* progresso */
  const n = store.allAttempts().length;
  col.append(h('div', { class: 'group-wrap', style: { marginTop: 'var(--s8)' } },
    h('p', { class: 'group-label' }, 'Progresso'),
    h('div', { class: 'group' },
      h('button', {
        class: 'row action', type: 'button', onclick: () => {
          download(`vespera-progresso-${new Date().toISOString().slice(0, 10)}.json`, store.exportAll());
          toast('Cópia de segurança descarregada.');
        },
      }, icon('download'), h('span', { class: 'grow' }, 'Exportar progresso')),
      h('button', {
        class: 'row action', type: 'button', onclick: async () => {
          const file = await pickFile();
          if (!file) return;
          try {
            const { added } = store.importAll(JSON.parse(await file.text()));
            resetCatalog();
            toast(added ? `${plural(added, 'resposta recuperada', 'respostas recuperadas')}. Nada foi apagado.` : 'Este ficheiro não tinha respostas novas.');
            ctx.navigate('#/definicoes', { replace: true });
          } catch (e) { toast(e instanceof SyntaxError ? 'O ficheiro não é JSON válido.' : e.message); }
        },
      }, icon('upload'), h('span', { class: 'grow' }, 'Importar progresso')),
      h('button', {
        class: 'row danger', type: 'button', disabled: !n, onclick: async () => {
          if (!await confirmDialog({ title: 'Apagar todo o progresso?', message: `${plural(n, 'resposta', 'respostas')}, testes e questões marcadas deste browser. Não pode ser desfeito. Exporte primeiro se quiser guardar uma cópia.`, confirm: 'Apagar', destructive: true })) return;
          store.clearAll(); toast('Progresso apagado.'); ctx.navigate('#/definicoes', { replace: true });
        },
      }, icon('trash-2'), h('span', { class: 'grow' }, 'Apagar progresso'))),
    h('p', { class: 'group-foot' }, `${plural(n, 'resposta guardada', 'respostas guardadas')} neste browser. Para continuar noutro dispositivo, exporte aqui e importe lá. Importar junta as respostas, não substitui.`)));

  /* bancos importados */
  const local = (await loadCatalog()).filter((s) => s.local);
  col.append(h('div', { class: 'group-wrap', style: { marginTop: 'var(--s8)' } },
    h('p', { class: 'group-label' }, 'Bancos importados'),
    h('div', { class: 'group' },
      local.map((s) => h('a', { class: 'row', href: `#/d/${s.id}` }, h('span', { class: 'grow' }, h('span', { class: 'row-title' }, s.name), h('span', { class: 'row-sub' }, plural(s.count, 'questão', 'questões'))), icon('chevron-right', 'chev'))),
      h('button', { class: 'row action', type: 'button', onclick: () => importBankFlow(ctx) }, icon('file-up'), h('span', { class: 'grow' }, 'Importar ficheiro de questões'))),
    h('p', { class: 'group-foot' }, 'Aceita ficheiros JSON no formato antigo (opções A a E) e no novo. Ficam só neste browser.')));

  /* atalhos */
  const keys = [['1 a 5 ou A a E', 'Escolher uma opção'], ['Enter', 'Confirmar ou passar à seguinte'], ['← →', 'Questão anterior ou seguinte'], ['S', 'Marcar a questão'], ['M', 'Abrir o mapa de questões']];
  col.append(h('div', { class: 'group-wrap', style: { marginTop: 'var(--s8)' } },
    h('p', { class: 'group-label' }, 'Atalhos de teclado durante um teste'),
    h('div', { class: 'group' }, keys.map(([k, d]) => h('div', { class: 'row' }, h('span', { class: 'grow' }, d), h('span', { class: 'kbd' }, k))))));

  /* sobre */
  const catalog = await loadCatalog();
  const total = catalog.filter((s) => !s.local).reduce((a, s) => a + s.count, 0);
  col.append(h('div', { class: 'group-wrap', style: { marginTop: 'var(--s8)' } },
    h('p', { class: 'group-label' }, 'Sobre'),
    h('div', { class: 'group' },
      h('div', { class: 'row' }, h('span', { class: 'grow' }, 'Questões no banco'), h('span', { class: 'meta num' }, String(total))),
      h('a', { class: 'row', href: 'https://github.com/Locktupus/vesperaquiz', target: '_blank', rel: 'noopener' }, h('span', { class: 'grow' }, 'Código e questões no GitHub'), icon('external-link', 'chev'))),
    h('p', { class: 'group-foot' }, 'Ícones Lucide, licença ISC.')));

  root.append(col);
  return root;
}

export async function importBankFlow(ctx) {
  const file = await pickFile();
  if (!file) return;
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
