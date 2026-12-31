"""Выгрузка слоёв из файлов PhotoCraft (.pcraft) в PNG для игры.

Каждый растровый слой с кодом в квадратных скобках в имени (например «Рог — игрок [horn_player]»)
сохраняется как public/assets/art/<код>.png, обрезанный по непрозрачной области.
Координаты обрезки пишутся в public/assets/art/atlas.json: { код: [файл, x, y, w, h, порядок] },
x/y — положение в холсте исходного файла. Слои, чьё имя начинается с «_», и слои без кода пропускаются.

Запуск: python3 tools/export_pcraft.py
"""
import io, json, os, re, sys, zipfile
import zstandard
from PIL import Image

SRC = 'art'
OUT = 'public/assets/art'
TILE = 256
CODE = re.compile(r'\[([A-Za-z0-9_]+)\]\s*$')
dz = zstandard.ZstdDecompressor()


def decode_surface(z, surf, w, h):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for t in surf['tiles']:
        raw = dz.decompress(z.read('tiles/' + t['hash'] + '.zst'), max_output_size=TILE * TILE * 4 * 2)
        tile = Image.frombytes('RGBA', (TILE, TILE), raw[:TILE * TILE * 4])
        img.paste(tile, (t['tx'] * TILE, t['ty'] * TILE))
    return img


def walk(layers, visible=True):
    for l in layers:
        c = l['content']
        if c['kind'] == 'group':
            yield from walk(c.get('children', c.get('layers', [])), visible and l.get('visible', True))
        else:
            yield l


def main():
    os.makedirs(OUT, exist_ok=True)
    atlas = {}
    for fn in sorted(os.listdir(SRC)):
        if not fn.endswith('.pcraft'):
            continue
        z = zipfile.ZipFile(os.path.join(SRC, fn))
        m = json.loads(z.read('manifest.json'))
        doc = m['document']; w, h = doc['size']['width'], doc['size']['height']
        name = fn[:-7]
        for z_i, l in enumerate(walk(doc['layers'])):
            mm = CODE.search(l['name'])
            if not mm or l['content']['kind'] != 'raster':
                continue
            code = mm.group(1)
            if code.startswith('_'):
                continue
            img = decode_surface(z, l['content']['surface'], w, h)
            if l.get('opacity', 1) < 1:
                a = img.getchannel('A').point(lambda v: int(v * l['opacity'])); img.putalpha(a)
            bb = img.getbbox()
            if not bb:
                continue
            img.crop(bb).save(os.path.join(OUT, code + '.png'), optimize=True)
            atlas[code] = [name, bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1], z_i]
        print(fn, 'ok')
    json.dump(atlas, open(os.path.join(OUT, 'atlas.json'), 'w'), indent=0, ensure_ascii=False)
    print(len(atlas), 'layers')


if __name__ == '__main__':
    sys.exit(main())
