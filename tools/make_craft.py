"""Cuts craft pieces (notes, label strips, tape, cardboard tabs) out of REAL paper photos.
Sources + credits: ~/uni-portfolio/materials/craft-src/ (CREDITS.md). Output: assets/img/craft/*.webp
The torn edges follow a real tear (photo 12), not a generated wobble."""
import pathlib, random
from PIL import Image, ImageChops, ImageFilter, ImageEnhance, ImageOps
SRC = pathlib.Path.home() / "uni-portfolio/materials/craft-src"
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets/img/craft"; OUT.mkdir(parents=True, exist_ok=True)
rnd = random.Random(4)

# ---- the real tear profile: boundary between black and white in photo 12 ----
t = Image.open(SRC / "12.jpg").convert("L")
W0, H0 = t.size
prof = []
for x in range(W0):
    col = [t.getpixel((x, y)) for y in range(H0)]
    prof.append(next((y for y in range(H0) if col[y] > 128), H0))
lo = min(prof); prof = [p - lo for p in prof]             # 0 = deepest point

def tear(n, depth):
    """n samples of a real tear, scaled to max `depth` px, from a random stretch of the photo."""
    span = rnd.randint(int(W0 * .35), W0 - 1); s = rnd.randint(0, W0 - 1 - span)
    seg = prof[s:s + span]; m = max(seg) or 1
    return [int(seg[int(i * (len(seg) - 1) / max(1, n - 1))] / m * depth) for i in range(n)]

def cut(img, top=0, bottom=0, left=0, right=0, fiber=True):
    """Alpha mask: tear the given sides by up to that many px. Adds a pale paper fibre rim on torn sides."""
    w, h = img.size
    a = Image.new("L", (w, h), 255); px = a.load()
    T = tear(w, top) if top else [0] * w; B = tear(w, bottom) if bottom else [0] * w
    L = tear(h, left) if left else [0] * h; R = tear(h, right) if right else [0] * h
    for x in range(w):
        for y in range(h):
            if y < T[x] or y >= h - B[x] or x < L[y] or x >= w - R[y]: px[x, y] = 0
    a = a.filter(ImageFilter.GaussianBlur(.6))
    out = img.convert("RGBA"); out.putalpha(a)
    if fiber and (top or bottom or left or right):        # a thin lighter rim, like torn paper core
        rim = ImageChops.subtract(a, a.filter(ImageFilter.MinFilter(5)))
        light = Image.new("RGBA", (w, h), (245, 238, 220, 255)); light.putalpha(ImageEnhance.Brightness(rim).enhance(.8))
        out = Image.alpha_composite(out, light)
    return out

def crop(name, box, size=None):
    im = Image.open(SRC / name).convert("RGB").crop(box)
    return im.resize(size, Image.LANCZOS) if size else im

PS1 = 4   # PS1 look: 1/4 resolution, few colours, hard 1-bit alpha; the CSS shows it with pixelated scaling
def ps1(im, k=PS1, colours=40):
    im = im.convert("RGBA"); w, h = max(1, im.width // k), max(1, im.height // k)
    small = im.resize((w, h), Image.BOX); a = small.getchannel("A").point(lambda v: 255 if v > 128 else 0)
    rgb = small.convert("RGB").quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = rgb.convert("RGBA"); out.putalpha(a); return out
def save(im, n):
    im = ps1(im); im.save(OUT / f"{n}.png", optimize=True); print(n, im.size)

# notebook scrap (dream note): lined paper, torn on top, slightly ragged elsewhere
save(cut(crop("39.jpg", (40, 120, 760, 560), (720, 440)), top=34, right=8, bottom=6, left=5), "note-lined")
# kraft label strips (stretched with border-image): torn short ends
for k, (src, box) in enumerate([("28.jpg", (40, 200, 840, 330)), ("33.jpg", (30, 500, 780, 620))]):
    save(cut(crop(src, box, (800, 120)), left=26, right=26, top=4, bottom=4), f"strip-{k}")
# kraft sheet for bigger cards
save(cut(crop("28.jpg", (60, 80, 860, 880), (700, 700)), top=22, bottom=22, left=10, right=14), "kraft-card")
# tape: the glossy tape bands in photo 34, semi-transparent, torn ends
for k, box in enumerate([(120, 255, 520, 330), (300, 575, 700, 650), (160, 880, 560, 950)]):
    tp = crop("34.jpg", box, (320, 64))
    tp = ImageEnhance.Brightness(ImageEnhance.Color(tp).enhance(.55)).enhance(1.18)
    piece = cut(tp, left=14, right=14, fiber=False)
    al = piece.getchannel("A").point(lambda v: int(v * .84)); piece.putalpha(al)
    save(piece, f"tape-{k}")
# cardboard tabs (buttons)
save(cut(crop("44.jpg", (20, 40, 260, 300), (180, 200)), top=12, bottom=12, left=10, right=10), "card-tab")

# paper grain for cards/windows: the crumpled kraft photo as a light grey shading map (used with multiply)
g = ImageOps.autocontrast(Image.open(SRC / "28.jpg").convert("L").crop((40, 60, 860, 1000)), cutoff=1)
g = g.point(lambda v: 196 + v * 59 // 255).resize((820, 940), Image.LANCZOS)
g = g.resize((g.width // 4, g.height // 4), Image.BOX).quantize(16, dither=Image.Dither.NONE).convert("L")
g.save(OUT / "grain.png", optimize=True); print("grain", g.size)
