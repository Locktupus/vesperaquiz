#!/usr/bin/env python3
"""Abre o site num browser sem janela e desenha cada questão de cada disciplina.

Uso (precisa do Playwright: pip install playwright && playwright install chromium):
    python3 tools/render_check.py              # tudo
    python3 tools/render_check.py fisiopatologia-1 anatomia-patologica-1

Falha (código 1) se uma página ou questão der erro na consola, se uma questão
não tiver onde responder ou se aparecer «null», «undefined» ou «[object» no
texto. Corre também no GitHub a cada push que toque no site ou nos dados.
"""

import asyncio
import functools
import http.server
import json
import os
import sys
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = 4  # separadores em paralelo
PORT = 8799

ROUTES = ["#/", "#/questoes", "#/estatisticas", "#/definicoes", "#/valores"]

CHECK = """(qid) => {
  const w = document.querySelector('.q-wrap');
  const t = w ? w.innerText : '';
  return {
    bad: /\\bnull\\b|\\bundefined\\b|\\[object /.test(t),
    widgets: document.querySelectorAll('.q-ans [role=radio], .q-ans [role=checkbox], .q-ans input, .q-ans select, .q-ans button, .q-ans [draggable]').length,
  };
}"""

START = """async ([subject, qid]) => {
  const e = await import('./js/engine.js');
  const s = e.createSession({ subject, title: 'Verificação', ids: [qid], config: { mode: 'treino', feedback: 'imediato', timer: 0 } });
  location.hash = '#/teste/' + s.id;
}"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(Quiet, directory=ROOT)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def questions(only):
    catalog = json.load(open(os.path.join(ROOT, "data", "subjects.json"), encoding="utf-8"))
    out = []
    for s in catalog["subjects"]:
        if only and s["id"] not in only:
            continue
        for shard in s.get("shards", []):
            bank = json.load(open(os.path.join(ROOT, "data", s["id"], shard), encoding="utf-8"))
            out += [(s["id"], q["id"]) for q in bank["questions"]]
    return catalog["subjects"], out


async def main():
    from playwright.async_api import async_playwright

    only = set(sys.argv[1:])
    subjects, todo = questions(only)
    base = f"http://127.0.0.1:{PORT}/"
    problems = []
    httpd = serve()
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        async def page_with_log():
            # Um contexto por separador: cada um com o seu localStorage.
            ctx = await browser.new_context(viewport={"width": 1280, "height": 900}, service_workers="block")
            pg = await ctx.new_page()
            pg.errors = []
            pg.on("pageerror", lambda e: pg.errors.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and pg.errors.append(m.text))
            return pg

        # Ecrãs principais e a página de cada disciplina.
        pg = await page_with_log()
        routes = ROUTES + [f"#/d/{s['id']}" for s in subjects if not only or s["id"] in only]
        routes += [f"#/d/{s['id']}/novo" for s in subjects if s.get("count") and (not only or s["id"] in only)]
        for r in routes:
            await pg.goto(base + r)
            await pg.wait_for_load_state("networkidle")
            await pg.wait_for_timeout(300)
            if pg.errors:
                problems.append((r, "; ".join(pg.errors)))
                pg.errors.clear()
        await pg.context.close()

        # Cada questão, sozinha num teste.
        queue = asyncio.Queue()
        for item in todo:
            queue.put_nowait(item)
        done = 0

        async def worker():
            nonlocal done
            pg = await page_with_log()
            await pg.goto(base + "#/")
            await pg.wait_for_load_state("networkidle")
            while not queue.empty():
                subject, qid = queue.get_nowait()
                try:
                    await pg.evaluate(START, [subject, qid])
                    await pg.wait_for_selector(f'[id="p-{qid}"]', timeout=8000)
                    await pg.wait_for_timeout(40)
                    info = await pg.evaluate(CHECK, qid)
                    if info["bad"]:
                        problems.append((qid, "«null», «undefined» ou «[object» no texto"))
                    if not info["widgets"]:
                        problems.append((qid, "sem onde responder"))
                except Exception as exc:  # noqa: BLE001
                    problems.append((qid, f"não abriu: {str(exc).splitlines()[0][:120]}"))
                if pg.errors:
                    problems.append((qid, "; ".join(pg.errors)))
                    pg.errors.clear()
                done += 1
                if done % 250 == 0:
                    print(f"{done} de {len(todo)} questões", flush=True)
            await pg.context.close()

        await asyncio.gather(*(worker() for _ in range(PAGES)))
        await browser.close()
    httpd.shutdown()

    print(f"{len(routes)} páginas e {len(todo)} questões verificadas")
    for where, msg in problems:
        print(f"ERRO  {where}: {msg}")
    print("Verificação falhou." if problems else "Verificação passou.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
