"""Ikon aplikasi dari potret pelari (latar transparan) hasil tools/render_keyart.js.  python3 tools/build_icons.py potret.png"""
import math, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'public' / 'icons'; OUT.mkdir(parents=True, exist_ok=True)
N = 1024


def backdrop():
    im = Image.new('RGB', (N, N)); px = im.load()
    for y in range(N):
        for x in range(N):
            d = min(1, math.hypot(x - N / 2, y - N * .46) / (N * .72))
            px[x, y] = tuple(round(a + (b - a) * d) for a, b in zip((255, 190, 70), (106, 34, 176)))
    rays = Image.new('L', (N, N), 0); d = ImageDraw.Draw(rays)
    for k in range(12):
        a = k * math.pi / 6 + .13
        d.polygon([(N / 2, N * .46)] + [(N / 2 + math.cos(a + o) * N, N * .46 + math.sin(a + o) * N) for o in (-.1, .1)], fill=60)
    im.paste((255, 246, 214), (0, 0), rays.filter(ImageFilter.GaussianBlur(3)))
    return im


def icon(hero, scale):
    im, size = backdrop(), round(N * scale); h = hero.resize((size, size), Image.LANCZOS)
    at = ((N - size) // 2, N - size) ; glow = Image.new('L', (N, N), 0); glow.paste(h.getchannel('A'), at)
    im.paste((45, 12, 92), (0, 14), glow.filter(ImageFilter.GaussianBlur(22)).point(lambda v: v * .75))
    im.paste(h, at, h)
    return im


hero = Image.open(sys.argv[1]).convert('RGBA')
full, safe = icon(hero, .98), icon(hero, .8)
for name, im, size in (('icon-192', full, 192), ('icon-512', full, 512), ('maskable-512', safe, 512), ('maskable-192', safe, 192), ('apple-180', full, 180)):
    im.resize((size, size), Image.LANCZOS).save(OUT / f'{name}.png', optimize=True)
