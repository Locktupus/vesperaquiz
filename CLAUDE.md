# Véspera: notas para o Claude

Banco de questões de estudo para a NOVA Medical School. Site estático servido
por GitHub Pages: sem build, sem dependências, sem framework. O que está no
repositório é exatamente o que é servido. JavaScript em módulos ES nativos.

## Idioma

- Interface em português de Portugal, norma atual (AO90): «correta», «ação».
- Conteúdo das questões: manter a grafia do ficheiro de origem. Alguns bancos
  usam a grafia antiga («activo», «vasoactivo»); não «corrigir» isso.
- Commits em inglês, no imperativo, curtos.

## Estrutura

| Caminho | Função |
|---|---|
| `index.html` | A aplicação inteira (rotas por `#/`). |
| `quiz.html` | Só redireciona endereços antigos (`quiz.html?bank=...`). Não apagar. |
| `assets/app.css` | Todo o estilo. Cores por papel em variáveis CSS, modo claro e escuro. |
| `assets/icons.svg` | Ícones Lucide usados no site (licença em `assets/LICENSE-lucide.txt`). |
| `js/main.js` | Arranque, moldura (barra lateral, barra de separadores) e rotas. |
| `js/data.js` | Carrega disciplinas, taxonomias e questões. |
| `js/engine.js` | Filtros, sorteio, sessões de teste, correção. |
| `js/match.js` | Correção tolerante das respostas abertas. |
| `js/store.js` | Tudo o que é guardado no browser (localStorage). |
| `js/legacy.js` | Importação de ficheiros e recuperação do progresso da versão antiga. |
| `js/components/` | Questão (todos os formatos) e painel de filtros. |
| `js/views/` | Um ficheiro por ecrã. |
| `data/subjects.json` | Catálogo de disciplinas. |
| `data/<disciplina>/taxonomy.json` | Tópicos, áreas e origens permitidos nessa disciplina. |
| `data/<disciplina>/*.json` | Questões, em ficheiros de arrumação («shards»). |
| `data/legacy-map.json` | Usado só para recuperar progresso antigo. Não editar. |
| `tools/validate_quizzes.py` | Validador. Corre também no GitHub a cada push. |

Rotas: `#/`, `#/d/<disciplina>`, `#/d/<disciplina>/novo` (construtor, aceita
filtros no endereço), `#/questoes`, `#/teste/<id>`, `#/resultado/<id>`,
`#/estatisticas`, `#/definicoes`.

## Como os dados estão organizados

O utilizador nunca vê ficheiros: vê **disciplinas**, e dentro delas filtra
**questões por etiquetas**. Os ficheiros em `data/<disciplina>/` são só arrumação.
Para acrescentar questões, crie um ficheiro novo ou acrescente a um existente,
liste-o em `shards` em `subjects.json` e corra o validador com `--fix`.

### `data/subjects.json`

```json
{
  "id": "histologia-embriologia",
  "name": "Histologia e Embriologia",
  "prefix": "he",
  "icon": "microscope",
  "color": "#910D39",
  "count": 400,
  "shards": ["exames.json", "..."],
  "presets": [
    { "id": "exames", "name": "Simulação com exames anteriores",
      "filters": { "source": ["exame-2324-1f"] }, "n": 40, "mode": "exame", "timer": 60 }
  ]
}
```

- `prefix`: 2 a 4 letras, único, usado em todos os IDs dessa disciplina.
- `icon`: nome de um ícone presente em `assets/icons.svg`. Para um ícone novo,
  acrescentar o `<symbol>` do Lucide a esse ficheiro.
- `color`: cor da disciplina; o ícone é branco por cima, por isso tem de ter
  contraste de pelo menos 3:1 com branco.
- `count`: nunca à mão. `python3 tools/validate_quizzes.py --fix` atualiza-o.
- `presets`: predefinições que aparecem no início. `mode` é `treino` ou `exame`.

### `taxonomy.json`

Três facetas: `topic` (hierárquica, obrigatória), `area` e `source` (opcionais).
Os subtópicos têm o ID do pai como prefixo: `endocrino/tiroide`.
**Uma etiqueta só pode ser usada numa questão se existir aqui.** Antes de criar
uma etiqueta nova, procurar uma existente; o objetivo é um vocabulário pequeno
e consistente, não uma etiqueta por questão.

## Formato das questões

Campos comuns a todos os tipos:

```json
{
  "id": "he-0412",
  "type": "choice",
  "tags": { "topic": ["endocrino/tiroide"], "area": ["histologia"], "source": ["manual"] },
  "case": "Caso clínico opcional (vinheta)…",
  "labs": [{ "param": "TSH", "value": "0,1 mUI/L", "ref": "N: 0,4–4" }],
  "prompt": "Enunciado…",
  "explanation": "Porque a resposta é esta…",
  "reasoning": "Cadeia de raciocínio resumida (opcional)",
  "ref": "Fonte, capítulo, página (opcional)"
}
```

- `id`: `prefixo-0000`, único, **nunca reutilizado nem renumerado**. O progresso
  dos utilizadores está guardado por ID. Questões novas recebem o número
  seguinte ao maior existente nessa disciplina. Ao apagar uma questão, o seu
  número fica sem uso.
- Texto com formatação leve: `**negrito**`, `*itálico*`, listas com `1.` ou `-`,
  quebras de linha. Os sublinhados ficam como estão (`_____` é um espaço em branco).
- Sem dificuldade declarada: o site mede-a pelas respostas de cada pessoa.

Campos por tipo:

**`choice`**: escolha múltipla. Uma ou várias corretas.
```json
"choices": [
  { "text": "Células parafoliculares", "correct": true },
  { "text": "Células foliculares", "correct": false, "why": "Produzem T3 e T4." }
],
"shuffle": false
```
As opções são baralhadas e mostradas com letras A, B, C… pela ordem em que
aparecem. `why` explica cada opção errada e aparece depois de responder.
Usar `"shuffle": false` só quando uma opção depende da ordem («Nenhuma das
anteriores», «A e C»). Com mais de uma `correct`, passa a «selecione todas».

**`cloze`**: completar frases com palavras de uma lista comum.
```json
"sentences": [
  { "text": "A zona ___ produz aldosterona.", "answer": "glomerulosa" }
],
"decoys": ["cápsula", "zona pelúcida"]
```
Cada frase tem exatamente um `___`. A lista mostrada junta as respostas e os
distratores; incluir sempre distratores plausíveis.

**`open`**: resposta curta (uma ou duas palavras), corrigida com tolerância.
```json
"answers": ["aferente", "arteríola aferente"],
"reject": ["eferente", "arteríola eferente"]
```
`answers` lista todas as formas certas (sinónimos, abreviaturas). `reject`
lista os termos parecidos mas errados. **Incluir sempre `reject`** quando existe
um termo a poucas letras de distância com outro significado. O corretor já
recusa sozinho mudanças de números, da primeira letra e de prefixos
(hipo/hiper, endo/exo…), mas a lista explícita é a garantia.

**`order`**: ordenar itens.
```json
"items": ["Fecundação", "Mórula", "Blastocisto", "Implantação"]
```
`items` vai na ordem correta; o site baralha.

## Gerar questões novas a partir de um PDF ou apontamentos

1. Ler `taxonomy.json` da disciplina e usar só etiquetas existentes; propor
   ao utilizador as que faltarem antes de as criar.
2. Ver o maior ID da disciplina e continuar a numeração.
3. Variar os formatos quando o conteúdo se presta: sequências pedem `order`,
   termos com vários pares pedem `cloze`, nomes únicos pedem `open`.
4. Em cada `choice`, escrever `why` para todas as opções erradas e uma
   `explanation` que ensine, não que repita a resposta.
5. Indicar a fonte em `ref` e acrescentar um valor a `source` na taxonomia se
   for uma fonte nova (por exemplo um exame de outro ano).
6. Correr o validador. Não fazer commit com erros.

## Validação

```sh
python3 tools/validate_quizzes.py          # valida
python3 tools/validate_quizzes.py --fix    # e atualiza as contagens
```

Também corre automaticamente no GitHub em cada push que toque em `data/`.

## O que o browser guarda

Tudo em `localStorage`, chaves `vq2.*`: tentativas (`[id, data, pontuação]`),
questões marcadas, testes em curso e terminados, predefinições do utilizador,
bancos importados e as definições. Está pensado para sincronização futura com contas:
IDs estáveis, tentativas com data, importação por união.

- **Não mudar os nomes das chaves nem o formato das tentativas** sem uma
  migração; apagaria o progresso de quem usa o site.
- As chaves antigas (`mq_progress_*`, `mq_imported_bank`) são lidas uma vez por
  `js/legacy.js` e ficam intactas.

## Design

macOS no computador, iOS no telemóvel (pedido explícito do utilizador), com cor
e saturação. **Só modo claro**: o utilizador não quer modo escuro por agora.

- Cor da marca: o cobalto original `#1548E8`, sobre o fundo azulado `#EEF3FF`.
- Cada disciplina tem uma cor saturada própria em `subjects.json`
  (Histologia e Embriologia `#D3125B`, Bioquímica Nutricional `#A35C00`,
  Fisiologia `#CC3D0A`). Evitar as cores típicas de IA (índigo, violeta,
  turquesa, verde-esmeralda) e o verde, que num teste parece «certa».
  Texto branco tem de ter contraste de pelo menos 4,5:1 sobre a cor.
- Nas páginas de uma disciplina (e no teste) a variável `--accent` passa a ser
  a cor dessa disciplina (`ctx.setAccent`). A resposta selecionada usa sempre
  o cobalto, para nunca se confundir com certa ou errada.
- Tamanhos em `rem`: no computador o tamanho base acompanha o ecrã (largura e
  altura), por isso funciona em monitores grandes e na vertical. Não usar px
  fixos em layout.
- No teste, com o ecrã na horizontal (≥ 900 px), enunciado à esquerda e
  respostas à direita; na vertical, empilhado.
- Letra do sistema (SF nos aparelhos Apple), listas agrupadas, títulos grandes,
  barra de separadores no telemóvel, barra lateral a partir de 1000 px.
- Desfoque (vidro) só em barras de navegação, nunca em conteúdo.
- Alvos de toque de pelo menos 44 px; foco visível; estado nunca só por cor
  (há sempre ícone ou texto).
- Sem emojis como ícones; ícones só do sprite.
- Sem números inventados: todas as estatísticas vêm das respostas reais.
- O teste guarda o tempo gasto em cada questão (`session.times`), mostrado no
  resultado.

## Convenções de trabalho

- Não introduzir build, bundlers, `npm` em runtime, frameworks ou CDNs.
- JSON indentado a 2 espaços, UTF-8 sem BOM, acentos literais.
- Depois de mexer em JavaScript, abrir o site com um servidor local
  (`python3 -m http.server`) e confirmar que não há erros na consola.
