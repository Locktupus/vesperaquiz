#!/usr/bin/env python3
"""Acrescenta ícones Phosphor a assets/icons.svg.

    python3 tools/icons.py house magnifying-glass star-fill
    python3 tools/icons.py --list

Usa o peso «regular»; um nome terminado em -fill usa o peso «fill».
Os ícones vêm de github.com/phosphor-icons/core (licença MIT, em
assets/LICENSE-phosphor.txt). Com --src <pasta> lê de uma cópia local de
@phosphor-icons/core/assets em vez da internet.
"""
import argparse, pathlib, re, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPRITE = ROOT / 'assets' / 'icons.svg'
URL = 'https://raw.githubusercontent.com/phosphor-icons/core/main/assets/{weight}/{name}.svg'
HEAD = ('<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n'
        '<!-- Phosphor Icons (MIT), github.com/phosphor-icons/core. Regenerar com tools/icons.py -->\n')


def read_sprite():
    if not SPRITE.exists():
        return {}
    text = SPRITE.read_text(encoding='utf-8')
    return dict(re.findall(r'<symbol id="i-([a-z0-9-]+)"[^>]*>(.*?)</symbol>', text, re.S))


def fetch(name, src):
    weight = 'fill' if name.endswith('-fill') else 'regular'
    if src:
        svg = (pathlib.Path(src) / weight / f'{name}.svg').read_text(encoding='utf-8')
    else:
        with urllib.request.urlopen(URL.format(weight=weight, name=name), timeout=20) as r:
            svg = r.read().decode('utf-8')
    inner = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1).strip()
    return inner


def write_sprite(icons):
    body = ''.join(f'<symbol id="i-{n}" viewBox="0 0 256 256">{icons[n]}</symbol>\n' for n in sorted(icons))
    SPRITE.write_text(HEAD + body + '</svg>\n', encoding='utf-8')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*')
    ap.add_argument('--src', help='pasta local com regular/ e fill/')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--replace', action='store_true', help='recomeça o sprite só com estes nomes')
    a = ap.parse_args()
    icons = {} if a.replace else read_sprite()
    if a.list:
        print(' '.join(sorted(icons)))
        return
    for n in a.names:
        try:
            icons[n] = fetch(n, a.src)
        except Exception as e:  # noqa: BLE001
            sys.exit(f'Ícone «{n}» não encontrado: {e}')
    write_sprite(icons)
    print(f'{len(icons)} ícones em {SPRITE.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
