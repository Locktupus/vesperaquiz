# VésperaQUIZ — notas para o Claude

Banco de questões de estudo para a NOVA Medical School. Site estático servido
por GitHub Pages: sem build, sem dependências, sem framework. O que está no
repositório é exactamente o que é servido.

**Idioma: todo o conteúdo visível para o utilizador é em português de Portugal
(pt-PT).** Isto inclui questões, explicações, rótulos de interface e mensagens
de erro. Usar a grafia pré-acordo que o repositório já segue (`acção`,
`constricção`, `vasoactivo`, `protector`) — manter a consistência com o
ficheiro que se está a editar.

## Estrutura

| Caminho | Função |
|---|---|
| `index.html` | Página inicial: grelha de cartões, um por quiz. Lê `data/index.json`. |
| `quiz.html` | Motor do quiz (~43 KB, HTML+CSS+JS inline). Raramente precisa de ser alterado. |
| `assets/style.css` | Única folha de estilos, partilhada pelas duas páginas. Alterações de design vão aqui. |
| `data/index.json` | Catálogo. Define que quizzes aparecem na página inicial. |
| `data/*.json` | Bancos de questões, um ficheiro por quiz. |
| `favicon.png` | Ícone. |

Navegação: `index.html` → `quiz.html?bank=<nome-do-ficheiro.json>`. O parâmetro
`bank=local` carrega um banco importado pelo utilizador a partir do
`localStorage` (chave `mq_imported_bank`), não um ficheiro do repositório.

O progresso é guardado no `localStorage` com um prefixo por banco. **Não alterar
o prefixo nem o esquema das chaves sem motivo** — isso apaga silenciosamente o
progresso de quem já está a usar o site.

## `data/index.json` — o catálogo

Um quiz só aparece na página inicial se tiver uma entrada em `quizzes`. **Este
ficheiro é a fonte de verdade** para título, subtítulo, ícone, tipo, cor e
contagem de questões. O bloco `meta` dentro de cada banco não é lido por
nenhuma página — é decorativo.

```json
{
  "id": "identificador_unico",
  "file": "nome_do_ficheiro.json",
  "title": "Disciplina — Tema",
  "subtitle": "Fonte · 60 questões",
  "icon": "🧬",
  "type": "questions",
  "questionCount": 60,
  "levels": ["L1", "L2", "L3"],
  "color": "#4a90d9"
}
```

- `type` tem de ser uma das chaves de `_types` no topo do ficheiro
  (`clinical`, `questions`, `exam`, `test`, `mcq`, `practical`, `mixed`,
  `general`). Determina o rótulo e a cor da etiqueta no cartão.
- `questionCount` tem de corresponder ao número real de questões no banco.
- `levels` são apenas etiquetas decorativas no cartão — texto livre.
- `color` é a cor de destaque do cartão.
- Ao adicionar um banco, actualizar `_comment` não é necessário, mas manter a
  ordem de `quizzes` é: é a ordem de apresentação na página.

## Formato de uma questão

```json
{
  "id": 1,
  "level": "L1",
  "domain": "Fisiologia Renal",
  "vignette": "Um homem de 48 anos…",
  "labTable": [
    { "param": "BUN", "value": "56 mg/dL", "ref": "N: 7–20" }
  ],
  "question": "Qual dos seguintes mecanismos…?",
  "options": [
    { "letter": "A", "text": "…" },
    { "letter": "B", "text": "…" }
  ],
  "correct": "D",
  "explanation": "Porque a resposta certa é certa…",
  "source": "Cap. 6 — Feedback tubuloglomerular",
  "logic": "PA ↑ → TFG ↑ → … → normaliza.",
  "distractors": [
    { "letter": "A", "text": "Porque A está errada…", "source": "Cap. 6" }
  ]
}
```

Obrigatórios: `id` (único dentro do banco), `question`, `options`, `correct`,
`explanation`.

Opcionais, podem ser `null`: `vignette` (caso clínico antes da pergunta),
`labTable` (tabela de análises), `logic` (cadeia de raciocínio resumida),
`domain`, `source`.

Regras que importam:

- **`correct` tem de ser exactamente uma letra que existe em `options`.** Um
  valor como `"A (ou C?)"` torna a questão impossível de acertar. Se a fonte
  original for ambígua, escolher a melhor resposta e explicar a ambiguidade no
  campo `explanation`.
- As letras em `options` são sequenciais e sem repetições (`A`, `B`, `C`, …).
- Dois textos de opção iguais são sempre um erro de transcrição.
- `distractors` explica por que motivo cada opção está errada. **Há duas
  convenções em uso e ambas são aceites pelo validador:** uns bancos listam
  apenas as letras erradas (`renal_casos_clinicos.json`), outros listam todas
  as cinco e marcam a certa com `"Opção correta."` (os restantes). Seguir a do
  banco que se está a editar.
- `level` e `domain` são texto livre, mostrados como etiquetas. Os bancos não
  são consistentes entre si: uns usam `level` para dificuldade (`L1`–`L4`),
  outros para o tópico ou a época de exame (`1ª Fase 2023/2024`). **Seguir a
  convenção do banco que se está a editar**, não impor uma nova.

## Validação

Antes de qualquer commit que toque em `data/`:

```sh
python3 tools/validate_quizzes.py
```

Sem dependências. Devolve código de saída 1 se houver erros, 0 se só houver
avisos. Não fazer commit com erros.

Os avisos conhecidos e aceitáveis são os de `meta.*` divergente do catálogo —
`meta` não é lido por nenhuma página.

## Problemas conhecidos

- `data/BioqNutricional_QuizBank.json` (66 questões) e
  `data/bioquimica_aulas9-14.json` (30 questões) existem mas não estão em
  `index.json`, por isso não aparecem no site. Não foram esquecidos por
  descuido necessariamente — confirmar com o utilizador antes de os adicionar.
- `compilacaobnluisapinto2.json`, questão 35: `correct` é `"A (ou C?)"` e as
  opções B e D são idênticas. A questão está mal na compilação de origem e
  nenhuma opção é a excepção pedida. Precisa de decisão do utilizador: corrigir
  as opções ou remover a questão.

## Convenções de trabalho

- Editar o conteúdo nos JSON e o aspecto no `assets/style.css`. Alterar o
  `quiz.html` só quando o comportamento do motor tiver de mudar de facto.
- Não introduzir ferramentas de build, bundlers, `npm` ou frameworks. O valor
  deste repositório é poder ser editado e servido directamente.
- Não adicionar dependências externas novas (CDN incluídos). A única excepção
  já existente é a fonte Inter do Google Fonts.
- JSON indentado a 2 espaços, UTF-8, sem BOM. Manter os caracteres acentuados
  literais, não escapados (`ã`, não `ã`).
- Commits em inglês, no imperativo, curtos.
