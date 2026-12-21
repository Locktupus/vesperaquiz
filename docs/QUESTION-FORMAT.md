# Writing question files for Véspera

This is the specification for an AI (or a person) that turns study material
into a question file for **Véspera**, a study question bank for medical
students at NOVA Medical School (Lisbon). Read all of it before writing
anything. A file that breaks any **must** rule is rejected by the validator.

---

## 1. What your file becomes

- Your output is one **shard**: a JSON file saved as
  `data/<subject>/<name>.json` in a static website (GitHub Pages, no server).
- The maintainer lists it in `data/subjects.json` and runs
  `python3 tools/validate_quizzes.py`. Any error blocks publication.
- Students never see files. They see **subjects**, and inside a subject they
  filter questions by **tags** (topic, area, source) and build tests from
  them. Tags are therefore how your questions are found. A wrong tag hides
  a question, and an invented tag makes the file fail.
- The site:
  - shuffles the options of multiple choice and shows them with letters
    A, B, C…;
  - shuffles `order` items and builds the word bank for `cloze`;
  - grades `open` answers tolerantly, but never accepts a near-miss that
    is listed in `reject`;
  - reads vital signs and lab values written in the clinical case text and
    shows them in a table;
  - shows `why` beside each wrong option, then `explanation`, `reasoning`
    and `ref` after the student answers;
  - shows a figure (`image`) beside the question, which students can tap
    to enlarge; you crop it from the source and embed it in the file (§9);
  - lets students highlight and strike out text, and saves their progress
    **by question `id`**.
- Each student's progress is stored in their browser under the question
  `id`, forever. An `id` is permanent: never reuse one, never renumber.

## 2. What you will be given

| Input | Use |
|---|---|
| `taxonomy.json` of the subject (separate file) | The **only** tags you may use. |
| The subject **prefix** (2–4 lowercase letters, e.g. `fi`) | Start of every `id`. |
| The **first free id number** (e.g. `fi-0023`) | Number your questions from here, upwards. |
| Source material (PDF, notes, exam) | The only basis for content. |
| Optionally: how many questions, which formats, which file title | Follow it. |

If the first free number is missing, ask for it. Never guess an id.

## 3. Output contract

Produce **one JSON document** and nothing inside it except data.

**As few files as possible: one file per source.** A whole exam is one
file (`exame-2526-1f`, every question of it, in the exam's order), a book
chapter is one file, a set of notes is one file. Don't split a source into
parts, batches or one file per topic, even when it is long: if you run out of
room in one answer, continue the **same** file in the next answer (same
`title`, ids carrying on from where you stopped) and say «continua» at the
end, so the parts can be joined into one file. Only material from different
sources (two exams, an exam and a chapter) goes into separate files, one each.
Merging all sources into one big file is also wrong: each source keeps its own
file.

**File name.** Hand the JSON over as a file named so the maintainer knows
what it is without opening it:
`<subject id>_<source>_<first id>-<last number>.json`, all lowercase, with
only letters, digits, hyphens and underscores (no spaces, no accents).

- `<source>` is the `source` tag of the material when there is one
  (`exame-2526-1f`), or else a short slug of it (`robbins-cap3`,
  `apontamentos-inflamacao`).
- Example: `anatomia-patologica-1_exame-2526-1f_apa-0001-0034.json`.
- If you can't create files, write the name on the line just above the JSON.

```json
{
  "title": "Fisiologia renal, casos clínicos (Costanzo, cap. 6)",
  "questions": [ { "...": "..." } ]
}
```

**Must**
- Top level is an object with exactly two keys: `title` (a short pt-PT
  description of the file, for maintainers) and `questions` (an array).
- Valid JSON (RFC 8259): double quotes, no comments, no trailing commas,
  no `NaN`, no `undefined`.
- UTF-8 without BOM. Accents and symbols written literally (`ç`, `º`, `₂`,
  `⁺`, `→`), not as `ç` escapes.
- 2-space indentation.

**Should**
- Keep this key order in every question, so files diff cleanly: `id`,
  `type`, `tags`, `case`, `labs`, `image`, `prompt`, then the type's own
  fields (`choices`/`shuffle`, `sentences`/`decoys`, `answers`/`reject`,
  `items`), then `explanation`, `reasoning`, `ref`.
- Leave out optional keys you don't use. Don't write `"case": ""` or
  `"labs": []`.

If you need to say anything else (missing tags, doubts about the source,
questions you skipped), put it **outside** the JSON, in a short note after
it (see §11). Never invent fields to carry notes.

## 4. Tags and the taxonomy

`taxonomy.json` looks like this:

```json
{
  "facets": [
    { "id": "topic", "label": "Tópicos", "values": [
      { "id": "endocrino", "label": "Endócrino", "description": "Glândulas endócrinas. A regulação hormonal da glicemia vai para «Pâncreas endócrino».", "children": [
        { "id": "endocrino/tiroide", "label": "Tiroide" }
      ] }
    ] },
    { "id": "area", "label": "Área", "values": [ { "id": "histologia", "label": "Histologia" } ] },
    { "id": "source", "label": "Origem", "values": [ { "id": "exame-2324-1f", "label": "Exame 2023/24, 1.ª fase" } ] }
  ]
}
```

In a question:

```json
"tags": { "topic": ["endocrino/tiroide"], "area": ["histologia"], "source": ["exame-2324-1f"] }
```

Values may have a `description` (pt-PT). It says what belongs in that tag
and, where two tags could fit, which one wins: «A fisiologia da dor vai para
«Somatossensibilidade e dor».» **Read every description before tagging and
follow them**: they are the subject's tagging rules. When a description says
a question takes both tags, use both.

**Must**
- Use only `id` values that exist in the facet they belong to. Copy them
  character for character.
- Every question has at least one `topic`.
- Every facet you include is a **non-empty array** of strings, even with a
  single value.
- Use only facets that exist in the taxonomy (usually `topic`, `area`,
  `source`). A subject may have no `area` facet: then omit `area`.
- If the taxonomy has `area`, **every question gets one**, chosen by the
  area descriptions: a question without an area disappears when students
  filter by area.

**Should**
- Use the **most specific** topic that fits (`endocrino/tiroide`, not
  `endocrino`). A child id already implies its parent for filtering.
- Use one or two topics. Use more only when the question truly integrates
  several, never as a scattershot.
- Always set `source` when the taxonomy has a value matching your material.

**When a tag is missing**
Do not create it and do not use a near match that is wrong. Tag the
question with the closest correct parent that exists. Then list the missing
value in the note after the JSON, with a proposed `id` (lowercase, ASCII,
hyphens, children prefixed by the parent id plus `/`) and a pt-PT `label`.
A new source (e.g. an exam from another year) always needs this. The
maintainer adds it to the taxonomy before publishing.

## 5. IDs

- Format: `<prefix>-<number>`, with the number zero-padded to at least 4
  digits: `fi-0023`, `he-0401`, `bq-0148`. Regex: `^[a-z]{2,4}-\d{4,}$`.
- Start at the first free number you were given and go up by one, in the
  order questions appear in the file. No gaps, no duplicates.
- The prefix must be the subject's prefix. Never mix prefixes in one file.

## 6. Fields common to every question

| Field | Required | Type | Rules |
|---|---|---|---|
| `id` | yes | string | See §5. |
| `type` | yes | string | `choice`, `cloze`, `open` or `order`. |
| `tags` | yes | object | See §4. |
| `prompt` | yes | string | The question stem. Not empty. |
| `explanation` | yes | string | Teaches why the answer is right. Not empty. |
| `case` | no | string | A clinical or experimental vignette (see §8). |
| `labs` | no | array | Lab results with reference ranges (see §8). |
| `image` | no | object | `{ "src", "alt", "caption"? }`: the cropped figure, embedded in the file (see §9). |
| `reasoning` | no | string | The chain of reasoning, step by step, short. |
| `ref` | no | string | Where the answer is in the source: book, chapter, page or exam. |

How these are shown matters for how you write them:
- The **context** (`case`, `labs`, `image`) is shown first. The **`prompt`**
  comes right before the answers, in large type. So the prompt should be
  the actual question, and the vignette should hold the story. Don't repeat
  the vignette inside the prompt.
- `explanation` appears after answering, with `reasoning` folded under it
  and `ref` as a footer.

## 7. The four question types

### 7.1 `choice`: multiple choice (single or multiple correct)

```json
{
  "id": "he-0401",
  "type": "choice",
  "tags": { "topic": ["endocrino/tiroide"], "area": ["histologia"] },
  "prompt": "Que células da tiroide produzem calcitonina?",
  "choices": [
    { "text": "Células parafoliculares (C)", "correct": true },
    { "text": "Células foliculares", "correct": false, "why": "Produzem T3 e T4 a partir da tiroglobulina." },
    { "text": "Células oxífilas", "correct": false, "why": "Existem na paratiroide, não na tiroide." },
    { "text": "Células principais", "correct": false, "why": "Da paratiroide; segregam PTH, que tem o efeito oposto ao da calcitonina." },
    { "text": "Células endoteliais dos capilares fenestrados", "correct": false, "why": "Formam a rede capilar à volta dos folículos e não produzem hormonas." }
  ],
  "explanation": "As células parafoliculares, de origem na crista neural, ficam entre os folículos e segregam calcitonina, que baixa a calcemia ao inibir os osteoclastos.",
  "ref": "Junqueira, Histologia Básica, cap. 20"
}
```

**Must**
- **Exactly 5 choices**, like the course's exams. If the source has fewer,
  add wrong options until there are 5 (rules in §10.4). If it has more,
  keep them all.
- Exception: a question whose options are a closed set that can't grow
  («Verdadeiro / Falso», «Aumenta / Diminui / Não se altera») keeps the
  options it has.
- Each choice has a non-empty `text` and a boolean `correct` (`true` or
  `false`, never `"true"`).
- At least one `correct: true`.
- No two choices with the same text.

**Should**
- `why` on **every** wrong choice: one sentence saying why it's wrong,
  ideally what it would be true of. Never put `why` on the correct choice.
- One correct answer by default. With **two or more** `correct: true`, it
  becomes a **"select all that apply"** question, in training and exam mode
  alike. The site tells the student the rule before they answer. Scoring is
  in points: the question is worth as many points as it has correct options;
  each correct option picked earns 1 point and each wrong option picked
  takes 1 away, never below 0. With 3 correct options, picking 2 right and
  1 wrong gives 2 − 1 = **1 of 3 points**. Only picking exactly the correct
  set counts as "right".
- For "select all" questions: 5 options with 2–4 correct, and at least one
  wrong option (the validator rejects a question where every option is
  correct). Make the prompt end with «Selecione todas as corretas.» and
  don't say how many are correct. Write `why` on every wrong option as usual.
- Options shuffle. If an option refers to others or to its position
  («Todas as anteriores», «Nenhuma das anteriores», «A e C»), set
  `"shuffle": false` and order the choices deliberately. Better still,
  rewrite to avoid such options.
- Write options that are homogeneous in length, grammar and kind (all
  mechanisms, or all cells, or all drugs). The correct option must not
  stand out as the longest, the most precise or the only one that agrees
  grammatically with the stem.
- Every distractor is plausible and is a real misconception or a real
  neighbouring concept. No jokes, no absurd options.
- Prefer positive stems. If you must use a negative, make it visible:
  «Qual das seguintes **NÃO** é…».
- Don't put letters in the text («A) …»): the site adds them.

### 7.2 `cloze`: fill blanks from a shared word list

```json
{
  "id": "fi-0026",
  "type": "cloze",
  "tags": { "topic": ["renal"] },
  "prompt": "Complete as frases sobre o néfron.",
  "sentences": [
    { "text": "A zona ___ do córtex suprarrenal produz aldosterona.", "answer": "glomerulosa" },
    { "text": "A aldosterona atua sobretudo nas células ___ do tubo coletor.", "answer": "principais" },
    { "text": "A ADH aumenta a permeabilidade à água por inserção de ___ na membrana luminal.", "answer": "AQP2" }
  ],
  "decoys": ["fasciculada", "intercaladas", "AQP1"],
  "explanation": "A glomerulosa expressa aldosterona sintase; as células principais reabsorvem Na⁺ e secretam K⁺; a AQP2 é o canal regulado pela ADH (a AQP1 é constitutiva, no túbulo proximal)."
}
```

**Must**
- At least 2 sentences. Each `text` contains **exactly one** `___` (three
  underscores).
- Each sentence has a non-empty `answer`.
- `decoys` is an array of strings. No decoy may equal an answer (the check
  ignores case and accents).

**Should**
- 3–6 sentences, all on one theme, so that one shared word list makes sense.
- All answers distinct from each other. Identical words are merged in the
  list.
- 2–4 decoys from the same category as the answers (near-misses a student
  could confuse). Without decoys the last blank is solved by elimination;
  the validator warns.
- Answers are short: one word or a short term, written exactly as they
  should appear in the sentence (same case and accents). They are compared
  as exact strings.

### 7.3 `open`: short typed answer

```json
{
  "id": "fi-0024",
  "type": "open",
  "tags": { "topic": ["renal"] },
  "prompt": "Que arteríola sofre vasoconstrição preferencial pela angiotensina II, mantendo a TFG quando o fluxo renal diminui?",
  "answers": ["eferente", "arteríola eferente"],
  "reject": ["aferente", "arteríola aferente"],
  "explanation": "A angiotensina II contrai mais a arteríola eferente, o que eleva a pressão hidrostática glomerular e preserva a TFG."
}
```

How grading works, so you can write good lists. The answer is lowercased;
accents, punctuation, spaces and a leading article are removed. Then:
- an exact match to `answers` is right;
- an exact match to `reject` is wrong;
- a typo is accepted only if it is closer to an answer than to any rejected
  term, and only within a small distance (0 letters up to 4 characters, 1 up
  to 7, 2 up to 12, 3 beyond);
- a typo is never accepted if it changes a number, the first letter, or a
  medical prefix (hipo/hiper, endo/exo, intra/extra, pré/pós, sub/supra,
  micro/macro…).

**Must**
- `answers`: non-empty array of non-empty strings.
- `reject`: array of strings (may be empty). No term may be in both lists.

**Should**
- Ask for a single term: one or two words. If the honest answer is a
  sentence, use `choice` instead.
- List every acceptable form in `answers`: synonyms, abbreviations, singular
  and plural, with and without the noun («eferente», «arteríola eferente»),
  common pt-PT and pt-BR spellings when both are standard.
- **Always** fill `reject` when a different, wrong term is a few letters
  away (aferente/eferente, hipo-/hipercaliemia, ílio/íleo, absorção/adsorção,
  arteríola/vénula). The validator warns when `reject` is empty.
- Make the prompt specific enough that exactly one concept answers it.

### 7.4 `order`: put items in sequence

```json
{
  "id": "he-0402",
  "type": "order",
  "tags": { "topic": ["embriologia/inicial"] },
  "prompt": "Ordene as etapas do desenvolvimento embrionário inicial, da mais precoce para a mais tardia.",
  "items": ["Fecundação", "Clivagem", "Mórula", "Blastocisto", "Implantação"],
  "explanation": "Depois da fecundação, as divisões de clivagem formam a mórula (dia 3–4), que cavita em blastocisto e implanta por volta do dia 6–7."
}
```

**Must**
- `items`: at least 3 non-empty strings, **in the correct order**. The site
  shuffles them.
- No repeated items.

**Should**
- 4–7 items. Say the direction in the prompt («da mais precoce para a mais
  tardia», «do lúmen para a serosa»).
- Only use sequences with one unambiguous order in the source.
- Partial credit counts items in their exact position, so avoid sequences
  where two neighbours could legitimately swap.

## 8. Clinical cases: `case` and `labs`

Clinical vignettes are a core feature. The site finds the patient and the
values in the text and shows them in one table (vitals, bedside, body
measurements, labs), next to the vignette.

### 8.1 The vignette (`case`)
- Start with the patient in this form, so the site can show «Mulher,
  72 anos»: «Uma mulher de 72 anos…», «Um homem de 48 anos…», «Uma criança
  de 6 anos…», «Um lactente de 8 meses…». Also understood: «sexo feminino,
  34 anos».
- Then history, symptoms, examination and results, as a clinician would
  write them in pt-PT.
- The vignette may give the key data but must not state the diagnosis the
  question asks for.

### 8.2 Values in the text
Write vital signs and common results in one of these forms (Portuguese
decimal comma, unit after the value), and they become table rows:

| Group | Write like this |
|---|---|
| Blood pressure | `PA 142/90 mmHg`, `tensão arterial 88/56 mmHg em ortostatismo`, `PAM 65 mmHg` |
| Heart rate | `FC 88/min`, `frequência cardíaca de 110 bpm` |
| Respiratory rate | `FR 20/min`, `frequência respiratória de 22 ciclos/min` |
| Temperature | `T 36,8 ºC`, `temperatura axilar de 37,9 °C` |
| Oxygen saturation | `SpO₂ 94% (aa)`, `Sat O2 89% em ar ambiente`, `… de 92% com O₂ a 2 L/min` |
| Pain, consciousness | `dor 7/10`, `ECG 14 (O4V4M6)`, `Glasgow 15/15` |
| Bedside | `glicemia capilar 58 mg/dL`, `diurese 0,3 mL/kg/h`, `débito urinário de 400 mL/24h` |
| Body | `peso 70 kg`, `altura 1,70 m`, `IMC 32 kg/m²`, `perímetro abdominal 102 cm` |
| Blood count | `Hb 9,8 g/dL`, `leucócitos 15 000/µL`, `plaquetas 85 000/µL` |
| Electrolytes | `Na⁺ 128 mEq/L`, `K⁺ 6,8 mEq/L`, `Cl⁻ 110 mEq/L`, `HCO₃⁻ 10 mEq/L`, `cálcio total 11,2 mg/dL` |
| Renal | `creatinina 2,0 mg/dL`, `ureia 120 mg/dL`, `BUN 56 mg/dL`, `proteinúria de 500 mg/24h`, `osmolalidade urinária 800 mOsm/kg` |
| Metabolic, other | `glicemia em jejum de 132 mg/dL`, `HbA1c 8,2%`, `PCR 12 mg/dL`, `lactato 4,1 mmol/L`, `troponina I de alta sensibilidade 250 ng/L`, `TSH 0,1 mUI/L` |
| Blood gas | `pH 7,10`, `PaCO₂ 28 mmHg`, `PaO₂ 58 mmHg` |

A value written another way still reads fine as text; it just won't get a
table row. Separate values with commas or full stops, not slashes.

### 8.3 `labs`: results with reference ranges
Use `labs` for analyses where the reference range matters, especially those
not in the list above:

```json
"labs": [
  { "param": "TSH", "value": "0,1 mUI/L", "ref": "0,4–4,0 mUI/L" },
  { "param": "T4 livre", "value": "3,2 ng/dL", "ref": "0,8–1,8 ng/dL" },
  { "param": "Anticorpos anti-recetor da TSH", "value": "positivos" }
]
```

- `param` (required): the usual abbreviation or name.
- `value`: number with unit in one string, decimal comma («0,1 mUI/L»), or
  a qualitative result («positivos»).
- `ref` (optional): range as `a–b unit` (en dash), or `< x unit` /
  `> x unit`. Students can show or hide this column.
- Don't write the same value both in the text and in `labs`. Either the
  text says «Os resultados analíticos são os seguintes:» and `labs` holds
  them, or the text holds them.

## 9. Images (`image`)

When the original question has a figure that is needed to answer it (a
micrograph, a radiograph, an ECG, a graph, a diagram, a photo), **crop the
figure and put it inside the JSON file**. One file carries everything: when
the maintainer imports it (in the site, or into the repository), the image
appears in the quiz. Don't link to websites and don't leave the figure out.

```json
"image": {
  "src": "data:image/webp;base64,UklGRlx3AABXRUJQVlA4IFB3AA…",
  "alt": "Corte histológico com folículos revestidos por epitélio cúbico simples e coloide eosinófilo no lúmen.",
  "caption": "H&E, 200×"
}
```

| Key | Required | Content |
|---|---|---|
| `src` | yes | The cropped figure as a data URI: `data:image/webp;base64,` followed by the base64 of the file (`image/jpeg` or `image/png` are also accepted). |
| `alt` | yes | What is visible, in pt-PT, for someone who can't see it. Describe structures, not the answer: never write the diagnosis the question asks for. |
| `caption` | no | Short text printed under the figure in the source: stain and magnification, view («Radiografia PA»), «Figura 2». |

### 9.1 How to do it (with code)

You need to run code for this; never type or paste base64 by hand.

1. **Get the page as an image.** From a PDF, render the page at 200 dpi.
   From a screenshot or photo the user sent, open that file.
2. **Find the figure.** In a PDF, a picture usually has its own rectangle:
   PyMuPDF (`import pymupdf`) `page.get_image_info()` returns each picture with its `bbox` in
   points (multiply by `dpi / 72` to get pixels). For a scanned page or a
   drawn diagram, estimate the box from the layout.
3. **Crop tightly.** Keep the figure with its own labels, arrows, letters
   (A, B…) and scale bar. Leave out the question number, the question text,
   the options, page headers and footers, and anything that reveals the
   answer. A caption printed under the figure goes in `caption`, not in the
   crop.
4. **Look at the crop** (save it and view it) and adjust the box until only
   the figure is inside, with nothing cut off.
5. **Shrink and encode:** longest side at most 1200 px (never enlarge), WebP
   quality about 80. Aim for under 150 KB; never over 400 KB.
6. **Write the whole JSON file with code** (`json.dump(..., ensure_ascii=False,
   indent=2)`) and give it to the user as a file to download. Don't print
   the base64 in the chat: it is long and gets cut.

```python
import base64, io
from PIL import Image

def page_image(pdf_path, page_number, dpi=200):
    """A PDF page (1 = first) as a PIL image."""
    try:
        import pymupdf  # pip install pymupdf
        pix = pymupdf.open(pdf_path)[page_number - 1].get_pixmap(dpi=dpi)
        return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    except ImportError:
        import pypdfium2 as pdfium  # pip install pypdfium2
        return pdfium.PdfDocument(pdf_path)[page_number - 1].render(scale=dpi / 72).to_pil()

def figure_boxes(pdf_path, page_number, dpi=200):
    """Rectangles (in pixels, for page_image at the same dpi) of the pictures on the page."""
    import pymupdf
    k = dpi / 72
    return [tuple(round(v * k) for v in info["bbox"])
            for info in pymupdf.open(pdf_path)[page_number - 1].get_image_info()]

def embed(img, box=None, max_side=1200):
    """Crop (box = left, top, right, bottom in pixels), shrink and return the data URI."""
    if box:
        img = img.crop(box)
    img = img.convert("RGB")
    img.thumbnail((max_side, max_side))
    for quality in (80, 65, 50):
        buf = io.BytesIO()
        try:
            img.save(buf, "WEBP", quality=quality, method=6)
            kind = "webp"
        except (OSError, KeyError):  # Pillow without WebP
            img.save(buf, "JPEG", quality=quality + 5, optimize=True)
            kind = "jpeg"
        if buf.tell() <= 150_000:
            break
    return f"data:image/{kind};base64," + base64.b64encode(buf.getvalue()).decode()

# page = page_image("exame.pdf", 4)
# box = figure_boxes("exame.pdf", 4)[0]   # or an estimated (left, top, right, bottom)
# page.crop(box).save("check.png")        # look at it before embedding
# question["image"] = {"src": embed(page, box), "alt": "…", "caption": "H&E, 400×"}
```

### 9.2 Special cases

- **Two or more figures in one question** (A and B): put them side by side
  in **one** image, keeping or adding the letters A and B, and refer to them
  in the prompt («Na imagem A…»). A question has at most one `image`.
- **Options that are pictures** («Qual das imagens mostra…»): combine the
  pictures into one image labelled with letters, and make the options text:
  `"Imagem A"`, `"Imagem B"`…
- **A table of results printed as a picture** is not an image: transcribe it
  into `labs` (§8.3) or into the text.
- **A figure that only decorates** (a logo, a photo that the question doesn't
  need) is left out.
- **You can't run code**, or the source figure isn't available to you: don't
  drop the question and don't invent an image. Write
  `"image": { "pending": "Página 4, figura ao centro (corte de rim)", "alt": "…" }`
  without `src`, and list those questions in the note (§11). The site shows a
  notice instead of the picture, and the maintainer crops it later.

### 9.3 What happens next (for information)

- **Imported in the site** («Importar ficheiro»): each image is shrunk again
  and stored in that browser, separately from the questions.
- **Added to the repository:** the maintainer runs
  `python3 tools/validate_quizzes.py --fix`, which moves each embedded image
  into `data/<subject>/img/<id>.webp` and replaces `src` with that path.
  Questions already in the repository use those paths; when you edit one,
  keep its `src` as it is.

## 10. Writing the text

### 10.1 Language
- **European Portuguese** (pt-PT), current spelling (AO90) for new text:
  «ação», «ativo», «receção», «fator». «Você» is never used; prompts use
  impersonal or formal forms («Qual das seguintes…», «Indique…»).
- When transcribing an exam or a book, rewrite the text in this same
  professional pt-PT, current spelling included, keeping the content
  exactly (§10.4).
- Medical terminology as used in Portuguese medical schools: «hipocaliemia»
  (or «hipocalemia», as the source does), «TFG», «FSR», «ADH», «SNC».
  Expand an abbreviation the first time it's used unless it's universal.
- Decimal comma (`0,9`), thousands with a space (`15 000`), units with a
  space (`5 mg`), `ºC` or `°C`. Real symbols: `µ`, `→`, `↑`, `↓`, `≥`, `≤`,
  `–` for ranges, sub- and superscripts (`O₂`, `HCO₃⁻`, `Ca²⁺`, `Na⁺`).

### 10.2 Formatting inside strings
The site renders a small, safe subset. Anything else appears literally.
- `**bold**`, `*italic*`, `` `code` `` (rare).
- `\n` for a line break; `\n\n` for a new paragraph.
- Lists: lines starting with `- ` or `1. ` (each line separated by `\n`).
- `_____` (underscores) is shown as-is, as a blank inside a prompt.
- **Not supported:** HTML tags, headings (`#`), links, tables, images inside
  text, LaTeX (`$...$`), emoji.

### 10.3 Content quality
- **Faithful to the source.** Every fact, value and reference range comes
  from the material you were given or from settled textbook knowledge. If
  the source is ambiguous or seems wrong, skip the question and say so in
  the note. Never invent statistics, references or page numbers.
- **One idea per question**, assessed at the level of the course. Prefer
  questions that apply knowledge (a case, a mechanism, a consequence) over
  questions that only recall a word.
- **Vary the format** where the content allows: sequences → `order`; several
  term-to-context pairs on one theme → `cloze`; a single name, structure or
  value → `open`; reasoning and discrimination → `choice`.
- **Self-contained.** No «como visto na questão anterior», no «na figura
  acima» without an `image`, no references to page layout.
- **`explanation` teaches.** Two to four sentences: the principle, why the
  correct answer follows from it, and the trap. Don't just restate the answer.
- **`reasoning` (optional)** is a compact chain for case questions: «↓ volume
  → ↑ ADH → ↑ reabsorção de ureia → ↑ BUN/creatinina».
- **`ref`** points to the place in the source: «Costanzo, Fisiologia, 5.ª ed.,
  cap. 6, p. 270» or «Exame 2023/24, 1.ª fase, pergunta 14».
- **No answer cues**: no grammatical mismatch between stem and options, no
  "always/never" only in distractors, no repeated keyword from the stem only
  in the right option.

### 10.4 Transcribing past exams

Exam questions often reach you as students remembered them: shorthand,
slang, typos, four options instead of five, a clinical case squeezed into
half a line. **The goal is to recreate each question as it most likely
appeared in the original exam**, so **invent as little as possible**. Fix
the form, never what the question asks or how hard it is.

**Must not change**
- The idea being tested, the question asked, the correct answer(s) and what
  each original option means.
- Every value, number, time, age and finding the original gives
  («4 horas», «60%», «13,8 mg/dL»).
- The answer key. If the key seems wrong or two options seem defensible,
  keep the key and say so in the note (§11). Never fix it silently.

**1. Professional wording**
- Rewrite in neutral, formal pt-PT with standard medical terminology and
  current spelling. Remove slang and colloquial words («gajo» → «homem» or
  «doente»; «tipo», «malta», «bué»), chat abbreviations («pq», «c/», «q»),
  typos and broken grammar.
- Keep the same register in every question: impersonal or formal
  («Qual das seguintes…», «Indique…»), never «você» or «tu».
- Options stay short and parallel in form (§7.1), even if the original
  options were uneven.

**2. Five options in every multiple-choice question**
- Count the original options. If there are fewer than 5, **add wrong
  options** until there are 5.
- Each added option is plausible in the context of the question: the same
  kind of thing as the others (all cells, all mechanisms, all diagnoses),
  similar length and grammar, a real neighbouring concept or a common
  misconception.
- Each added option is **unambiguously wrong**: never a second defensible
  answer, never a synonym or a part of the correct one. In a "select all"
  question, added options are always wrong ones.
- Never add an absurd option that anyone can discard, and never make the
  correct answer stand out by contrast.
- Add `why` to each added option, like any other wrong option.
- If the original has «Todas as anteriores», «Nenhuma das anteriores» or
  «A e C», keep `"shuffle": false`. Put the added options **before** those
  options, so the letters they mention still point to the same options.

**3. Clinical cases: only when the original obviously was one**
Some fragments are clearly what is left of a clinical case or an autopsy
scenario: «coração de idoso, morreu 4 h depois da dor, sem alterações macro
nem micro — porquê?». Write those back as a short case in `case`, with the
question itself in `prompt`:

```json
"case": "Um homem idoso morre cerca de 4 horas depois do início de dor pré-cordial. Na autópsia, o miocárdio não apresenta alterações macroscópicas nem à microscopia ótica.",
"prompt": "Qual é a explicação para a ausência de alterações morfológicas?"
```

- **Only when it is obvious and makes sense.** The fragment itself must
  describe a patient, a specimen or an autopsy (who, what happened, what
  was found). If you're not sure, it wasn't a case: keep it as a direct
  question. Never turn a knowledge question («Qual é uma característica da
  displasia?») into a case.
- **Invent the minimum.** Write the case with the facts the fragment gives,
  in full sentences. Add only what a sentence needs to read naturally, and
  nothing else: no age you don't have («idoso» stays «idoso»), no vital
  signs, no lab values, no history, no risk factors, no extra symptoms.
- **Never add anything that makes the question easier**: no finding,
  keyword or detail that points to the correct answer or lets the student
  rule out an option they couldn't rule out with the original. Don't name
  the diagnosis the question asks for.
- **Never make it harder or misleading either**: no new data at all, so no
  contradictions and no red herrings.
- **Check each case against the original:** every fact in the case must be
  in the fragment, or be wording that adds no information. If not, remove it.

**4. Report what you changed** in the note after the JSON (§11), so the
maintainer can review it against the exam.

## 11. The note after the JSON

After the JSON, add a short plain-text note. When you transcribed an exam,
it always includes:
- **Changes per question**, one line each, only for questions you changed
  beyond wording: options added (quote them), case written from a fragment,
  anything merged or split. Example: «apa-0012: +2 opções («Hiperplasia»,
  «Metaplasia»); apa-0033: caso clínico escrito a partir de «coração de
  idoso, 4 h».».

Add these only if needed:
- **Missing tags**: proposed `facet`, `id`, `label`, and which questions
  would use it.
- **Skipped material**: what you didn't turn into questions and why.
- **Images to crop**: the ids with `image.pending`, and where each figure is.
- **Doubts**: anything in the source that seemed inconsistent.

If nothing needs saying, write nothing.

## 12. Self-check before you answer

Go through every question:

- [ ] The JSON parses; top level is `{ "title", "questions" }`.
- [ ] Every `id` is `prefix-NNNN`, starts at the given number, increases by
      one, and has no duplicates.
- [ ] `type` is one of `choice`, `cloze`, `open`, `order`.
- [ ] `tags.topic` exists; every tag id is copied from `taxonomy.json`; every
      facet value is an array.
- [ ] `prompt` and `explanation` are non-empty.
- [ ] `choice`: exactly 5 choices (unless a closed set or more in the
      source), boolean `correct`, at least one true, unique texts, `why` on
      every wrong option, `"shuffle": false` if an option depends on order.
- [ ] Transcribed questions: same question, same answer key, same values;
      professional wording; added options plausible and clearly wrong; a
      case only where the original obviously was one, with no new facts
      (§10.4); changes listed in the note.
- [ ] `cloze`: ≥2 sentences, exactly one `___` each, decoys ≠ answers.
- [ ] `open`: `answers` non-empty, `reject` filled for near-miss terms, no
      overlap.
- [ ] `order`: ≥3 unique items, in the right order.
- [ ] Case values use the forms in §8.2; analyses with ranges are in `labs`.
- [ ] No unsupported markup, no invented facts, professional pt-PT with
      current spelling throughout.
- [ ] Every figure the question needs is in `image`: cropped to the figure
      only, embedded as `data:image/...;base64,`, under 400 KB, with `alt`.
      A figure you couldn't crop has `pending` and is listed in the note.
- [ ] A file with images was written with code and handed over as a file.
- [ ] The file is named `<subject id>_<source>_<first id>-<last number>.json`.
- [ ] One file per source: the whole exam (or chapter, or set of notes) is
      in this one file, not split into parts; different sources are not
      mixed in it.
- [ ] Optional keys that are unused are absent, not empty.

## 13. A complete small file

```json
{
  "title": "Fisiologia renal, exemplos",
  "questions": [
    {
      "id": "fi-0023",
      "type": "choice",
      "tags": { "topic": ["renal"], "source": ["costanzo-cap6"] },
      "case": "Uma mulher de 72 anos é trazida ao serviço de urgência por vómitos persistentes com três dias de evolução. Os sinais vitais são: FC 102/min, PA 98/64 mmHg, T 36,8 ºC, SpO₂ 97% (aa). Tem mucosas secas e turgência cutânea diminuída. Os resultados analíticos são os seguintes:",
      "labs": [
        { "param": "Ureia", "value": "96 mg/dL", "ref": "15–45 mg/dL" },
        { "param": "Creatinina", "value": "1,3 mg/dL", "ref": "0,6–1,1 mg/dL" }
      ],
      "prompt": "Qual dos seguintes mecanismos explica a relação ureia/creatinina elevada nesta doente?",
      "choices": [
        { "text": "Aumento da reabsorção tubular de ureia, estimulada pela ADH", "correct": true },
        { "text": "Secreção tubular de creatinina aumentada", "correct": false, "why": "A secreção de creatinina é pequena e não aumenta na hipovolemia." },
        { "text": "Aumento da produção hepática de ureia", "correct": false, "why": "Explicaria ureia alta com TFG normal, mas não o contexto de desidratação." },
        { "text": "Diminuição da filtração de ureia com filtração de creatinina mantida", "correct": false, "why": "Ureia e creatinina são filtradas livremente; a TFG baixa afeta ambas por igual." },
        { "text": "Aumento da produção muscular de creatinina", "correct": false, "why": "Subiria a creatinina e, por isso, baixaria a relação ureia/creatinina." }
      ],
      "explanation": "Na hipovolemia, a TFG baixa e o fluxo tubular lento, com ADH elevada, aumentam a reabsorção passiva de ureia; a creatinina quase não é reabsorvida, por isso a relação sobe (padrão pré-renal).",
      "reasoning": "Vómitos → hipovolemia → ↑ ADH e ↓ fluxo tubular → ↑ reabsorção de ureia → ↑ ureia/creatinina",
      "ref": "Costanzo, Fisiologia, 5.ª ed., cap. 6"
    },
    {
      "id": "fi-0024",
      "type": "open",
      "tags": { "topic": ["renal"] },
      "prompt": "Que arteríola sofre vasoconstrição preferencial pela angiotensina II, mantendo a TFG quando o fluxo renal diminui?",
      "answers": ["eferente", "arteríola eferente"],
      "reject": ["aferente", "arteríola aferente"],
      "explanation": "A angiotensina II contrai mais a arteríola eferente, o que eleva a pressão hidrostática glomerular e preserva a TFG."
    },
    {
      "id": "fi-0025",
      "type": "order",
      "tags": { "topic": ["renal"] },
      "prompt": "Ordene os segmentos do néfron pela ordem em que o filtrado os percorre.",
      "items": ["Túbulo contornado proximal", "Ansa de Henle", "Túbulo contornado distal", "Tubo coletor"],
      "explanation": "O filtrado segue do glomérulo para o túbulo proximal, a ansa de Henle (ramos descendente e ascendente), o túbulo distal e, por fim, o tubo coletor."
    }
  ]
}
```

(Tag ids here assume the subject's taxonomy has `renal` and
`costanzo-cap6`. Always use the ones in the taxonomy you are given.)
