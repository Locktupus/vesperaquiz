# Véspera: notas para o Claude

Banco de questões de estudo para a NOVA Medical School. Site estático servido
por GitHub Pages: sem build, sem dependências, sem framework. O que está no
repositório é exatamente o que é servido. JavaScript em módulos ES nativos.

**Feito por estudantes, não oficial.** O Véspera não é um site da NOVA
Medical School nem tem ligação à faculdade, e diz isso onde se apresenta:
`description` e `og:description` em `index.html`, o `og:image:alt`, a
imagem de partilha (`tools/brand/og.html`), o `manifest.webmanifest`, o
subtítulo da capa do início (`home.js`) e Definições → Sobre («Feito por
estudantes»). Texto novo que apresente o site nunca diz «da NOVA» como se
fosse dela: «feito por estudantes da NOVA Medical School».

## Idioma

- Interface em português de Portugal, norma atual (AO90): «correta», «ação».
- Conteúdo das questões que já estão no repositório: manter a grafia. Alguns
  bancos usam a grafia antiga («activo», «vasoactivo»); não «corrigir» isso.
  As transcrições novas de exames vêm reescritas em pt-PT profissional e
  atual (`docs/QUESTION-FORMAT.md` §10.4).
- Commits em inglês, no imperativo, curtos.

## Estrutura

| Caminho | Função |
|---|---|
| `index.html` | A aplicação inteira (rotas por `#/`). |
| `quiz.html` | Só redireciona endereços antigos (`quiz.html?bank=...`). Não apagar. |
| `404.html` | O GitHub Pages serve-o para caminhos que não existem; volta ao início. |
| `manifest.webmanifest` | Instalar no ecrã inicial (nome, cores, ícones). |
| `sw.js` | Service worker: o site funciona sem ligação (ver «Sem ligação»). |
| `favicon.png`, `assets/favicon.svg`, `assets/icon-*.png`, `assets/apple-touch-icon.png` | Ícones: o azulejo da marca (gradiente, ondas leves e o livro em peso «bold», legível a 16 px). `icon-maskable-512.png` sem cantos para o Android. Gerados por `tools/brand/make_icons.py`. |
| `assets/og-image.jpg` | Imagem da pré-visualização quando se partilha a ligação (1200×630): marca à esquerda, uma questão de exame respondida à direita. Gerada a partir de `tools/brand/og.html`; ao mudá-la, subir o `?v=` em `og:image` e `twitter:image` (`index.html`) para as redes voltarem a buscá-la. |
| `assets/kumo/kumo.css` | CSS do Kumo (Cloudflare, MIT), copiado tal como vem. Não editar. |
| `assets/app.css` | Moldura e partes próprias do site, sobre os tokens do Kumo. Modo claro e, no fim, o bloco do modo escuro. |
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
| `js/share.js` | Partilhar um teste: codifica as questões, a ordem, o modo e o tempo numa ligação (`#/partilha?…`) e mostra a folha «Partilhar teste». |
| `js/print.js` | Descarregar um teste em PDF: folha «Descarregar PDF» e a página que dá o PDF. |
| `js/images.js` | Imagens das questões: figura com ampliação, imagens embutidas, IndexedDB dos bancos importados. |
| `js/components/` | Questão (todos os formatos), caso clínico, filtros e blocos de página. |
| `js/components/clinical.js` | Índice de valores clínicos (o que o caso clínico reconhece no texto). |
| `js/views/` | Um ficheiro por ecrã. |
| `data/subjects.json` | Catálogo de disciplinas. |
| `data/<disciplina>/taxonomy.json` | Tópicos, áreas e origens permitidos nessa disciplina. |
| `data/<disciplina>/*.json` | Questões, em ficheiros de arrumação («shards»). |
| `data/<disciplina>/repeats.json` | Gerado pelo validador (`--fix`): questões de exame que voltaram a sair. Não editar à mão. |
| `data/legacy-map.json` | Usado só para recuperar progresso antigo. Não editar. |
| `tools/validate_quizzes.py` | Validador. Corre também no GitHub a cada push. |
| `tools/render_check.py` | Abre o site sem janela (Playwright) e desenha cada questão; falha com erros na consola. Corre no GitHub (`render.yml`). |
| `tools/icons.py` | Acrescenta ícones Phosphor ao sprite. |
| `tools/kumo/` | Como atualizar o Kumo (só para quem mantém o site; nada corre no browser). |
| `docs/QUESTION-FORMAT.md` | Especificação dos ficheiros de questões para outra IA (em inglês, conteúdo em pt-PT). Atualizar quando o formato mudar. |
| `docs/TAXONOMY-PROMPT.md` | Prompt para outra IA criar ou alargar a `taxonomy.json` de uma disciplina, com perguntas sobre fontes e conteúdo. |

Rotas: `#/`, `#/d/<disciplina>`, `#/d/<disciplina>/novo` (construtor, aceita
filtros no endereço), `#/questoes`, `#/teste/<id>`, `#/resultado/<id>`,
`#/estatisticas`, `#/definicoes`, `#/valores` (índice de valores clínicos),
`#/partilha?…` (teste partilhado).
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
      "description": "Questões dos exames de 2022/23 e 2023/24, como no dia do exame.",
      "filters": { "source": ["exame-2324-1f"] }, "n": 40, "mode": "exame", "timer": 60 }
  ]
}
```

- `prefix`: 2 a 4 letras, único, usado em todos os IDs dessa disciplina.
- `year`, `semester`: onde a disciplina vive no curso (`semester` pode ser
  `null`). `unit`: o nome da unidade curricular em `curriculum` (só se for
  diferente de `name`, como «Fisiologia 2» para «Fisiologia»).
- `pattern`: o padrão da disciplina, um dos nove de `js/pattern.js` (ver
  Design). `ondas` é o da marca e não se usa em disciplinas. Os nove já estão
  todos em uso, por isso **uma disciplina nova repete um padrão, mas nunca um
  que já exista no mesmo ano e semestre**. As disciplinas em pares (1 e 2)
  partilham padrão e ícone e distinguem-se pelo tom da cor.
- `icon`: nome de um ícone [Phosphor](https://phosphoricons.com/) presente em
  `assets/icons.svg`. Para um ícone novo: `python3 tools/icons.py <nome>`. O
  validador recusa nomes que não estejam no sprite.
- `color`: cor principal da disciplina (ícone na barra lateral, botões, texto
  do topo dos cartões). Texto e ícones brancos vão por cima, por isso precisa
  de contraste de pelo menos 4,5:1 com branco; o validador verifica.
- `gradient` (opcional): quatro paragens hexadecimais, do escuro para o claro,
  com a própria `color` em segundo lugar. Define o gradiente, a lavagem dos
  cartões e as cores do padrão. Sem ele, as paragens calculam-se com o
  desvio de matiz. Os pares (1 e 2) têm a mesma `color` e gradientes
  diferentes. A primeira paragem não deve ser muito escura nem fugir da
  família da cor: os padrões usam-na como fundo, e um rosa com a primeira
  paragem ameixa passa a parecer roxo. Ver sempre a capa da disciplina
  depois de mudar.
- `count` e `topics` (n.º de tópicos principais da taxonomia, para o início
  não descarregar as taxonomias): nunca à mão. `python3
  tools/validate_quizzes.py --fix` atualiza-os.
- `lastId`: o maior número de questão alguma vez usado na disciplina. Só
  sobe (o `--fix` acerta-o quando aparece uma questão com número maior) e
  nunca desce quando se apaga uma questão, para o número não voltar a ser
  dado. O primeiro ID livre é `lastId + 1`.
- `description`: uma ou duas frases sobre a disciplina; aparece na capa da
  disciplina e, enquanto não houver questões, no cartão do início.
- **Disciplina em preparação**: `shards: []`, `count: 0` e uma
  `taxonomy.json` só com as facetas vazias. Aparece no início com
  «Em preparação», na barra lateral mais discreta e com uma página própria;
  o construtor reencaminha para essa página. No 2.º ano, só Anatomia
  Patológica 1 e Fisiopatologia 1 já têm questões; as outras estão assim.
- `presets`: predefinições que aparecem no início. `mode` é `treino` ou `exame`.
  `description`: uma frase muito curta sobre o que a predefinição leva (de
  que exames ou matéria); aparece no cartão, entre o nome e «40 questões ·
  modo exame». Sem `n`, leva todas as questões que os filtros deixam.

### `taxonomy.json`

Três facetas: `topic` (hierárquica, obrigatória), `area` e `source` (opcionais).
Os subtópicos têm o ID do pai como prefixo: `endocrino/tiroide`.
**Uma etiqueta só pode ser usada numa questão se existir aqui.** Antes de criar
uma etiqueta nova, procurar uma existente; o objetivo é um vocabulário pequeno
e consistente, não uma etiqueta por questão.
Cada valor tem `id`, `label`, opcionalmente `description` e, só nos tópicos
pais, `children` (dois níveis no máximo; o validador recusa outros campos).
A `description` (pt-PT, uma ou duas frases) é a regra de etiquetagem para
quem gera questões: o que entra ali e para onde vai o conteúdo vizinho
(«A fisiologia da dor vai para «Somatossensibilidade e dor».»). Nos filtros
aparece só ao passar o rato. Todos os tópicos pais e todas as áreas devem
ter uma; com `area`, todas as questões levam uma área. Origens por ordem
cronológica (mais antiga primeiro), depois livros e compilações. Para criar
ou alargar uma taxonomia: `docs/TAXONOMY-PROMPT.md`.

## Formato das questões

Campos comuns a todos os tipos:

```json
{
  "id": "he-0412",
  "type": "choice",
  "tags": { "topic": ["endocrino/tiroide"], "area": ["histologia"], "source": ["manual"] },
  "case": "Caso clínico opcional (vinheta)…",
  "image": { "src": "data/fisiologia/img/rx-01.webp", "alt": "Radiografia do tórax…", "caption": "Opcional" },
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
- `image` é opcional: `src`, `alt` (obrigatório, descreve o que se vê sem dar
  a resposta) e `caption` (opcional, por baixo). A questão arruma-se sozinha
  conforme tem imagem, caso, análises ou só enunciado (ver Design). Tocar na
  imagem abre-a em tamanho grande. Ver «Imagens» abaixo.

### Imagens

Pensado para outra IA que transcreve um exame: **recorta a figura com código e
põe-na dentro do JSON** (`"src": "data:image/webp;base64,…"`), tudo num só
ficheiro (`docs/QUESTION-FORMAT.md` §9 tem os passos e o código). Depois:

- **Para o repositório**: `python3 tools/validate_quizzes.py --fix` passa cada
  imagem embutida para `data/<disciplina>/img/<id>.webp` (reduzida a 1600 px
  e em WebP, se houver Pillow) e troca o `src` por esse caminho. Sem `--fix`,
  uma imagem embutida é só um aviso (funciona, mas pesa no shard).
- **Importada no site** («Importar ficheiro»): cada imagem é reduzida no
  browser e guardada no IndexedDB (`vespera-images`); o `src` passa a
  `idb:<chave>`. A cópia de segurança leva as imagens dentro; apagar o banco
  apaga as suas imagens; «Apagar tudo» apaga a base de dados.
- **`pending`** (sem `src`): a IA não conseguiu recortar a figura e diz onde
  está («Página 4, figura ao centro»). O site mostra um aviso no lugar da
  imagem; o validador dá erro até alguém a recortar.
- O validador recusa endereços externos, ficheiros que não existem (nome,
  maiúsculas e acentos têm de bater certo) e campos a mais; avisa acima de
  400 KB e de imagens em `img/` que nenhuma questão usa.

Campos por tipo:

**`choice`**: escolha múltipla. Uma ou várias corretas.
```json
"choices": [
  { "text": "Células parafoliculares", "correct": true },
  { "text": "Células foliculares", "correct": false, "why": "Produzem T3 e T4." }
],
"shuffle": false
```
**Cinco opções**, como nos exames do curso; só um conjunto fechado como
«Verdadeiro / Falso» pode ter menos.
As opções são baralhadas e mostradas com letras A, B, C… pela ordem em que
aparecem. `why` explica cada opção errada e aparece depois de responder.
Usar `"shuffle": false` só quando uma opção depende da ordem («Nenhuma das
anteriores», «A e C»). Com mais de uma `correct`, passa a «selecione todas»
(formato «Várias corretas», em treino e em exame): vale tantos pontos quantas
as opções corretas; cada certa escolhida dá 1 ponto e cada errada escolhida
tira 1, nunca abaixo de 0 (2 certas e 1 errada = 1 ponto). Só conta como
«certa» se escolher exatamente as corretas. Antes de responder aparece só
«Selecione todas as corretas.»; na correção, só o veredito («Certa»,
«Parcialmente certa», «Errada»), sem a conta dos pontos. O resultado mostra o total de pontos quando o teste tem questões
que valem mais de 1 ponto (`pointsOf` em `engine.js`). Precisa de pelo menos
uma opção errada.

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

A especificação completa, para dar a outra IA junto com a `taxonomy.json`,
está em `docs/QUESTION-FORMAT.md`. Resumo:

1. Ler `taxonomy.json` da disciplina e usar só etiquetas existentes; propor
   ao utilizador as que faltarem antes de as criar.
2. Continuar a numeração a partir do primeiro ID livre (`lastId + 1`). No
   site: Definições → «Dados para gerar questões», que explica em cinco
   passos como criar o seu teste com uma IA e mostra para cada disciplina o
   ID, o prefixo e o primeiro ID livre (lidos do site publicado, sem cache),
   com «Copiar mensagem» (o pedido pronto a colar na IA, `aiMessage` em
   `settings.js`), e descarrega a taxonomia e esta especificação.
2a. **Um ficheiro por fonte**: um exame inteiro num só ficheiro (não em
   partes nem um por tópico); fontes diferentes em ficheiros diferentes.
3. Variar os formatos quando o conteúdo se presta: sequências pedem `order`,
   termos com vários pares pedem `cloze`, nomes únicos pedem `open`.
4. Em cada `choice`, escrever `why` para todas as opções erradas e uma
   `explanation` que ensine, não que repita a resposta.
4a. Se a questão original tem uma figura, recortá-la e embuti-la em `image`
   (ver «Imagens»).
4b. **Transcrever exames** (§10.4 da especificação): recriar a pergunta
   como estaria no exame original, inventando o mínimo. Mesma pergunta,
   mesma resposta e mesmos valores, em linguagem profissional (sem calão nem
   gralhas); completar até 5 opções com opções erradas plausíveis; escrever
   um caso clínico só quando é óbvio que a pergunta original era um caso, e
   só com os factos que ela dá. A outra IA lista o que mudou numa nota
   depois do JSON.
4c. O ficheiro vem com nome `<disciplina>_<origem>_<primeiro id>-<último n.º>.json`
   (`anatomia-patologica-1_exame-2526-1f_apa-0001-0034.json`). No
   repositório, o shard fica só com a origem (`exame-2526-1f.json`).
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
python3 tools/validate_quizzes.py --fix    # e atualiza as contagens e repeats.json
python3 tools/render_check.py              # desenha cada questão num browser sem janela
```

O validador corre no GitHub em cada push que toque em `data/` ou `js/`; o
`render_check.py` (precisa de `pip install playwright` e
`playwright install chromium`) corre em cada push que toque no site ou nos
dados e demora uns minutos.

**Questões repetidas** (`repeats.json`): nas disciplinas com dois ou mais
exames na taxonomia, o `--fix` compara as questões de exames diferentes (palavras
sem acentos nem palavras vazias: texto quase igual, ou enunciado parecido com a
mesma resposta certa) e grava os grupos. O site marca cada questão com
`q._rep` (n.º de exames, origens, e `main` na do exame mais recente), mostra
«Saiu em N exames» e filtra com `repeat` (n.º mínimo de exames, uma questão por
grupo; `r` no endereço). As predefinições «Mais frequentes nos exames» usam
`"filters": { "repeat": 2 }`. Sem `--fix`, falta o ficheiro dá erro e um
ficheiro desatualizado dá aviso.

## O que o browser guarda

Tudo em `localStorage`, chaves `vq2.*`: tentativas (`[id, data, pontuação]`),
questões marcadas, testes em curso e terminados, predefinições do utilizador,
bancos importados e as definições. Está pensado para sincronização futura com contas:
IDs estáveis, tentativas com data, importação por união.

- **Revisão espaçada** («Rever hoje», `dueIds`, `isDue` em `engine.js`):
  caixas de Leitner calculadas das tentativas que já existem, sem guardar
  nada novo. Uma errada volta no dia seguinte; certa em dias seguidos
  (`streak` em `questionStats`) volta em 3, 7, 21 e depois 60 dias. Aparece
  no cartão «Rever hoje» do início, em «Começar já» e no progresso da
  disciplina («para rever hoje»), no estado «Rever hoje» dos filtros
  (`e=due`) e nas «Revisões dos próximos dias» das estatísticas. Um teste
  de revisão leva no máximo 30, das mais atrasadas.
- Testes de questões escolhidas a dedo (revisão, erradas, marcadas,
  «Repetir as que falhei») levam `config.picked`: o resultado não oferece
  «Novo teste igual», porque os filtros não as descrevem. `startMixed` põe o
  teste na disciplina quando as questões são todas da mesma.
- As contagens de revisão deixam de fora questões apagadas do banco quando a
  disciplina já está carregada (`mayExist` em `data.js`).
- **Pontos fracos** (`weakTopics`, `weakPick`): tópicos ao nível da etiqueta
  com pelo menos 4 questões respondidas e algum erro na última tentativa,
  do mais fraco para o menos. Na disciplina, cartão «Pontos fracos»; no
  resultado e nas estatísticas, «Treinar pontos fracos». O teste leva até
  20 questões desses tópicos, primeiro as erradas e as novas.
- **Apagar o progresso de uma disciplina** (Definições → Progresso):
  `store.subjectUsage` e `store.clearSubject` apagam as respostas (pelo
  prefixo do ID) e os testes dessa disciplina; as questões marcadas ficam.
  A folha lista só as disciplinas com alguma coisa guardada e confirma antes.
- **Não mudar os nomes das chaves nem o formato das tentativas** sem uma
  migração; apagaria o progresso de quem usa o site.
- As chaves antigas (`mq_progress_*`, `mq_imported_bank`) são lidas uma vez por
  `js/legacy.js` e ficam intactas.

## Design

Tudo usa os estilos do [Kumo](https://kumo-ui.com/) (sistema de design da
Cloudflare), **sem React e sem passo de compilação**, e ícones
[Phosphor](https://phosphoricons.com/). Manter assim: é escolha do utilizador.
**Modo claro por defeito**; o modo escuro liga-se em Definições → Aparência
(`settings.theme`: `light` ou `dark`; nunca segue o sistema sozinho). Muda
`data-mode` em `<html>`: um pequeno script em `index.html` aplica-o antes de
desenhar (para não piscar a branco) e `applyTheme` (`ui.js`) faz o resto.
Os tokens do Kumo para `[data-mode=dark]` estão numa `@layer` e perdem para
`app.css`, por isso o bloco «modo escuro» no fim de `app.css` repete os
tokens que mudámos e acerta as cores fixas da moldura. Os tons da cor de cada
disciplina (`--accent-soft`, `-ink`, `-wash`) calculam-se em `js/color.js`,
que também lê o modo (`isDark`); por isso mudar o modo volta a desenhar a
página. Gradientes, padrões e cores dos botões não mudam. Ao acrescentar uma
cor fixa a `app.css`, acrescentar também a do modo escuro.

- **Contraste**: o texto secundário do Kumo (`--text-color-kumo-subtle`) está
  redefinido em `app.css` como `#62656B`, para ter pelo menos 4,5:1 sobre o
  fundo da página e as superfícies cinzentas.
- **Atalhos de teclado**: a lista está em `SHORTCUTS` (`ui.js`) e aparece em
  Definições (só com rato ou teclado) e no teste com a tecla `?`.
- **Legibilidade**: a escala de letra está em `app.css` (`--text-xs` 13 px,
  `--text-sm` 15 px, `--text-base` 16 px, mais no telemóvel) e, no
  computador, o tamanho base acompanha o ecrã. Em Definições, «Tamanho do
  texto» (Normal, Grande, Muito grande) muda `--text-zoom` em
  `html[data-text]` e aumenta tudo por igual (`settings.textSize`,
  `applyTextSize` em `ui.js`). Os botões do Kumo crescem em altura e
  quebram linha em vez de cortar texto.
- **Separadores**: cada bloco de página é uma `.section` (linha fina por cima
  e espaço generoso) com `sectionHead` e um pequeno azulejo de ícone no
  gradiente do sítio. Nada de blocos seguidos sem separação.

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
  topo ou Ctrl/Cmd+B), com animação curta (170 ms) e leve: o fundo, a borda
  e a sombra estão num `::before` que só desliza (transform); a página muda
  de largura uma vez e os blocos deslizam até ao sítio (`slideMain` em
  `main.js`, sem entrar em blocos com barras fixas). Nada de `transition` na
  margem da página nem variáveis CSS mudadas na `.app` (recalculavam a página
  inteira): cada elemento que depende da largura tem a sua regra
  `.app[data-state="collapsed"] …`. Distingue-se do conteúdo:
  fundo com um leve tom da marca, borda e sombra, item ativo em branco com
  anel. O estado fica em `settings.sidebar`. Os grupos «1.º ano · 2.º sem.»
  abrem e fecham no rótulo (`settings.sideGroups`, por grupo); sem escolha,
  abre-se o que tem questões e fecha-se o que só tem disciplinas em
  preparação. A disciplina aberta nunca fica escondida num grupo fechado, e
  com a barra recolhida aparecem todos os ícones. O rodapé é uma só linha
  como os itens, «Guardado neste browser», que abre as Definições. No
  telemóvel há a barra de separadores em baixo.
- **As duas barras são o mesmo material**: a lateral (esquerda) e a lista
  de questões (direita) partilham as larguras (`--sidebar-width`,
  `--sidebar-width-icon`, em `:root`), o fundo e as linhas (`--bar-bg`,
  `--bar-line`, `--bar-sep`, com valores do modo escuro), o botão de abrir
  e fechar do Kumo (em espelho), a altura e o realce dos itens e o item
  atual (branco com anel). Os rodapés das duas e o rodapé do teste têm a
  mesma altura (`--bar-foot`), para as três linhas de baixo ficarem
  alinhadas. Ao mudar uma, mudar a outra.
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
  O gradiente do sítio também preenche as barras de progresso (`.kfill`), o
  anel de progresso e o número da questão no teste; as letras das opções e
  os ícones de cabeçalho vão na cor do sítio. Nada de gradientes em botões
  (além do leve gradiente do próprio Kumo) nem em fundos de página.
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
  em diagonal, repetidas) e `arcos` (arcos largos concêntricos). Usar
  `paintStyle(cor, padrão)` para pôr os dois num elemento; o padrão nunca
  aparece sem o seu gradiente. Cada padrão nasce como SVG e, quando o browser
  está livre, passa a bitmap (WebP num `blob:`, `toBitmap` em `pattern.js`),
  porque os filtros (desfoque, grão) custavam muito a redesenhar em cada
  mudança de tamanho.
- **Anos e semestres** em todo o lado: o início mostra o curso em pastas
  (separadores por ano, um bloco por semestre, pastas vazias fechadas), a
  barra lateral agrupa as disciplinas por «1.º ano · 2.º sem.», a página da
  disciplina e o construtor mostram o ano e o semestre, e o explorador e as
  estatísticas agrupam por semestre.
- Cada disciplina tem uma cor saturada em `subjects.json`. 1.º ano:
  Histologia e Embriologia `#D3125B` framboesa, Bioquímica Nutricional
  `#2E7D32` verde (`bowl-food`), Fisiologia `#A8102E` bordéus. 2.º ano (escolhas
  do utilizador): Genética `#0E7C86` petróleo (`dna`); Anatomia Patológica
  `#C43C78` rosa (`magnifying-glass-plus`; 1 rosa a orquídea, 2 rosa a pêssego);
  Farmacologia `#4A6A8C` azul acinzentado (`pill`; 1 até verde-mar, 2 até
  areia); Fisiopatologia `#C8203F` carmim (`pulse`; 1 carmim a escarlate, 2
  vinho a carmim); Neurociências `#A3127F` magenta (`brain`); Introdução à
  Prática Clínica `#B45309` laranja (`stethoscope`, até amarelo-girassol);
  Microbiologia `#0B7A5E` verde-azulado (`virus`, até verde-lima). Escolher cores bem distintas
  entre si e da marca; evitar índigo e violeta. Texto branco tem de ter
  contraste de pelo menos 4,5:1 sobre a cor.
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
- Teste: um só cartão de cabeçalho. No topo, «Sair» e só as ações do
  **teste**, botões só com ícone (Kumo `ghost`, `.qicon`): «Partilhar» e
  «Descartar» (sempre com confirmação; o caixote só fica vermelho ao passar
  o rato). As ações da **questão** vivem na própria questão, no canto da
  linha do topo (`.q-actions`, por `tools` em `renderQuestion`), antes de
  «Copiar» e do mesmo tamanho: «Marcar» (estrela; guarda-se em «Questões
  marcadas», tecla S) e «Assinalar» (bandeira; só neste teste, para voltar a
  ela e rever no resultado, tecla F). Ícones neutros; ligados, a estrela e a
  bandeira ficam cheias e com cor (dourada, laranja). O nome de cada um
  aparece num tooltip do Kumo, com a tecla e o texto do estado («Marcar
  para rever» / «Desmarcar a questão»). No ecrã tátil, 44 px. No
  corpo: azulejo da disciplina e o **relógio**: com tempo limite, contagem
  decrescente num arco SVG de 6/7 de círculo, aberto em baixo, que se esvazia
  da direita para a esquerda (vermelho nos últimos 10 % ou 5 min; com horas,
  o texto encolhe para caber);
  sem limite, só o tempo decorrido, sem anel. Tocar no relógio esconde-o
  (`settings.hideClock`, para todos os testes): fica «Mostrar tempo» (no
  telemóvel só o ícone), o tempo continua a contar e, escondido, o botão só
  fica vermelho nos últimos minutos. **Pausar** (`.clock-pause`, tecla P,
  tooltip): um botão redondo e pequeno no próprio relógio, no espaço aberto
  em baixo do anel (sem limite ou com o relógio escondido, ao lado). Só para
  o relógio e o tempo de cada questão: o relógio fica esbatido e diz «em
  pausa», o botão passa a «play», e tudo o resto continua igual (nada tapa a
  questão nem bloqueia teclas). Fica na sessão (`s.paused`), por isso
  continua em pausa depois de recarregar.
  Em baixo, a barra «5 / 20».
- **Linha do topo da questão** (`.q-topline`): número, etiquetas e ações
  lado a lado; quando a questão é estreita (`@container qwrap` até 40 rem:
  telemóvel, ou com as duas barras abertas) o número e as ações ficam na
  primeira linha e as etiquetas por baixo, com a largura toda.
- **Copiar a questão** (`copyButton` e `questionText` em `question.js`):
  «Copiar» no canto da linha do topo de cada questão, só ícone com tooltip
  (teste e resultado; no explorador, na fila de botões, com rótulo). Copia em texto simples o que está à vista:
  disciplina, origem, tópico, caso, análises, descrição da imagem, enunciado
  e opções com as letras desta ordem; depois de corrigida, também a escolha,
  a resposta certa, os porquês, a explicação, o raciocínio e a fonte. Antes
  de responder nunca leva a resposta.
- **Lista de questões** (`qrail` em `quiz.js`): em ecrãs com 1100 px ou mais,
  painel encostado à direita, de cima a baixo, igual à barra lateral à
  esquerda (ver acima). Recolhe-se até ficar só com os números (tecla M ou botão no
  topo; fica em `settings.qrail`, recolhido por defeito); o conteúdo e o
  rodapé do teste afastam-se dele (`--qside`). Expandido, cada linha tem
  número, início do enunciado (duas linhas), bandeira se assinalada,
  estrela se marcada e marca de estado (certa, errada, parcial, respondida,
  por responder), nunca só por cor; recolhido, o número (largura fixa; com
  três algarismos, letra mais pequena) com as marcas presas aos cantos por
  fora, como distintivos, sem tapar os algarismos: estado em baixo à
  direita, estrela em cima à direita, bandeira em cima à esquerda. O número e o círculo à volta ficam sempre na cor da barra: só a
  marca diz se está certa ou errada. A atual vai com o número no gradiente.
  Em baixo, só «Terminar teste»; quantas faltam e a dica dos atalhos (só
  com teclado) ficam ao centro do rodapé do teste (`foot-info`), entre
  «Anterior» e «Seguinte». Em ecrãs mais estreitos a mesma lista
  abre numa folha pelo botão do rodapé, do mesmo tamanho que «Anterior».
- **Questão** (`renderQuestion`): quatro partes, `q-top` (enunciado),
  `q-ctx` (imagem, caso, valores), `q-ans` (respostas) e `q-fb` (correção).
  Lê-se primeiro o contexto: o enunciado, em letra grande, fica logo antes
  das opções. A classe `layout-*` diz o que a questão tem: `stem` (só
  enunciado: coluna central; opções em duas colunas só quando todas têm até
  30 caracteres, e cada linha com a mesma altura), `case`, `labs`,
  `image`, `image-case` e `case-short` (caso com menos de 360 caracteres, sem
  análises nem imagem: fica por cima do enunciado, centrado como `stem`,
  porque ao lado deixava meio ecrã vazio). Na vertical: contexto, enunciado, respostas,
  correção. Na horizontal, quando a própria questão tem pelo menos 52 rem
  de largura (container query em `.q-wrap`, porque as barras laterais tiram
  espaço): contexto à esquerda, fixo ao descer e com deslocamento próprio;
  enunciado, respostas e correção à direita; as proporções mudam com o tipo.
  Mais estreito, empilha como na vertical.
- **Opções de escolha múltipla**: cada opção é um `div` com papel de rádio
  (ou caixa), e não um `<button>`, para o texto se poder selecionar; responde
  a clique, Espaço, Enter e às teclas A–E/1–5, e ignora o clique que termina
  uma seleção de texto. Cada uma tem um botão para a **riscar** (eliminar
  mentalmente; texto riscado e esbatido), só enquanto não está corrigida.
  Escolhida, a opção guarda o anel e o fundo da cor mesmo com o rato por
  cima. Um toque com o dedo não dá foco à opção (`mousedown`
  com `preventDefault` só quando o `pointerdown` foi de toque): o redesenho
  tirava a opção focada da página e o browser do telemóvel fazia saltar o
  ecrã. Com teclado, o foco volta à mesma opção depois do redesenho
  (`preventScroll`). Ao escolher, só a opção que mudou assenta com a animação
  (`just-picked`, comparando o estado antes e depois do redesenho).
- **Realce** (`js/components/highlight.js`): selecionar texto no enunciado,
  no caso, na tabela de valores, nas opções, nos porquês, na explicação ou
  no raciocínio **não muda nada** (o texto continua selecionado, para copiar
  com Ctrl+C ou o menu do telemóvel); ao lado da seleção aparece a barra
  `.hl-bar` com «Realçar» e «Copiar» (por cima no computador, por baixo no
  ecrã tátil, onde o menu do sistema fica por cima). «Realçar» (ou a tecla H)
  pinta a amarelo por trás (`mark.hl`); tocar num realce apaga-o (um clique
  que fecha uma seleção não apaga). As zonas têm `data-hl` com uma chave
  estável e os realces guardam-se como intervalos de caracteres, por isso
  sobrevivem a cada novo desenho.
- **Repor a questão** (tecla R, `resetQuestion` em `quiz.js`): deixa a
  questão como se ainda não lhe tivesse tocado neste teste: apaga a resposta,
  a correção, os riscos, os realces, a bandeira e o tempo; se a resposta já
  tinha contado (treino), tira essa tentativa (`store.removeLastAttempt`).
  A estrela fica. O aviso traz «Desfazer» (`toast(msg, { action, onAction })`).
- Sessão de teste: além das respostas, guarda `flags` (assinaladas),
  `strike` (opções riscadas) e `hl` (realces), só desse teste. O resultado
  mostra as assinaladas (filtro «Assinaladas») e os realces.
- **Correção** (`q-fb`): cartão com o veredito como cabeçalho (verde, vermelho
  ou âmbar, com ícone e texto), explicação, raciocínio recolhível e fonte em
  rodapé. Depois de responder, a página desce até o veredito ficar a um
  terço do ecrã.
- **Início e disciplina**: «Rever hoje» (início) e «Começar já» com «Pontos
  fracos» (disciplina) vão numa coluna própria (`.now-col`, `has-now` na
  grelha): na horizontal por baixo do progresso, à direita; na vertical logo
  a seguir ao progresso, antes das disciplinas e dos tópicos.
- **Progresso** (`progressPanel` em `blocks.js`): no início e na disciplina,
  um só cartão e no máximo três números. No início, em destaque, quantas
  questões o site tem (`headline`: azulejo `books`, «1949 questões no
  Véspera, em 5 disciplinas», sem os bancos importados), e certas, dias
  seguidos, testes feitos. Na disciplina, o anel (parte do banco respondida)
  e certas, para rever hoje, marcadas. Na horizontal fica na coluna da
  direita, no topo; na vertical fica antes do conteúdo.
- Início: o ano escolhe-se em cartões (`yearPicker`, grupo de rádio): número
  num azulejo da marca, nome do ano e o que tem; o escolhido fica com a
  lavagem e o anel da marca.
- Início: sem «teste aleatório» geral. As **predefinições** mostradas são só
  as das disciplinas do ano escolhido e dos semestres abertos (os semestres
  com disciplinas são pastas que se fecham). Um teste em curso aparece no
  cartão da disciplina, com o título e «X de N respondidas» ao lado de
  «Continuar teste»; só os testes sem disciplina têm faixa própria.
- Dentro do teste usa-se menos a cor da disciplina: o topo do enunciado, o
  topo da tabela de valores, as letras das opções, o painel da lista e o
  relógio sem limite são neutros. A cor fica no cabeçalho do teste, no
  cabeçalho do caso, na opção escolhida, no número da questão e no anel.
- Casos clínicos (`js/components/case.js`): doente, texto e **uma só tabela
  de valores** com tudo junto: o que se lê do texto com o índice de
  `js/components/clinical.js` (sinais vitais, avaliação à cabeceira,
  antropometria, análises escritas no texto) e as análises do campo `labs`,
  em grupos separados por uma linha discreta. Cada linha: ícone, sigla, valor,
  unidade e nota (ar ambiente, axilar, ortostatismo…). A coluna de
  referência tem só o intervalo, sem cores, ícones nem «alto/baixo» (a fonte
  fica no título da célula). Um botão que diz o que faz, «Mostrar
  referências» / «Esconder referências», mostra ou esconde a coluna (fica em
  `settings.caseRefs`; escondida por defeito). No telemóvel a tabela desliza na horizontal.
- Depois de responder, a altura da questão acompanha a mudança e a correção,
  as explicações e a referência entram por ordem com um desvanecer curto
  (`smoothRedraw` em `quiz.js`; nada com movimento reduzido).
- Construtor: por defeito o teste leva **todas** as questões que os filtros
  deixam (sem `n` no endereço; `cfg.all`); escolher um número menor fixa-o.
  O número de questões e o tempo limite também se escrevem à mão
  (`numberInput` em `ui.js`, dentro do `stepper`): teclado numérico no
  telemóvel, Enter ou sair confirma, Esc desfaz, setas sobem e descem,
  fora do intervalo fica no limite; no tempo, 0 ou vazio é «Sem limite» e o
  valor escrito fica exato (os botões andam de 5 em 5).
  As predefinições sem `n` também levam todas.
- **Filtros, Shift+clique** (`range` em `filters.js`): como num explorador
  de ficheiros, marca (ou desmarca, se a clicada estava marcada) tudo entre a
  última linha clicada sem Shift e esta, pela ordem à vista. Vale para as
  origens, as áreas, os formatos, os tópicos principais e os subtópicos de um
  mesmo tópico (todos os subtópicos marcados passam a ser o pai). Não se usa
  nas escolhas de uma só opção (estado, «Saiu em vários exames»).
- Construtor: só um «Começar» visível; a barra fixa em baixo some quando o
  botão do painel está no ecrã.
- Construtor, opções: um só **Modo**, em dois cartões (Treino: correção e
  explicação logo após cada resposta; Exame: correção só no fim). O modo
  decide a correção (`feedback` deriva dele) e nunca mexe no tempo. Ao lado
  do número de questões, no mesmo cartão, o **tempo limite**: passos de
  5 min, abaixo de 5 passa a «Sem limite» e ao voltar a ligar começa em 5;
  atalhos «Sem limite», 30, 45, 60 e 90 min; e o **ritmo** (tempo por
  questão) com atalhos de 1, 1,5, 2 e 2,5 min por questão, que calculam o
  tempo total arredondado a 5 min.
- **Partilhar um teste** (`js/share.js`): «Partilhar» no cabeçalho do teste,
  «Partilhar teste» no resultado e no construtor abrem a mesma folha, com a
  ligação para copiar ou enviar (`navigator.share`) e, a meio do teste,
  «Começar na questão N». A ligação leva o conjunto de questões (bits por
  prefixo, em base64url), a semente (mesma ordem das opções), o modo, o
  tempo e o título; não leva respostas. Os testes novos nascem com a ordem
  canónica (`canonicalOrder` em `engine.js`, usada por `pickIds`), por isso a
  ordem sai da semente; senão vai explícita (`o`). `#/partilha` mostra o
  teste e começa-o com a mesma semente; a sessão guarda `share` (a chave da
  ligação), e voltar a abrir a ligação oferece «Continuar teste» ou «Ver o
  meu resultado». Não mudar o formato da ligação sem continuar a ler o antigo.
- Um teste em curso pode ser descartado no próprio teste (cabeçalho e mapa de
  questões) e nas faixas «Teste em curso» da disciplina (`discardButton`).
- O modo escuro do sistema (não o do site) não pode trazer cores: o gerador do Kumo retira as
  variantes `dark:` das classes, e `-webkit-tap-highlight-color` está desligado
  (o realce azul do toque aparecia por baixo da cor da disciplina).
- **Tooltips**: sempre o do Kumo (`tooltip` em `kumo.js`), nunca o `title`
  nativo num controlo. Lado (`side`: `bottom`, `top`, `right`, `left`) e
  condição (`when`). Barra lateral: o botão de recolher (com a tecla), os
  itens só com a barra recolhida (à direita) e as disciplinas em preparação;
  lista de questões: o botão (tecla M), as linhas e «Terminar teste» só
  recolhida (à esquerda); no teste: ações do topo, relógio, riscar, copiar e
  «Saiu em N exames»; nas estatísticas, cada barra dos gráficos (por cima).
  Fecha ao clicar e se o controlo for desenhado de novo.
- **Números em células**: o progresso do início e da disciplina
  (`.prog-cells`) e o resultado (`.score-facts`) usam as mesmas células
  unidas por linhas finas, número grande e rótulo pequeno; no telemóvel o
  resultado fica em duas colunas.
- Ações destrutivas numa lista (Definições → «Apagar todo o progresso») são
  uma linha `danger` da própria lista, em vermelho e com confirmação, não um
  botão solto.
- Gráficos das estatísticas: as barras enchem com o gradiente do sítio,
  como as barras de progresso.
- Construtor: por baixo de «Começar», «Partilhar teste» e «Descarregar PDF» lado a
  lado e «Guardar predefinição» numa linha própria, sem rótulos partidos.
- Foco: só se move o foco por código quando a pessoa usa o teclado
  (`focusIfKeyboard`), para o Safari não desenhar anéis depois de um clique.
- Desfoque (vidro) só nas barras fixas (separadores, rodapé do teste).
- Alvos de toque de pelo menos 44 px (`app.css` alarga os do Kumo em ecrãs
  tácteis); estado nunca só por cor.
- Sem números inventados: todas as estatísticas vêm das respostas reais.
- Definições, «Atualizar e reiniciar»: «Recarregar» volta a pedir ao servidor
  (sem cache) os ficheiros que a página carregou e recarrega, sem tocar no
  progresso; «Apagar tudo» (com confirmação) corre `store.wipeEverything()`,
  que apaga só as chaves do site (`vq2.*` e as antigas `mq_*`; no github.io
  o localStorage é partilhado com outros projetos), e recarrega.
- O teste guarda o tempo de cada questão (`session.times`); o resultado mostra
  o tempo médio por resposta (sem gráfico).

## Sem ligação

`sw.js` guarda uma cópia de cada ficheiro do site que o browser pede, sempre
com **rede primeiro** (com ligação o site é exatamente o publicado; nunca
fica uma versão antiga presa). Se a rede falha ou demora mais de 4 s, usa a
cópia. Ao instalar, guarda a página, os estilos, os ícones e os módulos que
`index.html` lista (lidos da própria página); depois do arranque, quando o
browser está livre, `main.js` pede os ecrãs (`js/views/`), para abrirem sem
rede. As disciplinas ficam guardadas quando se abrem (o início já as
descarrega em segundo plano); Definições → «Sem ligação» → «Guardar tudo»
descarrega todas, com as imagens. «Recarregar» e «Apagar tudo» apagam a
cópia. Só regista em `https:` e em `localhost`. Ao mudar a estratégia, mudar
o nome da cache (`CACHE`) para a antiga ser apagada.

## Descarregar em PDF

O botão é para **descarregar o PDF**, não para imprimir: nunca lhe chamar
«Imprimir» na interface. «Descarregar PDF» (ícone `file-pdf`) no construtor
e no resultado abre a folha «Descarregar PDF» (botão «Descarregar»), que diz
para escolher «Guardar como PDF» no diálogo do browser: é a única forma de um
site estático sem bibliotecas dar o PDF com este aspeto. A folha tem
três escolhas (só as questões; com as soluções no fim; com a correção depois
de cada questão; o resultado abre na última). `printTest` monta
`#print-root` no `body`, espera pelas imagens e chama `window.print()`; o CSS
de `@media print` (fim de `app.css`) esconde tudo o resto e imprime sempre em
preto sobre branco. As opções saem com as letras do teste (a semente).
A folha usa a página com nome `pr` (`@page pr`, A4, sem margens), para o
browser não imprimir o título, o endereço, as páginas e a data; o Firefox só
olha para a página por defeito, por isso `printTest` junta também, só
enquanto imprime, `<style id="print-page">@page { margin: 0 }`. As margens
vêm da tabela `.pr-frame`, cujo `thead` e `tfoot` vazios se repetem em cada
página. As soluções vão numa segunda `.pr-frame` (`pr-break`, começa noutra
página): dentro de uma célula de tabela o Firefox não muda de página. Durante
a impressão, `document.title` passa a ser o nome do teste (é o nome do PDF).
As soluções vão numa página à parte, numeradas, em três colunas.

## Velocidade

- **O início não descarrega questões**: usa só o catálogo (`count`) e as
  taxonomias (`loadLite` em `data.js`). O progresso conta as tentativas pelo
  prefixo do ID (`liteProgress`, `wrongIdsFor` em `engine.js`); as
  predefinições carregam a disciplina só ao carregar em «Iniciar». Depois de
  desenhar, descarrega em segundo plano as disciplinas à vista (`prefetch`,
  nunca com «Poupar dados»).
- **O catálogo** (`subjects.json`) pede-se uma só vez, mesmo com vários
  pedidos ao mesmo tempo, e começa a chegar enquanto os ícones carregam.
- **Testes grandes**: a lista lateral só refaz as linhas que mudaram
  (assinatura por linha em `drawRail`) e não se desenha em ecrãs estreitos;
  `setAccent` só pinta quando a cor muda; os testes guardados ficam em
  memória em `store.js` (o separador que grava noutro invalida a cópia pelo
  evento `storage`; `getSession` devolve uma cópia). Com 800 questões,
  responder passou de ~100 ms para ~20 ms.
- **Filtros**: as contagens de cada valor usam o conjunto filtrado pelas
  outras facetas, calculado uma vez por desenho (`without` em `filters.js`).
- **Teste**: grava ao esconder a página (além de a cada 5 s e a cada resposta).
- **Página da disciplina**: se as questões ainda não estão carregadas, a capa
  aparece logo (só precisa do catálogo) e o resto entra quando chegam.
- **`modulepreload`**: `index.html` lista todos os módulos que `js/main.js`
  importa, direta ou indiretamente, para o browser os pedir em paralelo. Ao
  acrescentar um `import` estático a esse grupo, acrescentar a linha; o
  validador avisa (erro) se faltar alguma. As vistas (`js/views/`) carregam-se
  por rota e não entram na lista.
- **Voltar**: cada entrada do histórico guarda a posição da página (`vk` em
  `history.state`); «Voltar» devolve-a. Quem usar `history.replaceState` deve
  manter o estado: `{ ...history.state, … }`.
- **Erros**: uma página que não existe (disciplina, teste ou resultado
  apagado) lança `notFound(mensagem)` (de `ui.js`), que mostra «Ir para o
  início» e não suja a consola. Os outros erros mostram «Tentar de novo».
- Cuidado com `Element.append(null)`: escreve «null» na página. `h()` ignora
  `null`, o `append` nativo não.

## Convenções de trabalho

- Não introduzir build, bundlers, `npm` em runtime, frameworks ou CDNs.
- JSON indentado a 2 espaços, UTF-8 sem BOM, acentos literais.
- Depois de mexer em JavaScript, abrir o site com um servidor local
  (`python3 -m http.server`) e confirmar que não há erros na consola.
