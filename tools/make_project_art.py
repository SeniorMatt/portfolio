"""Images for the project pages (projects/*.html) -> assets/img/proj/.

Run: python3 -I tools/make_project_art.py   (needs pillow only)
Sources: ../materials (Matthew's own screenshots, CC0 stock photos) and two downloaded photos
(paths below; licences in assets/img/CREDITS.txt).
"""
import os, sys
from PIL import Image, ImageFilter, ImageOps, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
M = os.environ.get("MATERIALS") or os.path.join(HERE, "../../materials")
OUT = os.path.join(HERE, "../assets/img/proj")
DL = sys.argv[1] if len(sys.argv) > 1 else ""  # folder with x200.jpg and loco.jpg
os.makedirs(OUT, exist_ok=True)


def save(im, name, q=80, lossless=False):
    p = os.path.join(OUT, name)
    im.save(p, "WEBP", quality=q, method=6, lossless=lossless)
    print(name, im.size, os.path.getsize(p) // 1024, "KB")


def fit(im, w):
    if im.width <= w:
        return im
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def src(*p):
    return Image.open(os.path.join(M, *p))


# ---- Kiri: ThinkPad X200 at night (Commons, CC BY 2.0)
if DL and os.path.exists(os.path.join(DL, "x200.jpg")):
    save(fit(Image.open(os.path.join(DL, "x200.jpg")).convert("RGB"), 2400), "kiri-night.webp", 74)
    # Full Steam: real Baldwin 2-8-2 (Commons, CC0), printed in black and white
    lo = Image.open(os.path.join(DL, "loco.jpg")).convert("L")
    lo = ImageOps.autocontrast(lo, cutoff=1)
    lo = fit(lo.crop((0, 0, int(lo.width * 0.93), lo.height)), 1400)
    save(lo.convert("RGB"), "steam-loco.webp", 72)

# ---- Platformer: CC0 sky + CC0 green hill cut out along its skyline
sky = src("Stock Photos (CC0)", "cloud-d.jpg").convert("RGB")
save(sky, "plat-sky.webp", 82)
hill = src("Stock Photos (CC0)", "grass-a.jpg").convert("RGB")
W, H = hill.size
px = hill.load()
mask = Image.new("L", hill.size, 0)
mp = mask.load()
for x in range(W):
    top = H
    for y in range(H):
        r, g, b = px[x, y]
        if g - b > 45 and g > r:
            top = y
            break
    for y in range(top, H):
        mp[x, y] = 255
mask = mask.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.8))
hill.putalpha(mask)
save(hill, "plat-hill.webp", 84)

# ---- Kinoklip: screenshots from the project website
for n in ["edit", "cut", "color", "audio", "media", "compositing", "deliver"]:
    save(fit(src("Kinoklip & KDE", "Website Screenshots", n + ".png").convert("RGB"), 1280), "kk-" + n + ".webp", 80)

# ---- Bit It: trailer cards (the game's own words)
for t in ["t01", "t07", "t13", "t20"]:
    save(fit(src("Bit It", "Trailer Frames", "steam-trailer_%ss.png" % t).convert("RGB"), 960), "bitit-" + t + ".webp", 78)

# ---- Blend'a Maniac: screenshots + rough scissor cut-outs from the cover art
for n in [2, 3, 5]:
    save(fit(src("Game Jams", "Blend'a Maniac", "screenshot-%d.png" % n).convert("RGB"), 960), "blenda-%d.webp" % n, 78)
cover = src("Game Jams", "Blend'a Maniac", "cover.png").convert("RGB")
save(fit(cover, 1400), "blenda-cover.webp", 80)

# ---- Scroll past your life: phone screens
for n in [2, 3, 4, 5]:
    save(fit(src("Game Jams", "Scroll Past Your Life", "screenshot-%d.png" % n).convert("RGB"), 960), "scroll-%d.webp" % n, 80)

# ---- Full Steam: the jam art at its real pixel size (shown 3x, pixelated)
save(src("Game Jams", "Full Steam", "cover.png").convert("RGB"), "steam-art.webp", lossless=True)
