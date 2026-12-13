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
| `assets/kumo/kumo.css` | CSS do Kumo (Cloudflare, MIT), copiado tal como vem. Não editar. |
| `assets/app.css` | Moldura e partes próprias do site, sobre os tokens do Kumo. Só modo claro. |
| `assets/icons.svg` | Sprite de ícones Phosphor (licença em `assets/LICENSE-phosphor.txt`). |
| `js/kumo-classes.js` | Classes exatas de cada componente do Kumo, geradas. Não editar à mão. |
| `js/kumo.js` | Componentes do Kumo em DOM simples: botão, cartão, separadores… |
| `js/color.js` | Gradiente da marca e cores derivadas da cor de cada disciplina (desvio de matiz). |
| `js/pattern.js` | Padrões (ondas, seda, névoa, feixes) gerados em SVG por trás dos gradientes. |
| `js/curriculum.js` | Anos e semestres: agrupa as disciplinas como no plano de estudos. |
| `js/main.js` | Arranque, moldura (barra lateral recolhível, barra de separadores) e rotas. |
| `js/data.js` | Carrega disciplinas, taxonomias e questões. |
| `js/engine.js` | Filtros, sorteio, sessões de teste, correção. |
| `js/match.js` | Correção tolerante das respostas abertas. |
| `js/store.js` | Tudo o que é guardado no browser (localStorage). |
| `js/legacy.js` | Importação de ficheiros e recuperação do progresso da versão antiga. |
| `js/components/` | Questão (todos os formatos), caso clínico, filtros e blocos de página. |
| `js/components/clinical.js` | Índice de valores clínicos (o que o caso clínico reconhece no texto). |
| `js/views/` | Um ficheiro por ecrã. |
| `data/subjects.json` | Catálogo de disciplinas. |
| `data/<disciplina>/taxonomy.json` | Tópicos, áreas e origens permitidos nessa disciplina. |
| `data/<disciplina>/*.json` | Questões, em ficheiros de arrumação («shards»). |
| `data/legacy-map.json` | Usado só para recuperar progresso antigo. Não editar. |
| `tools/validate_quizzes.py` | Validador. Corre também no GitHub a cada push. |
| `tools/icons.py` | Acrescenta ícones Phosphor ao sprite. |
| `tools/kumo/` | Como atualizar o Kumo (só para quem mantém o site; nada corre no browser). |

Rotas: `#/`, `#/d/<disciplina>`, `#/d/<disciplina>/novo` (construtor, aceita
filtros no endereço), `#/questoes`, `#/teste/<id>`, `#/resultado/<id>`,
`#/estatisticas`, `#/definicoes`, `#/valores` (índice de valores clínicos).
O início aceita `?ano=2` para abrir num ano.

## Como os dados estão organizados

O utilizador nunca vê ficheiros: vê **disciplinas**, e dentro delas filtra
**questões por etiquetas**. Os ficheiros em `data/<disciplina>/` são só arrumação.
Para acrescentar questões, crie um ficheiro novo ou acrescente a um existente,
liste-o em `shards` em `subjects.json` e corra o validador com `--fix`.

### `data/subjects.json`

O ficheiro tem duas partes: `curriculum` (a estrutura do curso, a «árvore de
pastas») e `subjects` (as disciplinas com questões).

`curriculum` segue o plano curricular do Mestrado Integrado em Medicina da NOVA
Medical School (brochura 2025/2026), por agora até ao 3.º ano. Cada ano tem
`terms` com `semester` 1, 2 ou `null` (semestral, em rotação, como várias
unidades do 3.º ano) e a lista `units` com os nomes das unidades curriculares.
As unidades sem disciplina aparecem no site como pastas vazias. Para acrescentar
o 4.º ano, juntar mais um objeto a `years`.

```json
{
  "id": "histologia-embriologia",
  "name": "Histologia e Embriologia",
  "prefix": "he",
  "year": 1,
  "semester": 2,
  "unit": "Histologia e Embriologia",
  "icon": "microscope",
  "color": "#D3125B",
  "pattern": "seda",
  "count": 400,
  "shards": ["exames.json", "..."],
  "presets": [
    { "id": "exames", "name": "Simulação com exames anteriores",
      "filters": { "source": ["exame-2324-1f"] }, "n": 40, "mode": "exame", "timer": 60 }
  ]
}
```

- `prefix`: 2 a 4 letras, único, usado em todos os IDs dessa disciplina.
- `year`, `semester`: onde a disciplina vive no curso (`semester` pode ser
  `null`). `unit`: o nome da unidade curricular em `curriculum` (só se for
  diferente de `name`, como «Fisiologia 2» para «Fisiologia»).
- `pattern`: o padrão da disciplina, um dos nove de `js/pattern.js` (ver
  Design). `ondas` é o da marca. **Disciplina nova: escolher um padrão que
  nenhuma outra use** (por ordem: `colinas`, `relevo`, `veus`, `riscas`,
  `arcos`); só repetir quando estiverem todos usados, e nunca no mesmo
  semestre.
- `icon`: nome de um ícone [Phosphor](https://phosphoricons.com/) presente em
  `assets/icons.svg`. Para um ícone novo: `python3 tools/icons.py <nome>`. O
  validador recusa nomes que não estejam no sprite.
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
5a. Nos casos clínicos, escrever os valores numa das formas do índice de
   valores clínicos (`js/components/clinical.js`, página `#/valores`), para
   aparecerem como pequenos infográficos: `FC 88/min`, `PA 142/90 mmHg`,
   `FR 20/min`, `T 36,8 ºC`, `SpO₂ 94% (aa)`, `ECG 14 (O4V4M6)`, `dor 7/10`,
   `glicemia capilar 58 mg/dL`, `IMC 32 kg/m²`, `Hb 9,8 g/dL`, `K⁺ 6,8 mEq/L`…
   Análises com intervalo de referência vão no campo `labs`. Um parâmetro novo
   acrescenta-se ao índice com regras, formas de escrita e, se houver norma
   clara, a referência e a fonte.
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

Tudo usa os estilos do [Kumo](https://kumo-ui.com/) (sistema de design da
Cloudflare), **sem React e sem passo de compilação**, e ícones
[Phosphor](https://phosphoricons.com/). Manter assim: é escolha do utilizador.
**Só modo claro** (`data-mode="light"` em `index.html`).

- **Componentes do Kumo**: montar com `js/kumo.js` (`button`, `badge`,
  `layerCard`, `meter`, `tabs`, `switchControl`, `checkbox`, `input`, `field`,
  `banner`, `empty`) ou, para estruturas maiores, com as classes de
  `js/kumo-classes.js` (`K.layerCard.root`, `K.table.table`, `K.sidebar.*`…).
  Não inventar botões, cartões ou campos com classes próprias. As classes
  utilitárias do Kumo só existem se algum componente as usar, por isso o layout
  da página vai para `assets/app.css`, com os tokens do Kumo
  (`--color-kumo-base`, `--color-kumo-hairline`, `--text-color-kumo-subtle`…).
- Atualizar o Kumo: seguir `tools/kumo/README.md`.
- **Ícones**: só Phosphor, peso «regular» (e «fill» para estados como a estrela
  marcada, `star-fill`). Nada de Lucide, emojis ou SVG soltos.
- **Barra lateral**: a Sidebar do Kumo, recolhível para só ícones (botão no
  topo ou Ctrl/Cmd+B). O estado fica em `settings.sidebar`. No telemóvel há a
  barra de separadores em baixo.
- **Hierarquia da cor**, sempre a mesma:
  1. *Identidade*: gradiente completo com o seu padrão. Só nas capas
     (`pageHeader({ cover })`, início e página da disciplina) e nos azulejos de
     ícone (`.gtile`).
  2. *Estrutura*: o topo de cada cartão do Kumo (`.kcard-head`, cabeçalho do
     caso clínico, cabeçalho da tabela de valores) leva uma lavagem clara
     do gradiente do sítio (`--accent-wash`): a da marca fora das disciplinas,
     a da disciplina dentro dela. O título e o ícone do topo vão na cor.
  3. *Conteúdo*: corpo branco e neutro.
  4. *Estado*: verde e vermelho só para certo e errado.
  Nada de gradientes em botões (além do leve gradiente do próprio Kumo),
  barras de progresso ou fundos de página.
- **Cor da marca**: o cobalto `#1548E8` (`--color-kumo-brand`). O gradiente da
  marca é sempre o mesmo: cobalto → azul → verde-azulado → verde
  (`BRAND_STOPS` em `js/color.js`, `--grad-brand` no CSS), com o padrão
  `ondas`. Fundo e superfícies são os neutros do Kumo.
- **Gradientes das disciplinas**: as paragens calculam-se com **desvio de
  matiz** (`js/color.js`): o tom claro clareia e puxa a matiz para o amarelo,
  o escuro escurece e afasta-se dele; os azuis escurecem para marinho, nunca
  para violeta.
- **Padrões** (`js/pattern.js`): cada gradiente tem um padrão minimalista
  desenhado com as suas próprias paragens, a partir das texturas que o
  utilizador enviou: `ondas` (camadas onduladas, marca), `seda` (dobras
  desfocadas com brilho), `nevoa` (manchas em remoinho com grão), `feixes`
  (faixas diagonais com linhas de luz), `colinas` (colinas em camadas sobre um
  horizonte com brilho), `relevo` (formas orgânicas em relevo com aresta de luz
  e grão), `veus` (fitas translúcidas sobrepostas), `riscas` (riscas onduladas
  em diagonal, repetidas) e `arcos` (arcos largos concêntricos). Os cinco
  últimos estão por usar, para as próximas disciplinas. Usar
  `paintStyle(cor, padrão)` para pôr os dois num elemento; o padrão nunca
  aparece sem o seu gradiente.
- **Anos e semestres** em todo o lado: o início mostra o curso em pastas
  (separadores por ano, um bloco por semestre, pastas vazias fechadas), a
  barra lateral agrupa as disciplinas por «1.º ano · 2.º sem.», a página da
  disciplina e o construtor mostram o ano e o semestre, e o explorador e as
  estatísticas agrupam por semestre.
- Cada disciplina tem uma cor saturada em `subjects.json` (Histologia e
  Embriologia `#D3125B` framboesa, Bioquímica Nutricional `#2E7D32` verde com
  ícone de comida `bowl-food`, Fisiologia `#A8102E` bordéus vivo). Escolher
  cores bem distintas entre si e da marca; evitar índigo, violeta e azuis (são
  da marca). Texto branco tem de ter contraste de pelo menos 4,5:1 sobre a cor.
- Para pintar um elemento com a cor de uma disciplina:
  `style: accentStyle(cor)` (de `js/color.js`). Define `--accent`,
  `--accent-hi`, `--accent-lo`, `--accent-soft`, `--accent-mid`,
  `--accent-ink`, `--accent-wash`, `--grad-accent` e também `--color-kumo-brand`, para os botões
  do Kumo seguirem a cor. Dentro de uma disciplina nunca usar o cobalto fixo,
  senão aparece azul por baixo.
- Cartões de disciplina: LayerCard do Kumo, sem faixa colorida lateral.
- Letra: a do sistema (a do Kumo). Tamanhos do Kumo passados a `rem` em
  `app.css`; no computador o tamanho base acompanha o ecrã. Não usar px fixos
  em layout.
- Teste: cabeçalho com azulejo da disciplina, anel de progresso, barra com
  «5 / 20»; na horizontal, enunciado à esquerda e respostas à direita.
- Casos clínicos (`js/components/case.js`): doente, texto e **uma só tabela
  de valores** com tudo junto: o que se lê do texto com o índice de
  `js/components/clinical.js` (sinais vitais, avaliação à cabeceira,
  antropometria, análises escritas no texto) e as análises do campo `labs`,
  em grupos separados por uma linha discreta. Cada linha: ícone, sigla, valor,
  unidade e nota (ar ambiente, axilar, ortostatismo…). Um interruptor
  «Referências» mostra ou esconde a coluna de referência e o «alto/baixo» das
  análises (fica em `settings.caseRefs`). Nos sinais vitais nunca há «alto» ou
  «baixo». No telemóvel a tabela desliza na horizontal.
- Depois de responder, a altura da questão acompanha a mudança e a correção,
  as explicações e a referência entram por ordem com um desvanecer curto
  (`smoothRedraw` em `quiz.js`; nada com movimento reduzido).
- Construtor: só um «Começar» visível; a barra fixa em baixo some quando o
  botão do painel está no ecrã.
- Um teste em curso pode ser descartado no próprio teste (cabeçalho e mapa de
  questões) e nas faixas «Teste em curso» do início e da disciplina.
- O modo escuro do sistema não pode trazer cores: o gerador do Kumo retira as
  variantes `dark:` das classes, e `-webkit-tap-highlight-color` está desligado
  (o realce azul do toque aparecia por baixo da cor da disciplina).
- Foco: só se move o foco por código quando a pessoa usa o teclado
  (`focusIfKeyboard`), para o Safari não desenhar anéis depois de um clique.
- Desfoque (vidro) só nas barras fixas (separadores, rodapé do teste).
- Alvos de toque de pelo menos 44 px (`app.css` alarga os do Kumo em ecrãs
  tácteis); estado nunca só por cor.
- Sem números inventados: todas as estatísticas vêm das respostas reais.
- O teste guarda o tempo de cada questão (`session.times`); o resultado mostra
  o tempo médio por resposta (sem gráfico).

## Convenções de trabalho

- Não introduzir build, bundlers, `npm` em runtime, frameworks ou CDNs.
- JSON indentado a 2 espaços, UTF-8 sem BOM, acentos literais.
- Depois de mexer em JavaScript, abrir o site com um servidor local
  (`python3 -m http.server`) e confirmar que não há erros na consola.
