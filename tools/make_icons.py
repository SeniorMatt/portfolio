"""Builds assets/img/icons/*.png from REAL photos and logos, dithered into the site palette (tools/dither.py).
Sources: ~/uni-portfolio/materials/icon-src (CREDITS.md)."""
import pathlib, sys
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import dither as D
SRC = pathlib.Path.home() / "uni-portfolio/materials/icon-src"
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets/img/icons"
# photo name: (crop as fractions l,t,r,b), width in px
PHOTOS = {"guitar": ((.12, .42, .84, .96), 44), "piano": ((.12, .12, 1, .72), 44), "almaty": ((0, .18, 1, 1), 44),
          "thinkpad": ((.2, .02, .8, .98), 34), "school": ((0, 0, 1, .7), 44), "tux": ((.16, .38, .56, .98), 64)}
LOGOS = {"scratch": 30, "minecraft": 26, "unity": 26, "godot": 30, "kde": 24, "mint": 24, "fedora": 24, "nixos": 26,
         "void": 24, "github": 24, "arch": 24, "cachyos": 26, "neovim": 24,
         "debian": 24, "ubuntu": 24, "kubuntu": 24, "opensuse": 26}
ONLY = set(sys.argv[1:])   # optional: only rebuild these names

def save(img, name):
    img.save(OUT / f"{name}.png", optimize=True); print(name, img.size)

def frame(img):            # 1px paper + 1px ink border, like a tiny printed photo
    w, h = img.size; f = Image.new("RGBA", (w + 4, h + 4), D.PAL["ink"] + (255,))
    f.paste(Image.new("RGBA", (w + 2, h + 2), D.PAL["paper"] + (255,)), (1, 1)); f.paste(img, (2, 2)); return f

for n, ((l, t, r, b), w) in PHOTOS.items():
    if ONLY and n not in ONLY: continue
    im = Image.open(SRC / f"{n}.jpg").convert("RGB"); W, H = im.size
    im = im.crop((int(l * W), int(t * H), int(r * W), int(b * H)))
    im = im.resize((w, max(1, round(im.height * w / im.width))), Image.BOX)
    save(frame(D.ramp(im).convert("RGBA")), n)

for n, w in LOGOS.items():
    if ONLY and n not in ONLY: continue
    im = Image.open(SRC / f"logo-{n}.png").convert("RGBA")
    if n == "scratch":   # rendered on magenta: key it out
        px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b, a = px[x, y]
                if r > 200 and b > 200 and g < 90: px[x, y] = (0, 0, 0, 0)
    if n == "unity": im = im.crop((0, 0, im.height, im.height))   # cube mark only, drop the wordmark
    a = im.getchannel("A")
    if a.getextrema()[0] == 255:   # opaque render on white: near-white = background
        a = im.convert("L").point(lambda v: 0 if v > 238 else 255); im.putalpha(a)
    im = im.crop(a.getbbox()); h = max(1, round(im.height * w / im.width))
    small = im.resize((w, h), Image.BOX)
    body = Image.new("RGB", small.size, D.PAL["paper"]); body.paste(small, mask=small.getchannel("A"))
    out = D.nearest(body).convert("RGBA"); out.putalpha(small.getchannel("A").point(lambda v: 255 if v > 110 else 0))
    save(out, n)
