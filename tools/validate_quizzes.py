#!/usr/bin/env python3
"""Validador dos dados do Véspera (formato v2).

Uso:
    python3 tools/validate_quizzes.py          # valida
    python3 tools/validate_quizzes.py --fix    # valida e corrige as contagens em subjects.json

Com --fix, as imagens que vêm dentro do JSON (data:image/...;base64,...) passam
para ficheiros em data/<disciplina>/img/<id>.webp e o 'src' passa a esse caminho.
Se o Pillow estiver instalado, são reduzidas (lado maior até 1600 px) e passadas a WebP.

Com --fix, também escreve data/<disciplina>/repeats.json: as questões de exame
que voltaram a sair noutros exames, agrupadas (o site mostra «Saiu em N exames»).

Sem dependências obrigatórias. Código de saída 1 se houver erros, 0 caso contrário.
"""

import base64
import io
import json
import os
import re
import sys
import unicodedata
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

TYPES = {"choice", "cloze", "open", "order"}
COMMON = {"id", "type", "tags", "prompt", "explanation", "case", "labs", "image", "reasoning", "ref"}
PER_TYPE = {
    "choice": {"choices", "shuffle"},
    "cloze": {"sentences", "decoys"},
    "open": {"answers", "reject"},
    "order": {"items"},
}
BLANK = "___"
EMBED = re.compile(r"data:image/(webp|png|jpe?g|gif|svg\+xml);base64,(.+)", re.I | re.S)
IMG_EXT = {".webp", ".jpg", ".jpeg", ".png", ".gif", ".svg"}
IMG_MAX = 400 * 1024
IMG_KEYS = {"src", "alt", "caption", "pending"}
used_images = set()

errors, warnings = [], []


def err(where, msg):
    errors.append(f"{where}: {msg}")


def warn(where, msg):
    warnings.append(f"{where}: {msg}")


def load(path):
    try:
        with open(path, encoding="utf-8") as fh:
            raw = fh.read()
        if raw.startswith("﻿"):
            err(os.path.relpath(path, ROOT), "o ficheiro tem BOM; guardar como UTF-8 sem BOM")
        return json.loads(raw)
    except json.JSONDecodeError as exc:
        err(os.path.relpath(path, ROOT), f"JSON inválido na linha {exc.lineno}, coluna {exc.colno}: {exc.msg}")
    except OSError as exc:
        err(os.path.relpath(path, ROOT), f"não foi possível ler: {exc}")
    return None


def s(v):
    return v.strip() if isinstance(v, str) else ""


def norm(text):
    """Igual à normalização usada no site para respostas abertas."""
    t = unicodedata.normalize("NFKD", text.lower())
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "", t)


def facet_values(taxonomy):
    """Devolve {faceta: set(valores)} a partir de taxonomy.json."""
    out = {}
    for facet in taxonomy.get("facets", []):
        values = set()
        def walk(nodes, parent=None):
            for n in nodes:
                vid = n.get("id")
                if not vid or not s(n.get("label")):
                    err("taxonomy", f"valor sem 'id' ou 'label' na faceta {facet.get('id')!r}")
                    continue
                if "description" in n and not s(n.get("description")):
                    err("taxonomy", f"{vid!r}: 'description' tem de ser um texto não vazio")
                extra = set(n) - {"id", "label", "description", "children"}
                if extra:
                    err("taxonomy", f"{vid!r}: campos desconhecidos {sorted(extra)} (só id, label, description e children)")
                if "children" in n and (not isinstance(n["children"], list) or not n["children"]):
                    err("taxonomy", f"{vid!r}: 'children' tem de ser uma lista não vazia (ou não existir)")
                if parent and "/" in vid[len(parent) + 1:]:
                    err("taxonomy", f"{vid!r}: só há dois níveis de tópicos")
                if parent and not vid.startswith(parent + "/"):
                    err("taxonomy", f"{vid!r} devia começar por {parent + '/'!r}")
                if vid in values:
                    err("taxonomy", f"valor repetido {vid!r} na faceta {facet.get('id')!r}")
                values.add(vid)
                walk(n.get("children", []), vid)
        walk(facet.get("values", []))
        out[facet.get("id")] = values
    return out


# ---------- questões que voltam a sair em exames ----------
REPEAT_STOP = set(
    "a o as os de do da dos das e em no na nos nas um uma uns umas que se por para com ao aos "
    "qual quais sobre seguintes seguinte afirmacoes afirmacao correta corretas incorreta errada "
    "verdadeira falsa assinale selecione todas opcao opcoes mais menos sao esta este estas estes "
    "nao relativamente relacao respeito ou pela pelo pelas pelos entre como sua seu suas seus tem ter".split())


def exam_sources(taxonomy):
    """Origens de exame da disciplina, pela ordem da taxonomia (cronológica)."""
    for facet in taxonomy.get("facets", []):
        if facet.get("id") == "source":
            return [v.get("id") for v in facet.get("values", []) if str(v.get("id", "")).startswith("exame")]
    return []


def _tokens(text):
    t = unicodedata.normalize("NFKD", (text or "").lower())
    t = "".join(c for c in t if not unicodedata.combining(c))
    return {w for w in re.findall(r"[a-z0-9]+", t) if w not in REPEAT_STOP and len(w) > 1}


def _texts(q):
    """(todas as respostas mostradas, só as certas) de uma questão."""
    t = q.get("type")
    if t == "choice":
        ch = [c.get("text", "") for c in q.get("choices", []) if isinstance(c, dict)]
        return ch, [c.get("text", "") for c in q.get("choices", []) if isinstance(c, dict) and c.get("correct")]
    if t == "open":
        return q.get("answers", []), q.get("answers", [])[:1]
    if t == "cloze":
        ss = [x for x in q.get("sentences", []) if isinstance(x, dict)]
        return [f"{x.get('text', '')} {x.get('answer', '')}" for x in ss], [x.get("answer", "") for x in ss]
    if t == "order":
        return q.get("items", []), q.get("items", [])
    return [], []


def _jac(a, b):
    return len(a & b) / len(a | b) if a | b else 0.0


def repeat_groups(questions, sources):
    """
    Agrupa as questões de exames diferentes que são a mesma pergunta. As
    transcrições reescrevem o texto, por isso compara palavras (sem acentos nem
    palavras vazias): o texto todo muito parecido, ou o enunciado parecido com a
    mesma resposta certa. Devolve grupos de IDs, ordenados.
    """
    exam = set(sources)
    qs = []
    for q in questions:
        src = [x for x in (q.get("tags", {}).get("source") or []) if x in exam]
        if not src or not isinstance(q.get("id"), str):
            continue
        shown, right = _texts(q)
        stem = _tokens(f"{q.get('prompt', '')} {q.get('case') or ''}")
        qs.append((q["id"], src[0], stem, _tokens(" ".join(right)), stem | _tokens(" ".join(shown))))
    parent = {q[0]: q[0] for q in qs}

    def find(x):
        while parent.get(x, x) != x:
            parent[x] = parent.get(parent[x], parent[x])
            x = parent[x]
        return x

    for i in range(len(qs)):
        a = qs[i]
        for b in qs[i + 1:]:
            if a[1] == b[1]:
                continue
            full, ans = _jac(a[4], b[4]), _jac(a[3], b[3])
            same = full >= 0.7 or (full >= 0.5 and ans >= 0.5) or (
                ans >= 0.8 and _jac(a[2], b[2]) >= 0.3 and min(len(a[2]), len(b[2])) >= 2)
            if same:
                parent[find(a[0])] = find(b[0])
    groups = {}
    for qid, *_ in qs:
        groups.setdefault(find(qid), []).append(qid)
    key = lambda i: (i.split("-")[0], int(i.split("-")[1]))
    return sorted((sorted(g, key=key) for g in groups.values() if len(g) > 1), key=lambda g: key(g[0]))


def check_question(where, q, facets):
    qtype = q.get("type")
    tag = f"{where} {q.get('id', '?')}"

    if qtype not in TYPES:
        err(tag, f"'type' {qtype!r} desconhecido (usar {', '.join(sorted(TYPES))})")
        return
    for key in q:
        if key not in COMMON | PER_TYPE[qtype]:
            warn(tag, f"campo {key!r} não é usado pelo tipo {qtype!r}")

    if not s(q.get("prompt")):
        err(tag, "enunciado ('prompt') vazio")
    if not s(q.get("explanation")):
        err(tag, "explicação ('explanation') vazia")
    for key in ("case", "reasoning", "ref"):
        if key in q and not isinstance(q[key], str):
            err(tag, f"'{key}' tem de ser texto")

    tags = q.get("tags")
    if not isinstance(tags, dict) or not tags.get("topic"):
        err(tag, "falta pelo menos um tópico em tags.topic")
    else:
        for fid, vals in tags.items():
            if fid not in facets:
                err(tag, f"faceta {fid!r} não existe em taxonomy.json")
                continue
            if not isinstance(vals, list) or not vals:
                err(tag, f"tags.{fid} tem de ser uma lista não vazia")
                continue
            for v in vals:
                if v not in facets[fid]:
                    err(tag, f"tag {fid}={v!r} não existe em taxonomy.json")

    labs = q.get("labs")
    if labs is not None:
        if not isinstance(labs, list) or any(not isinstance(r, dict) or not s(r.get("param")) for r in labs):
            err(tag, "'labs' tem de ser uma lista de {param, value, ref}")


    if qtype == "choice":
        choices = q.get("choices")
        if not isinstance(choices, list) or len(choices) < 2:
            err(tag, "'choices' precisa de pelo menos 2 opções")
            return
        texts = [s(c.get("text")) for c in choices if isinstance(c, dict)]
        if len(texts) != len(choices) or not all(texts):
            err(tag, "todas as opções precisam de 'text'")
        for t, n in Counter(texts).items():
            if t and n > 1:
                err(tag, f"opção repetida {n} vezes: {t[:60]!r}")
        if not any(isinstance(c, dict) and c.get("correct") is True for c in choices):
            err(tag, "nenhuma opção marcada com \"correct\": true")
        n_right = sum(1 for c in choices if isinstance(c, dict) and c.get("correct") is True)
        if n_right > 1 and n_right == len(choices):
            err(tag, "várias corretas com todas as opções certas: é preciso pelo menos uma errada")
        for c in choices:
            if isinstance(c, dict) and "correct" in c and not isinstance(c["correct"], bool):
                err(tag, "'correct' tem de ser true ou false")
        if "shuffle" in q and not isinstance(q["shuffle"], bool):
            err(tag, "'shuffle' tem de ser true ou false")
        if q.get("shuffle", True) and any(
            re.search(r"(anteriores|(?<![Vv]itaminas )(?<![Vv]itamina )(?-i:\b[A-E] e [A-E]\b)|opções [A-E])", t, re.I) for t in texts
        ):
            warn(tag, "uma opção depende da ordem (\"anteriores\", \"A e B\"); considere \"shuffle\": false")

    elif qtype == "cloze":
        sentences = q.get("sentences")
        if not isinstance(sentences, list) or len(sentences) < 2:
            err(tag, "'sentences' precisa de pelo menos 2 frases")
            return
        answers = []
        for i, item in enumerate(sentences, 1):
            text = s(item.get("text")) if isinstance(item, dict) else ""
            ans = s(item.get("answer")) if isinstance(item, dict) else ""
            if text.count(BLANK) != 1:
                err(tag, f"a frase {i} tem de ter exatamente um espaço '{BLANK}'")
            if not ans:
                err(tag, f"a frase {i} não tem 'answer'")
            answers.append(ans)
        decoys = q.get("decoys", [])
        if not isinstance(decoys, list) or any(not s(d) for d in decoys):
            err(tag, "'decoys' tem de ser uma lista de textos")
        else:
            if not decoys:
                warn(tag, "sem 'decoys': a última frase fica resolvida por eliminação")
            for d in decoys:
                if norm(d) in {norm(a) for a in answers}:
                    err(tag, f"o distrator {d!r} é também uma resposta")

    elif qtype == "open":
        answers = q.get("answers")
        if not isinstance(answers, list) or not answers or any(not s(a) for a in answers):
            err(tag, "'answers' tem de ser uma lista não vazia de textos")
            return
        reject = q.get("reject", [])
        if not isinstance(reject, list) or any(not s(r) for r in reject):
            err(tag, "'reject' tem de ser uma lista de textos")
            return
        clash = {norm(a) for a in answers} & {norm(r) for r in reject}
        if clash:
            err(tag, f"o mesmo termo aparece em 'answers' e em 'reject': {sorted(clash)}")
        if not reject:
            warn(tag, "sem 'reject': a correção tolerante pode aceitar termos parecidos mas errados")

    elif qtype == "order":
        items = q.get("items")
        if not isinstance(items, list) or len(items) < 3 or any(not s(i) for i in items):
            err(tag, "'items' precisa de pelo menos 3 textos, pela ordem correta")
            return
        for t, n in Counter(items).items():
            if n > 1:
                err(tag, f"item repetido: {t!r}")


def extract_image(sid, qid, kind, payload):
    """Escreve a imagem embutida num ficheiro e devolve o caminho no repositório."""
    raw = base64.b64decode(re.sub(r"\s+", "", payload))
    ext = {"jpeg": "jpg", "svg+xml": "svg"}.get(kind.lower(), kind.lower())
    if ext not in ("svg", "gif"):
        try:
            from PIL import Image  # opcional: reduz e passa a WebP
            im = Image.open(io.BytesIO(raw))
            im.load()
            if max(im.size) > 1600:
                im.thumbnail((1600, 1600))
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA" if "transparency" in im.info or im.mode in ("LA", "P") else "RGB")
            buf = io.BytesIO()
            im.save(buf, "WEBP", quality=82, method=6)
            if buf.tell() < len(raw) or ext not in ("webp", "jpg", "png"):
                raw, ext = buf.getvalue(), "webp"
        except Exception:
            pass
    folder = os.path.join(DATA, sid, "img")
    os.makedirs(folder, exist_ok=True)
    name, n = f"{qid}.{ext}", 1
    while os.path.exists(os.path.join(folder, name)):
        with open(os.path.join(folder, name), "rb") as fh:
            if fh.read() == raw:
                break
        n += 1
        name = f"{qid}-{n}.{ext}"
    with open(os.path.join(folder, name), "wb") as fh:
        fh.write(raw)
    return f"data/{sid}/img/{name}"


def check_image(rel, q, sid, fix):
    """Valida 'image'. Com --fix, passa uma imagem embutida para ficheiro. Devolve True se mudou a questão."""
    tag = f"{rel} {q.get('id', '?')}"
    image = q.get("image")
    if not isinstance(image, dict):
        err(tag, "'image' tem de ser {src, alt, caption?}")
        return False
    extra = set(image) - IMG_KEYS
    if extra:
        err(tag, f"campos desconhecidos em 'image': {', '.join(sorted(extra))} (usar src, alt, caption)")
    if not s(image.get("alt")):
        err(tag, "'image' precisa de 'alt' (descrição da imagem para quem não a vê)")
    if "caption" in image and not s(image.get("caption")):
        err(tag, "'caption' tem de ser texto (ou não existir)")
    src = image.get("src")
    if not s(src):
        if s(image.get("pending")):
            err(tag, f"imagem por recortar: {image['pending']} (recortar do original e pôr o ficheiro em 'src')")
        else:
            err(tag, "'image' precisa de 'src'")
        return False
    changed = False
    if "pending" in image:
        if fix:
            del image["pending"]
            changed = True
        else:
            warn(tag, "'image' tem 'src' e 'pending': apagar 'pending' (correr com --fix)")
    m = EMBED.fullmatch(src.strip())
    if m:
        if not fix:
            warn(tag, "imagem dentro do JSON: correr com --fix para a passar para um ficheiro em data/<disciplina>/img/")
            return changed
        try:
            image["src"] = extract_image(sid, q.get("id", "img"), m.group(1), m.group(2))
        except Exception as e:  # base64 estragado
            err(tag, f"a imagem embutida não se consegue ler ({e})")
            return changed
        print(f"CORRIGIDO {tag}: imagem guardada em {image['src']}")
        src, changed = image["src"], True
    elif src.startswith("data:"):
        err(tag, "imagem embutida inválida: usar data:image/webp;base64,… (ou png, jpeg)")
        return changed
    if re.match(r"^[a-z][a-z0-9+.-]*://", src, re.I) or src.startswith("//"):
        err(tag, "a imagem tem de estar no repositório (data/<disciplina>/img/…), não num endereço externo")
        return changed
    if os.path.splitext(src)[1].lower() not in IMG_EXT:
        err(tag, f"formato de imagem não suportado: {src} (usar .webp, .jpg, .png, .gif ou .svg)")
    path = os.path.normpath(os.path.join(ROOT, src))
    if not path.startswith(DATA + os.sep):
        err(tag, f"a imagem tem de estar dentro de data/: {src}")
    elif not os.path.isfile(path):
        err(tag, f"a imagem {src} não existe no repositório (nome, pasta, maiúsculas e acentos têm de ser iguais)")
    else:
        used_images.add(path)
        if os.path.getsize(path) > IMG_MAX:
            warn(tag, f"{src} tem {os.path.getsize(path) // 1024} KB; reduzir para menos de {IMG_MAX // 1024} KB (lado maior até 1600 px, WebP)")
    return changed


def contrast_white(hex_color):
    """Contraste WCAG entre a cor e o branco."""
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    return 1.05 / (lum + 0.05)


def sprite_icons():
    try:
        with open(os.path.join(ROOT, "assets", "icons.svg"), encoding="utf-8") as f:
            return set(re.findall(r'<symbol id="i-([a-z0-9-]+)"', f.read()))
    except OSError:
        return set()


SPRITE = sprite_icons()
PATTERNS = ("ondas", "seda", "nevoa", "feixes", "colinas", "relevo", "veus", "riscas", "arcos")
CURRICULUM = {}


def module_graph(entry):
    """Módulos que `entry` importa, direta ou indiretamente (só imports estáticos)."""
    seen, todo = set(), [entry]
    pat = re.compile(r"^\s*import\s(?:[^;]*?\sfrom\s+)?'([^']+)'", re.M)
    while todo:
        rel = todo.pop()
        if rel in seen:
            continue
        seen.add(rel)
        try:
            with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
                src = fh.read()
        except OSError:
            err("index.html", f"o módulo {rel} não existe")
            continue
        for dep in pat.findall(src):
            todo.append(os.path.normpath(os.path.join(os.path.dirname(rel), dep)).replace(os.sep, "/"))
    return seen


def check_preloads():
    """index.html pede em paralelo («modulepreload») todos os módulos do arranque."""
    try:
        with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as fh:
            html = fh.read()
    except OSError:
        return
    listed = set(re.findall(r'<link rel="modulepreload" href="([^"]+)"', html))
    needed = module_graph("js/main.js") - {"js/main.js"}
    for m in sorted(needed - listed):
        err("index.html", f'falta <link rel="modulepreload" href="{m}"> (js/main.js importa-o)')
    for m in sorted(listed - needed):
        warn("index.html", f"modulepreload de {m}, que o arranque já não importa")


def main():
    fix = "--fix" in sys.argv
    check_preloads()
    catalog_path = os.path.join(DATA, "subjects.json")
    catalog = load(catalog_path)
    if not catalog:
        return report()

    subjects = catalog.get("subjects", [])
    CURRICULUM.clear()
    for y in (catalog.get("curriculum") or {}).get("years", []):
        for t in y.get("terms", []):
            key = (y.get("year"), t.get("semester"))
            if key in CURRICULUM:
                err("subjects.json", f"curriculum: {key[0]}.º ano, semestre {key[1]} repetido")
            CURRICULUM[key] = list(t.get("units", []))
    if not CURRICULUM:
        err("subjects.json", "falta 'curriculum' (anos, semestres e unidades curriculares)")
    seen_subjects, all_ids, used_files, seen_prefixes = set(), {}, set(), set()
    seen_patterns = {}
    changed = False

    for subj in subjects:
        sid = subj.get("id")
        where = f"subjects.json[{sid}]"
        if not sid or sid in seen_subjects:
            err("subjects.json", f"disciplina sem 'id' ou repetida: {sid!r}")
            continue
        seen_subjects.add(sid)
        if subj.get("prefix") in seen_prefixes:
            err(where, f"o prefixo {subj.get('prefix')!r} já é usado por outra disciplina")
        seen_prefixes.add(subj.get("prefix"))
        for key in ("name", "icon", "color"):
            if not s(subj.get(key)):
                err(where, f"falta '{key}'")
        if s(subj.get("color")) and not re.fullmatch(r"#[0-9A-Fa-f]{6}", subj["color"]):
            err(where, "'color' tem de ser hexadecimal, como #128078")
        if s(subj.get("color")) and re.fullmatch(r"#[0-9A-Fa-f]{6}", subj["color"]) and contrast_white(subj["color"]) < 4.5:
            err(where, f"'color' tem pouco contraste com branco ({contrast_white(subj['color']):.1f}:1; mínimo 4,5:1)")
        grad = subj.get("gradient")
        if grad is not None:
            if not isinstance(grad, list) or len(grad) != 4 or not all(isinstance(c, str) and re.fullmatch(r"#[0-9A-Fa-f]{6}", c) for c in grad):
                err(where, "'gradient' tem de ser uma lista de 4 cores hexadecimais, do escuro para o claro")
            elif grad[1].upper() != str(subj.get("color", "")).upper():
                err(where, "a segunda paragem de 'gradient' tem de ser a própria 'color'")
        if subj.get("pattern") not in PATTERNS:
            err(where, f"'pattern' tem de ser um de {', '.join(PATTERNS)}")
        elif subj.get("pattern") == "ondas":
            err(where, "'ondas' é o padrão da marca; escolher outro")
        else:
            slot = (subj.get("year"), subj.get("semester"), subj.get("pattern"))
            if slot in seen_patterns:
                err(where, f"o padrão {subj.get('pattern')!r} já é usado por {seen_patterns[slot]} no mesmo ano e semestre")
            seen_patterns[slot] = sid
        if not isinstance(subj.get("year"), int) or not 1 <= subj["year"] <= 6:
            err(where, "'year' tem de ser o ano do curso (1 a 6)")
        if subj.get("semester") not in (1, 2, None):
            err(where, "'semester' tem de ser 1, 2 ou null (semestral, em rotação)")
        units = CURRICULUM.get((subj.get("year"), subj.get("semester")))
        if units is None:
            err(where, f"o {subj.get('year')}.º ano, semestre {subj.get('semester')}, não existe em 'curriculum'")
        elif (subj.get("unit") or subj.get("name")) not in units:
            warn(where, f"a unidade {(subj.get('unit') or subj.get('name'))!r} não está na lista desse semestre em 'curriculum'")
        if s(subj.get("icon")) and subj["icon"] not in SPRITE:
            err(where, f"o ícone {subj['icon']!r} não está em assets/icons.svg "
                       f"(acrescentar com: python3 tools/icons.py {subj['icon']})")

        folder = os.path.join(DATA, sid)
        taxonomy = load(os.path.join(folder, "taxonomy.json")) or {}
        facets = facet_values(taxonomy)
        if "topic" not in facets:
            err(f"data/{sid}/taxonomy.json", "falta a faceta 'topic'")

        total, prefixes, top = 0, Counter(), 0
        subject_questions = []
        for shard in subj.get("shards", []):
            rel = f"data/{sid}/{shard}"
            used_files.add(os.path.join(folder, shard))
            bank = load(os.path.join(folder, shard))
            shard_changed = False
            if bank is None:
                continue
            questions = bank.get("questions") if isinstance(bank, dict) else None
            if not isinstance(questions, list):
                err(rel, "o ficheiro tem de ter uma lista 'questions'")
                continue
            for q in questions:
                if not isinstance(q, dict):
                    err(rel, "entrada de 'questions' não é um objeto")
                    continue
                qid = q.get("id")
                if not isinstance(qid, str) or not re.fullmatch(r"[a-z]{2,4}-\d{4,}", qid):
                    err(rel, f"id {qid!r} inválido (usar prefixo-0000, como he-0123)")
                elif qid in all_ids:
                    err(rel, f"id {qid!r} repetido (também em {all_ids[qid]})")
                else:
                    all_ids[qid] = rel
                    prefixes[qid.split("-")[0]] += 1
                    top = max(top, int(qid.split("-")[1]))
                check_question(rel, q, facets)
                subject_questions.append(q)
                if "image" in q:
                    shard_changed |= check_image(rel, q, sid, fix)
                total += 1
            if shard_changed:
                with open(os.path.join(folder, shard), "w", encoding="utf-8") as fh:
                    json.dump(bank, fh, ensure_ascii=False, indent=2)
                    fh.write("\n")

        prefix = subj.get("prefix")
        if not isinstance(prefix, str) or not re.fullmatch(r"[a-z]{2,4}", prefix):
            err(where, "'prefix' tem de ter 2 a 4 letras minúsculas, como 'he'")
        else:
            other = [p for p in prefixes if p != prefix]
            if other:
                err(where, f"há questões com prefixo diferente de {prefix!r}: {other}")
        for preset in subj.get("presets", []):
            pw = f"{where} predefinição {preset.get('id')!r}"
            if not s(preset.get("name")):
                err(pw, "falta 'name'")
            if "description" in preset and not s(preset.get("description")):
                err(pw, "'description' tem de ser texto (uma frase curta)")
            if preset.get("mode") not in (None, "treino", "exame"):
                err(pw, "'mode' tem de ser 'treino' ou 'exame'")
            for fid, vals in (preset.get("filters") or {}).items():
                if fid == "repeat":
                    if not isinstance(vals, int) or vals < 2:
                        err(pw, "o filtro 'repeat' é o n.º mínimo de exames (2 ou mais)")
                    continue
                if fid == "status":
                    if vals not in ("all", "new", "due", "wrong", "starred"):
                        err(pw, "o filtro 'status' tem de ser all, new, due, wrong ou starred")
                    continue
                if not isinstance(vals, list):
                    err(pw, f"o filtro {fid!r} tem de ser uma lista")
                    continue
                for v in vals:
                    if fid not in facets or v not in facets[fid]:
                        err(pw, f"filtro {fid}={v!r} não existe em taxonomy.json")
        # lastId: o maior número de questão alguma vez usado. Só sobe, para um
        # número apagado nunca voltar a ser dado (o progresso está guardado por ID).
        last = subj.get("lastId")
        if last is not None and (not isinstance(last, int) or last < 0):
            err(where, "'lastId' tem de ser um número inteiro")
        elif last is None or last < top:
            if fix:
                subj["lastId"] = max(last or 0, top)
                changed = True
                print(f"CORRIGIDO {where}: lastId = {subj['lastId']}")
            else:
                err(where, f"'lastId' diz {last}, mas já há a questão n.º {top} (correr com --fix)")
        # topics: n.º de tópicos principais, para o início não descarregar as taxonomias.
        n_topics = sum(len(f.get("values", [])) for f in taxonomy.get("facets", []) if f.get("id") == "topic")
        if subj.get("topics") != n_topics:
            if fix:
                subj["topics"] = n_topics
                # ao lado de 'count', para se ler junto
                if "count" in subj:
                    items = [(k, v) for k, v in subj.items() if k != "topics"]
                    i = [k for k, _ in items].index("count") + 1
                    subj.clear()
                    subj.update(items[:i] + [("topics", n_topics)] + items[i:])
                changed = True
                print(f"CORRIGIDO {where}: topics = {n_topics}")
            else:
                err(where, f"'topics' diz {subj.get('topics')}, a taxonomia tem {n_topics} tópicos principais (correr com --fix)")
        if subj.get("count") != total:
            if fix:
                subj["count"] = total
                changed = True
                print(f"CORRIGIDO {where}: count = {total}")
            else:
                err(where, f"'count' diz {subj.get('count')}, há {total} questões (correr com --fix)")

        # Questões que voltaram a sair: só nas disciplinas com dois ou mais exames.
        rep_path = os.path.join(folder, "repeats.json")
        if len(exam_sources(taxonomy)) >= 2 and subject_questions:
            groups = repeat_groups(subject_questions, exam_sources(taxonomy))
            current = load(rep_path) if os.path.exists(rep_path) else None
            if not current or current.get("groups") != groups:
                if fix:
                    with open(rep_path, "w", encoding="utf-8") as fh:
                        fh.write('{\n  "note": "Gerado por tools/validate_quizzes.py --fix: questões de exame que voltaram a sair. Não editar à mão.",\n  "groups": [\n')
                        fh.write(",\n".join(f"    {json.dumps(g)}" for g in groups))
                        fh.write("\n  ]\n}\n" if groups else "  ]\n}\n")
                    print(f"CORRIGIDO data/{sid}/repeats.json: {len(groups)} grupo(s) de questões repetidas")
                elif current is None:
                    err(f"data/{sid}/repeats.json", "falta o ficheiro das questões repetidas (correr com --fix)")
                else:
                    warn(f"data/{sid}/repeats.json", "desatualizado (correr com --fix)")
        elif os.path.exists(rep_path):
            warn(f"data/{sid}/repeats.json", "a disciplina não tem questões de dois ou mais exames; o ficheiro não é usado")

    for sid in seen_subjects:
        folder = os.path.join(DATA, sid)
        for f in sorted(os.listdir(folder)):
            path = os.path.join(folder, f)
            if f.endswith(".json") and f not in ("taxonomy.json", "repeats.json") and path not in used_files:
                warn(f"data/{sid}/{f}", "não está listado em 'shards', por isso não aparece no site")
        img = os.path.join(folder, "img")
        if os.path.isdir(img):
            for f in sorted(os.listdir(img)):
                if os.path.join(img, f) not in used_images and not f.startswith("."):
                    warn(f"data/{sid}/img/{f}", "nenhuma questão usa esta imagem")

    legacy = load(os.path.join(DATA, "legacy-map.json"))
    if legacy:
        for bank, rows in legacy.get("banks", {}).items():
            for row in rows:
                if row and row[0] is not None and row[0] not in all_ids:
                    err("data/legacy-map.json", f"{bank}: aponta para {row[0]!r}, que já não existe")

    if changed:
        with open(catalog_path, "w", encoding="utf-8") as fh:
            json.dump(catalog, fh, ensure_ascii=False, indent=2)
            fh.write("\n")

    print(f"{len(seen_subjects)} disciplina(s), {len(all_ids)} questões")
    return report()


def report():
    for w in warnings:
        print(f"AVISO {w}")
    for e in errors:
        print(f"ERRO  {e}")
    print(f"{len(errors)} erro(s), {len(warnings)} aviso(s)")
    if errors:
        print("Validação falhou.")
        return 1
    print("Validação passou.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
