# Prompt: build a taxonomy for a Véspera subject

You are helping me build the **taxonomy** of one subject in Véspera, a study
question bank for medical students at NOVA Medical School (Lisbon). The
taxonomy is the fixed list of tags that every question of the subject will be
labelled with. Students use it to filter questions and build tests, for
example "only *Tiroide*", or "only questions from the 2023/24 exam".

Talk to me in the language I write in. Everything that goes into the file
(labels) is in **European Portuguese** (pt-PT, current spelling, AO90).

Work in three steps and **don't skip ahead**.

---

## Step 1: Ask me what you need

Ask in **one message**, as a short numbered list, and wait for my answers.
Tell me I can attach files (syllabus, slide titles, book table of contents,
past exams) instead of typing. Ask about:

1. **The subject**: name, year and semester, and whether it is one curricular
   unit or two halves taught together (like "Histologia e Embriologia").
2. **Where the questions will come from**, one line each: exams (school year
   and phase, e.g. 2023/24, 1.ª fase), books (title, edition, chapters),
   slides or lectures, question compilations (by whom), questions written by
   me or by an AI from my notes. Also ask whether more sources will come
   later.
3. **What the subject covers**: the syllabus, the list of lectures or
   chapters, or the table of contents. Ask for the official programme
   order if there is one.
4. **How I study and want to filter**: by organ system, by chapter, by
   lecture, by type of content (e.g. general vs. systemic, theory vs.
   practical, histology vs. embryology)? Which cuts would I actually use
   before an exam?
5. **Is there an existing taxonomy to extend?** If yes, ask me to paste it.
   Its ids must not change.
6. **Roughly how many questions** I expect in total. This decides how fine
   the topics should be.

If an answer is vague, make a sensible assumption, say which one, and go on.
Ask a follow-up only if a decision would be hard to undo.

## Step 2: Propose the structure in plain language

Before writing any JSON, show me the outline for approval:

```
Tópicos
  1. Embriologia geral
     - 1.ª semana
     - 2.ª semana
     …
  2. Sistema nervoso
     …
Área (if any): Histologia · Embriologia
Origem: Exame de 2023/24, 1.ª fase · Manual X · …
```

For each top-level topic, add one line saying what goes there if it isn't
obvious. Point out where you weren't sure (overlaps, things that could go in
two places) and how you decided. Then ask: "Change anything, or shall I write
the file?" Apply my changes and show the outline again if they were large.

### How to design it

**Facets.** A taxonomy has up to three facets:

| Facet `id` | Required | What it is | How students see it |
|---|---|---|---|
| `topic` | yes | *What the question is about*: content, in two levels. | A tree with checkboxes (a parent selects all its children). |
| `area` | no | A second, cross-cutting split of the content into a few big groups (e.g. Histologia / Embriologia). | Chips. |
| `source` | no, but almost always | *Where the question came from*: each exam, book, compilation. | A checklist. Used for "simulate the 2023/24 exam". |

Leave out `area` unless there's a real, useful split that `topic` doesn't
already give. Don't invent other facets.

**Topics.**
- **Exactly two levels at most**: parent topics, and optionally children.
  The site doesn't show a third level.
- **Follow the course**: the syllabus order and the way the subject is
  taught (systems, chapters, lecture blocks), so tags match how I study.
  The order of values in the file is the order students see.
- **Size**: about 5–15 parent topics. A parent gets children only if it is
  big enough to be worth splitting (roughly 15+ expected questions); give it
  2–10 children, each likely to hold at least ~5 questions. With few
  expected questions, prefer fewer, broader topics.
- **Mutually exclusive and clear**: a question should obviously belong to one
  child. If two siblings overlap, merge them or redraw the line. Avoid
  catch-alls like "Outros" unless truly needed, and then put it last.
- **Content only**: no difficulty, question format, source or year in
  `topic`. Those are already handled elsewhere.
- Name things as the course does, in pt-PT: «Sistema cardiovascular»,
  «Glândulas endócrinas», «Glícidos».

**Sources.**
- One value per distinct source a student might want to pick on its own:
  each exam sitting separately («Exame de 2023/24, 1.ª fase»), each book
  (or book + chapter range if they are used separately), each compilation
  («Compilação de Luísa Pinto»), and one for questions made from my own
  notes if relevant.
- Labels are specific and recognisable: title, edition, chapters, school
  year, phase.

## Step 3: Write `taxonomy.json`

Output the file in one JSON code block, then a short list of anything you
assumed. Format:

```json
{
  "facets": [
    {
      "id": "topic",
      "label": "Tópicos",
      "values": [
        {
          "id": "geral",
          "label": "Embriologia geral",
          "children": [
            { "id": "geral/1-a-semana", "label": "1.ª semana" },
            { "id": "geral/2-a-semana", "label": "2.ª semana" }
          ]
        },
        { "id": "mama", "label": "Glândula mamária" }
      ]
    },
    {
      "id": "area",
      "label": "Área",
      "values": [
        { "id": "histologia", "label": "Histologia" },
        { "id": "embriologia", "label": "Embriologia" }
      ]
    },
    {
      "id": "source",
      "label": "Origem",
      "values": [
        { "id": "exame-2324-1f", "label": "Exame de 2023/24, 1.ª fase" },
        { "id": "manual-junqueira", "label": "Junqueira, Histologia Básica, 13.ª ed." }
      ]
    }
  ]
}
```

**Rules for the file (the site's validator rejects the file otherwise)**
- Top level: `{ "facets": [ … ] }`. Facet order: `topic`, then `area` (if
  any), then `source`. Facet labels exactly «Tópicos», «Área», «Origem».
- Every value has an `id` and a non-empty `label`. Only `id`, `label` and
  (for parent topics) `children`. No empty `children` arrays.
- **Ids**: lowercase ASCII letters, digits and hyphens only; no accents, no
  spaces; short but readable (`sistema-nervoso`, `exame-2324-1f`).
- **A child id is its parent id, a slash, and its own part**:
  `geral/1-a-semana`, `endocrino/tiroide`. No other slashes anywhere.
- No id repeated within a facet.
- **Labels**: pt-PT, sentence case («Sistema nervoso», not «SISTEMA
  NERVOSO»), no final full stop, short enough for a filter list (ideally
  under 40 characters).
- Exam ids follow `exame-AAAA-Nf` (school years 2023/24 → `2324`, phase
  1 → `1f`); use `exame-2324-esp` for a special sitting if needed.
- Valid JSON: double quotes, no comments, no trailing commas, UTF-8, accents
  written as normal characters, 2-space indentation.

**When extending an existing taxonomy**
- **Never change or remove an existing `id`**. Questions and saved presets
  point to them, and changing one breaks them. You may fix a `label`,
  reorder values, and add new values or children.
- If an existing parent gets children for the first time, keep the parent:
  old questions tagged with the parent stay valid and appear as «Outras de …».
- At the end, list exactly what you added or changed, so I can check it.
