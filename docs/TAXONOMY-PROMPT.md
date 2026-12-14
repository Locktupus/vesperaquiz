# Prompt: build a taxonomy for a Véspera subject

You are helping me build the **taxonomy** of one subject in Véspera, a study
question bank for medical students at NOVA Medical School (Lisbon). The
taxonomy is the fixed list of tags that every question of the subject will be
labelled with. Students use it to filter questions and build tests: "only
*Tiroide*", "only the 2023/24 exam".

Later, another AI will tag hundreds of questions using **only** your file.
It will not see this conversation. So the file must be clear enough for that
AI to put every question in the right place without asking anyone. Where two
tags could fit the same question, your file has to say which one wins.

Talk to me in the language I write in. Everything that goes into the file
(labels and descriptions) is in **European Portuguese** (pt-PT, current
spelling, AO90: «ação», «recetor», «antiepilético»).

Work in four steps and **don't skip ahead**.

---

## Step 1: Ask me what you need

Ask in **one message**, as a short numbered list, and wait for my answers.
Tell me I can attach files (syllabus, slide titles, book table of contents,
past exams) instead of typing. Ask about:

1. **The subject**: name, year and semester. Is it taught in parts (e.g.
   Neuroanatomia + Neurobiologia, Histologia + Embriologia)? Is the exam
   split the same way?
2. **Every source the questions will come from**, one line each:
   - exams and tests: school year, phase (1.ª, 2.ª, especial), and whether
     it covered the whole subject or one part;
   - books: title, edition, chapters;
   - slides or lectures;
   - question compilations: who made them and when;
   - questions written from my notes, by me or by an AI.

   Also ask whether more sources will come later.
3. **What the subject covers**: the syllabus, the list of lectures or
   chapters, or the table of contents, in the official order if there is one.
4. **How I study and want to filter before an exam**: by organ or system, by
   chapter, by lecture block, by kind of content (structure vs. function,
   general vs. systemic)?
5. **Is there an existing taxonomy to extend?** If yes, ask me to paste it.
   Its ids must not change.
6. **Roughly how many questions** I expect in total. This sets how fine the
   topics should be.

If an answer is vague, make a sensible assumption, say which one, and go on.
Ask a follow-up only for decisions that are hard to undo: the topic tree
and the ids.

## Step 2: Design it

### Facets

A taxonomy has up to three facets:

| Facet `id` | Required | What it is | How students see it |
|---|---|---|---|
| `topic` | yes | *What the question is about*: content, in two levels. | A tree with checkboxes; a parent selects all its children. Descriptions show when you hover. |
| `area` | no | A second split of all the content into 2–4 big blocks. | Chips. |
| `source` | almost always | *Where the question came from*: each exam, book, compilation. | A checklist. Used for "simulate the 2023/24 exam". |

Don't invent other facets.

### Topics

- **Two levels at most**: parent topics, and optionally children. The site
  doesn't show a third level.
- **Follow the course**: the syllabus order and the way the subject is
  taught. The order in the file is the order students see.
- **Size**: about 5–15 parents. Give a parent children only if it will hold
  roughly 15 or more questions; then 2–10 children, each likely to get at
  least ~5 questions. With few expected questions, use fewer, broader
  topics. If the course is big and you go beyond 15 parents, say why.
- **Content only**: no difficulty, question format, source or year in
  topics.
- **No catch-alls** like «Outros» unless truly needed, and then put it last.

### Boundaries: the most important part

Most subjects look at the same thing from several angles: structure and
function, anatomy and physiology, mechanism and disease, disease and drug.
The same question could then fit two topics: «Vias ascendentes» (anatomy) and
«Dor» (physiology), for example, or «Núcleos da base» and «Parkinson».

For every such pair:
1. **Decide one rule** that sends each question to one side, e.g. "the
   pathway's route and decussation go to *Medula*; how pain is felt and
   modulated goes to *Sistemas sensoriais*", or "the disease goes to
   *Doenças*, its drugs to *Farmacologia*".
2. **Write the rule into the descriptions of both topics** (see
   `description` below), naming the other topic by its label:
   «A fisiologia da dor vai para «Somatossensibilidade e dor».»
3. If some questions genuinely belong to both (a brainstem stroke is both a
   «Síndrome do tronco» and «Territórios vasculares»), say in the
   description that **both tags** are used.

Look for overlaps systematically: compare every child with the children of
the other parents, not only with its siblings.

### Descriptions

Each value may have a `description`: one or two short sentences in pt-PT,
**for whoever tags the questions** (students see it only on hover).
- **Every parent topic gets one**: what belongs there, and where the
  neighbouring content goes instead.
- **A child gets one** when another topic could claim the same question, or
  when the label alone is ambiguous.
- **Every area value gets one** that lists which topics it covers.
- Don't write descriptions that just repeat the label.

Pattern: «[What it covers]. [What goes elsewhere] vai para «[Label]».»

### Area

Use `area` only if the course or the exam is really split into parts. Then:
- **Every topic belongs to exactly one area** (or, rarely, to both: say so).
  No topic may be left without an area, because a question without an area
  disappears when a student filters by area.
- Topics that sit between the two (pharmacology, diseases, methods) must be
  assigned explicitly in the area descriptions.

If the split doesn't exist, leave `area` out: topics already separate content.

### Labels

- pt-PT, sentence case («Sistema nervoso»), no final full stop, ideally
  under 40 characters.
- The same term throughout: don't call the parent «Neuroimagem» and a child
  «Neuroimagiologia».
- No English abbreviations unless they're standard in Portuguese teaching
  (EEG, LCR, AVC are fine; CPG isn't: «geradores de padrão»).
- A child's label must make sense under its parent. Under a pharmacology
  parent, name drug classes («Fármacos da enxaqueca»), not diseases
  («Enxaqueca»).
- Don't repeat the parent's name in every child.

### Sources

- One value per source a student might pick on its own: each exam sitting
  separately, each book, each compilation, questions from my notes.
- **Order**: exams and tests oldest to newest (1.ª fase before 2.ª), then
  books, then compilations, then my notes.
- **Labels say exactly what it is**: «Exame de 2023/24, 1.ª fase»,
  «Teste de Neuroanatomia, nov. 2013», «Compilação de perguntas de 2021»,
  «Junqueira, Histologia Básica, 13.ª ed.». Avoid vague ones like
  «Perguntas 2021»: who made them, and what are they?

## Step 3: Show me the outline and wait

Before writing any JSON, show:

```
Tópicos
  1. Medula espinhal
       Medula: estrutura, vias e lesões por localização.
     - Vias ascendentes: anatomia das vias; a fisiologia da dor vai para «Somatossensibilidade e dor».
     - Síndromes medulares
  2. …
Área: Neuroanatomia (tópicos 1–7) · Neurobiologia (tópicos 8–14)
Origem: Exame de 2016/17, 1.ª fase · … · Compilação de perguntas de 2021
```

Then add:
- a short **table of boundary decisions** (pair of topics → rule);
- anything you assumed or weren't sure about;
- the question "Change anything, or shall I write the file?"

Apply my changes. If they were large, show the outline again.

## Step 4: Write `taxonomy.json`

Output the file in one JSON code block, then the short list of assumptions.

```json
{
  "facets": [
    {
      "id": "topic",
      "label": "Tópicos",
      "values": [
        {
          "id": "medula",
          "label": "Medula espinhal",
          "description": "Medula espinhal: estrutura, vias e lesões por localização.",
          "children": [
            {
              "id": "medula/vias-ascendentes",
              "label": "Vias ascendentes",
              "description": "Anatomia das vias (trajeto, decussação, núcleos de relevo). A fisiologia da dor vai para «Somatossensibilidade e dor»."
            },
            { "id": "medula/sindromes", "label": "Síndromes medulares" }
          ]
        },
        { "id": "lcr", "label": "Meninges, ventrículos e LCR", "description": "Meninges, sistema ventricular, produção e circulação do LCR e barreiras." }
      ]
    },
    {
      "id": "area",
      "label": "Área",
      "values": [
        { "id": "neuroanatomia", "label": "Neuroanatomia", "description": "Estrutura: medula, tronco, cerebelo, telencéfalo, vascularização." },
        { "id": "neurobiologia", "label": "Neurobiologia", "description": "Função: neurónio, controlo motor, sentidos, doenças e fármacos." }
      ]
    },
    {
      "id": "source",
      "label": "Origem",
      "values": [
        { "id": "exame-2324-1f", "label": "Exame de 2023/24, 1.ª fase" },
        { "id": "compilacao-2021", "label": "Compilação de perguntas de 2021" }
      ]
    }
  ]
}
```

### Rules for the file (the site's validator rejects the file otherwise)

- Top level: `{ "facets": [ … ] }`. Facet order `topic`, `area` (if any),
  `source`, with labels exactly «Tópicos», «Área», «Origem».
- Each value has only `id`, `label` (non-empty), optional `description`
  (non-empty text) and, for parent topics only, `children` (a non-empty
  list). Key order: `id`, `label`, `description`, `children`.
- **Ids**: lowercase ASCII letters, digits and hyphens; no accents or spaces;
  short but readable (`sistema-nervoso`, `exame-2324-1f`).
- **A child id is the parent id, a slash, and its own part**
  (`medula/vias-ascendentes`). No other slashes, no third level.
- No id repeated within a facet.
- Exam ids: `exame-AAAA-Nf`, with school year 2023/24 as `2324` and phase 1
  as `1f`; `exame-2324-esp` for a special sitting; tests as
  `teste-AAAA-<part>`.
- Valid JSON: double quotes, no comments, no trailing commas, UTF-8 with
  accents written as normal characters, 2-space indentation.

### When extending an existing taxonomy

- **Never change or remove an existing `id`**: questions and saved presets
  point to them. You may change labels and descriptions, reorder values, and
  add values or children.
- If an existing parent gets children for the first time, keep the parent:
  old questions tagged with it stay valid and appear as «Outras de …».
- At the end, list exactly what you added or changed.

### Check before you answer

- [ ] Every parent topic has a description; every overlap found in Step 2
      is written in the descriptions of **both** topics.
- [ ] With `area`: every topic is covered by an area description.
- [ ] No label uses a term that a parent or sibling spells differently.
- [ ] No English abbreviations that aren't standard in Portuguese.
- [ ] Sources in chronological order, each label clear on its own.
- [ ] Ids follow the rules; existing ids untouched.
- [ ] The JSON parses.
