# Gera os ícones do Véspera a partir de um só desenho (gradiente da marca, ondas
# leves e o livro do Phosphor em peso «bold», que se lê a 16 e 32 px).
# Uso: python3 tools/brand/make_icons.py   (precisa do Playwright)
# Escreve assets/favicon.svg, favicon.png (32), assets/icon-192.png e
# icon-512.png (azulejo arredondado), assets/icon-maskable-512.png (sem cantos,
# o livro dentro da zona segura) e assets/apple-touch-icon.png (180, sem cantos:
# o iOS arredonda).
# A imagem de partilha (assets/og-image.jpg, 1200×630) vem de tools/brand/og.html:
# servir a raiz do site (python3 -m http.server), abrir /tools/brand/og.html a
# 1200×630, tirar a captura e gravar em JPEG.
import asyncio, base64, os
from playwright.async_api import async_playwright
BOOK = "M232,44H160a43.86,43.86,0,0,0-32,13.85A43.86,43.86,0,0,0,96,44H24A12,12,0,0,0,12,56V200a12,12,0,0,0,12,12H96a20,20,0,0,1,20,20,12,12,0,0,0,24,0,20,20,0,0,1,20-20h72a12,12,0,0,0,12-12V56A12,12,0,0,0,232,44ZM96,188H36V68H96a20,20,0,0,1,20,20V192.81A43.79,43.79,0,0,0,96,188Zm124,0H160a43.71,43.71,0,0,0-20,4.83V88a20,20,0,0,1,20-20h60Z"
def svg(rx=112, scale=1.3, waves=True):
    tx, ty = 256 - 128*scale, 262 - 138*scale
    w = '''<path d="M0 318C96 282 196 352 300 334C392 318 450 282 512 292V512H0Z" fill="#fff" fill-opacity=".09"/>
<path d="M0 392C110 360 214 424 318 404C404 388 462 360 512 368V512H0Z" fill="#fff" fill-opacity=".08"/>''' if waves else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1548E8"/><stop offset=".38" stop-color="#0B6FDB"/><stop offset=".72" stop-color="#0A8FA6"/><stop offset="1" stop-color="#17A47C"/></linearGradient>
<radialGradient id="l" cx=".22" cy=".12" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<clipPath id="c"><rect width="512" height="512" rx="{rx}"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#g)"/>{w}<rect width="512" height="512" fill="url(#l)"/></g>
<path transform="translate({tx:.1f} {ty:.1f}) scale({scale})" fill="#fff" d="{BOOK}"/></svg>'''
async def main():
    out = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    fav = svg()
    open(f'{out}/assets/favicon.svg','w').write(fav + '\n')
    jobs = [
        (fav, 32, f'{out}/favicon.png'),
        (svg(rx=112), 192, f'{out}/assets/icon-192.png'),
        (svg(rx=112), 512, f'{out}/assets/icon-512.png'),
        (svg(rx=0, scale=1.0), 512, f'{out}/assets/icon-maskable-512.png'),
        (svg(rx=0, scale=1.16), 180, f'{out}/assets/apple-touch-icon.png'),
    ]
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for s, size, path in jobs:
            pg = await b.new_page(viewport={'width': size, 'height': size})
            data = base64.b64encode(s.encode()).decode()
            await pg.set_content(f'<html><body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,{data}" width="{size}" height="{size}" style="display:block"></body></html>')
            await pg.wait_for_timeout(100)
            await pg.screenshot(path=path, omit_background=True)
            await pg.close()
        await b.close()
asyncio.run(main())
