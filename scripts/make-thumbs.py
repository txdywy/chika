#!/usr/bin/env python3
"""Regenerate the small roster thumbnails in images/thumbs/ (needs Pillow).

Each thumbnail is made from the image the app shows for that character
(the cutout when one exists, else the image-map entry), at most 192 px on its
longest side: enough for the 56-80 px roster, deputy and quiz slots at 3x.
Run after changing a character image and bump THUMB_VERSION so cached
copies are not reused.
"""
import json
import pathlib

from PIL import Image

THUMB_VERSION = 1
MAX_SIDE = 192
root = pathlib.Path(__file__).resolve().parent.parent
image_map = json.loads((root / 'image-map.json').read_text())
cutouts = json.loads((root / 'image-cutouts.json').read_text())
out = root / 'images' / 'thumbs'
out.mkdir(exist_ok=True)

for code, image in sorted(image_map.items()):
    source = Image.open(root / cutouts.get(code, image)).convert('RGBA')
    scale = MAX_SIDE / max(source.size)
    size = tuple(max(1, round(side * scale)) for side in source.size)
    target = out / f'{code.lower()}-v{THUMB_VERSION}.webp'
    source.resize(size, Image.LANCZOS).save(target, 'WEBP', quality=82, method=6)
    print(target.relative_to(root), size, target.stat().st_size)
