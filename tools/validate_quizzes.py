#!/usr/bin/env python3
"""Validador dos bancos de questões do VésperaQUIZ.

Uso:
    python3 tools/validate_quizzes.py

Sem dependências externas. Código de saída 1 se houver erros, 0 caso contrário.
Avisos não fazem falhar a validação.
"""

import json
import os
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
INDEX = os.path.join(DATA, "index.json")

REQUIRED_Q = ("id", "question", "options", "correct", "explanation")
NULLABLE = ("vignette", "labTable", "logic", "domain", "source", "level")

errors = []
warnings = []


def err(where, msg):
    errors.append(f"{where}: {msg}")


def warn(where, msg):
    warnings.append(f"{where}: {msg}")


def load(path):
    """Devolve (dados, erro)."""
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh), None
    except json.JSONDecodeError as exc:
        return None, f"JSON inválido na linha {exc.lineno}, coluna {exc.colno}: {exc.msg}"
    except OSError as exc:
        return None, f"não foi possível ler: {exc}"


def text_of(value):
    return value if isinstance(value, str) else ""


def check_question(where, q, seen_ids):
    qid = q.get("id")
    tag = f"{where} q{qid if qid is not None else '?'}"

    for field in REQUIRED_Q:
        if field not in q:
            err(tag, f"falta o campo obrigatório '{field}'")

    if qid is None:
        err(tag, "'id' ausente ou nulo")
    elif qid in seen_ids:
        err(tag, f"'id' {qid!r} duplicado")
    else:
        seen_ids.add(qid)

    if not text_of(q.get("question")).strip():
        err(tag, "enunciado ('question') vazio")
    if not text_of(q.get("explanation")).strip():
        err(tag, "explicação ('explanation') vazia")

    options = q.get("options")
    if not isinstance(options, list) or not options:
        err(tag, "'options' tem de ser uma lista não vazia")
        return

    letters = []
    texts = []
    for i, opt in enumerate(options):
        if not isinstance(opt, dict):
            err(tag, f"opção {i} não é um objecto")
            continue
        letter = opt.get("letter")
        if not isinstance(letter, str) or not letter.strip():
            err(tag, f"opção {i} sem 'letter'")
        else:
            letters.append(letter)
        body = text_of(opt.get("text")).strip()
        if not body:
            err(tag, f"opção {letter!r} com texto vazio")
        else:
            texts.append(body)

    for letter, n in Counter(letters).items():
        if n > 1:
            err(tag, f"letra de opção {letter!r} repetida {n} vezes")

    for body, n in Counter(texts).items():
        if n > 1:
            err(tag, f"texto de opção repetido {n} vezes: {body[:60]!r}")

    expected = [chr(ord("A") + i) for i in range(len(letters))]
    if letters and letters != expected:
        warn(tag, f"letras {letters} não são sequenciais a partir de 'A'")

    correct = q.get("correct")
    if not isinstance(correct, str):
        err(tag, f"'correct' tem de ser uma string, não {type(correct).__name__}")
    elif correct not in letters:
        err(tag, f"'correct' {correct!r} não corresponde a nenhuma opção ({', '.join(letters)})")

    distractors = q.get("distractors")
    if distractors is not None:
        if not isinstance(distractors, list):
            err(tag, "'distractors' tem de ser uma lista ou nulo")
        else:
            # Duas convenções coexistem no repositório e ambas são válidas:
            #  (a) 'distractors' cobre apenas as opções erradas;
            #  (b) cobre todas as opções, marcando a correcta ("Opção correta.").
            # Por isso uma entrada para a letra correcta não é erro.
            d_letters = []
            for d in distractors:
                if not isinstance(d, dict):
                    err(tag, "entrada de 'distractors' não é um objecto")
                    continue
                dl = d.get("letter")
                d_letters.append(dl)
                if dl not in letters:
                    err(tag, f"distractor {dl!r} não corresponde a nenhuma opção")
                if not text_of(d.get("text")).strip():
                    warn(tag, f"distractor {dl!r} sem explicação")
            for dl, n in Counter(d_letters).items():
                if n > 1:
                    err(tag, f"distractor {dl!r} repetido {n} vezes")
            uncovered = [l for l in letters if l != correct and l not in d_letters]
            if d_letters and uncovered:
                warn(tag, f"opções erradas sem distractor: {', '.join(uncovered)}")

    lab = q.get("labTable")
    if lab is not None:
        if not isinstance(lab, list):
            err(tag, "'labTable' tem de ser uma lista ou nulo")
        else:
            for row in lab:
                if not isinstance(row, dict):
                    err(tag, "linha de 'labTable' não é um objecto")
                elif not text_of(row.get("param")).strip():
                    err(tag, "linha de 'labTable' sem 'param'")

    for field in NULLABLE:
        if field in q and q[field] is not None and not isinstance(q[field], (str, list)):
            warn(tag, f"'{field}' tem tipo inesperado ({type(q[field]).__name__})")


def main():
    index, load_err = load(INDEX)
    if load_err:
        print(f"ERRO  data/index.json: {load_err}")
        return 1

    types = index.get("_types", {})
    quizzes = index.get("quizzes")
    if not isinstance(quizzes, list) or not quizzes:
        err("data/index.json", "'quizzes' tem de ser uma lista não vazia")
        quizzes = []

    listed, seen_quiz_ids = set(), set()

    for entry in quizzes:
        where = "data/index.json"
        qid = entry.get("id")
        fname = entry.get("file")

        if not qid:
            err(where, f"entrada sem 'id': {entry!r}")
        elif qid in seen_quiz_ids:
            err(where, f"'id' de quiz duplicado: {qid!r}")
        else:
            seen_quiz_ids.add(qid)

        if not fname:
            err(where, f"entrada {qid!r} sem 'file'")
            continue
        listed.add(fname)

        qtype = entry.get("type")
        if qtype not in types:
            err(where, f"{fname}: 'type' {qtype!r} não está definido em '_types'")

        path = os.path.join(DATA, fname)
        if not os.path.exists(path):
            err(where, f"{fname}: ficheiro referenciado não existe")
            continue

        bank, load_err = load(path)
        if load_err:
            err(f"data/{fname}", load_err)
            continue
        if not isinstance(bank, dict):
            err(f"data/{fname}", "o banco tem de ser um objecto com 'questions'")
            continue

        questions = bank.get("questions")
        if not isinstance(questions, list) or not questions:
            err(f"data/{fname}", "'questions' tem de ser uma lista não vazia")
            continue

        declared = entry.get("questionCount")
        if declared != len(questions):
            err(
                where,
                f"{fname}: 'questionCount' diz {declared}, o banco tem {len(questions)}",
            )

        meta = bank.get("meta", {})
        if isinstance(meta, dict):
            if meta.get("id") and meta["id"] != qid:
                warn(f"data/{fname}", f"meta.id {meta['id']!r} difere do catálogo {qid!r} (meta não é lido)")
            if meta.get("type") and meta["type"] != qtype:
                warn(f"data/{fname}", f"meta.type {meta['type']!r} difere do catálogo {qtype!r} (meta não é lido)")

        seen_ids = set()
        for q in questions:
            if isinstance(q, dict):
                check_question(f"data/{fname}", q, seen_ids)
            else:
                err(f"data/{fname}", "entrada de 'questions' não é um objecto")

    on_disk = {
        f for f in os.listdir(DATA)
        if f.endswith(".json") and f != "index.json"
    }
    for orphan in sorted(on_disk - listed):
        bank, load_err = load(os.path.join(DATA, orphan))
        if load_err:
            warn(f"data/{orphan}", f"não está no catálogo e {load_err}")
        else:
            n = len(bank.get("questions", [])) if isinstance(bank, dict) else 0
            plural = "questão" if n == 1 else "questões"
            warn(f"data/{orphan}", f"não está em index.json, logo não aparece no site ({n} {plural})")

    for w in warnings:
        print(f"AVISO {w}")
    for e in errors:
        print(f"ERRO  {e}")

    n_banks = len(listed)
    print(
        f"\n{n_banks} banco(s) no catálogo · "
        f"{len(errors)} erro(s) · {len(warnings)} aviso(s)"
    )
    if errors:
        print("Validação falhou.")
        return 1
    print("Validação passou.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
