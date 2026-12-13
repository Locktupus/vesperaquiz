# Kumo sem React

O site usa os estilos do [Kumo](https://kumo-ui.com/) (Cloudflare, MIT) sem React
e sem passo de compilação:

- `assets/kumo/kumo.css` é o `dist/styles/kumo-standalone.css` do pacote
  `@cloudflare/kumo`, copiado tal como vem. Tem os tokens (`--color-kumo-*`,
  `--text-color-kumo-*`) e todas as classes que os componentes usam.
- `js/kumo-classes.js` guarda as classes exatas que cada componente React do
  Kumo produz (botão, distintivo, cartão em camadas, interruptor, caixa de
  verificação, separadores, medidor, faixa, vazio, tabela, barra lateral…).
- `js/kumo.js` monta esses componentes em DOM simples a partir dessas classes.

Para atualizar a versão do Kumo (só no computador de quem mantém o site; nada
disto corre no browser):

```sh
mkdir -p /tmp/kumo && cd /tmp/kumo
npm init -y >/dev/null
npm install @cloudflare/kumo react react-dom @phosphor-icons/react node-html-parser
cp <repo>/tools/kumo/gen.mjs .
node gen.mjs > <repo>/js/kumo-classes.js
cp node_modules/@cloudflare/kumo/dist/styles/kumo-standalone.css <repo>/assets/kumo/kumo.css
```

O gerador retira as variantes `dark:` (o site é só claro). Depois, abrir o site e confirmar que nada mudou de forma inesperada.
