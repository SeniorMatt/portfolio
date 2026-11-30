"""Turns real photos and screenshots into collage pieces (print look + cut/torn edges).

Run: python cutouts.py   (needs numpy, scipy, pillow). Sources: ../../materials, output: ../assets/img
Photos of sky/grass are CC0 / public domain (see materials/Stock Photos (CC0)/sources.md).
"""
import os
import numpy as np
from scipy.ndimage import gaussian_filter, binary_closing, binary_fill_holes, binary_dilation, binary_opening, label
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
M = os.path.join(HERE, "../../materials")
OUT = os.path.join(HERE, "../assets/img")
rng = np.random.default_rng(4)


def load(p, w=None, crop=None):
    im = Image.open(os.path.join(M, p)).convert("RGB")
    if crop:
        W, H = im.size
        im = im.crop((int(crop[0] * W), int(crop[1] * H), int(crop[2] * W), int(crop[3] * H)))
    if w:
        im = im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)
    return np.asarray(im).astype(float)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def halftone_mix(img, ink, amount=0.45, cell=5.0, angle=0.38):
    """Print look: round halftone dots in one ink over the photo, plus grain."""
    h, w, _ = img.shape
    lum = (img @ np.array([0.3, 0.59, 0.11])) / 255
    y, x = np.mgrid[0:h, 0:w].astype(float)
    c, s = np.cos(angle), np.sin(angle)
    u, v = (x * c + y * s) / cell, (-x * s + y * c) / cell
    d = np.hypot(u - np.floor(u) - 0.5, v - np.floor(v) - 0.5)
    r = np.sqrt(np.clip(1 - gaussian_filter(lum, cell * 0.35), 0, 1)) * 0.7
    aa = 0.9 / cell
    dots = smooth(r + aa, r - aa, d)
    out = img * (1 - amount * dots[..., None]) + np.array(ink, float) * amount * dots[..., None]
    out += (rng.random((h, w, 1)) - 0.5) * 22
    return np.clip(out, 0, 255)


def torn_mask(h, w, margin=10, rough=6.0):
    """Rectangle with torn paper edges."""
    y, x = np.mgrid[0:h, 0:w].astype(float)
    n = gaussian_filter(rng.random((h, w)), 6) * 0.7 + gaussian_filter(rng.random((h, w)), 1.5) * 0.3
    n = (n - n.mean()) / n.std()
    dist = np.minimum.reduce([x, y, w - 1 - x, h - 1 - y])
    return smooth(margin - 1, margin + 1, dist + n * rough)


def torn_with_rim(img, margin=14, rough=8, rim=5):
    """Torn paper: photo inside, a thin band of white paper fibre where it was ripped."""
    h, w = img.shape[:2]
    outer = torn_mask(h, w, margin, rough)
    inner = torn_mask(h, w, margin + rim, rough * 1.2)
    paper = np.array([246, 242, 230], float)
    rgb = img * inner[..., None] + paper * (1 - inner[..., None])
    return rgb, outer


def save_rgba(rgb, alpha, name, q=80):
    a = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([rgb.astype(np.uint8), a]), "RGBA").save(os.path.join(OUT, name), quality=q, method=6)
    print("wrote", name)


def save_rgb(rgb, name, q=80):
    Image.fromarray(rgb.astype(np.uint8)).save(os.path.join(OUT, name), quality=q, method=6)
    print("wrote", name)


INK_BLUE, INK_GREEN, INK_DARK = (20, 48, 107), (22, 61, 20), (25, 25, 25)

# 1. hero sky: a torn strip of real cumulus photo, printed in blue ink
sky = halftone_mix(load("Stock Photos (CC0)/cloud-f.jpg", 1400), INK_BLUE, 0.5)
save_rgba(*torn_with_rim(sky), "sky-torn.webp")

# 2. hero hill: the green hill with cows, torn along the top
hill = load("Stock Photos (CC0)/grass-a.jpg", 1400, crop=(0, 0.30, 1, 1))
hill = halftone_mix(hill, INK_GREEN, 0.4, angle=0.78)
h, w = hill.shape[:2]
yy, xx = np.mgrid[0:h, 0:w].astype(float)
n = gaussian_filter(rng.random((h, w)), 2.0)
n = (n - n.mean()) / n.std()
edge = 30 + 22 * np.sin(xx / w * np.pi * 1.1 + 0.3)  # gentle wavy cut
save_rgba(hill, smooth(-1, 1, yy - edge + n * 5), "hill-torn.webp")

# 3. a cloud cut out along its own outline, with a black marker outline (sticker)
c = load("Stock Photos (CC0)/cloud-f.jpg", 1100, crop=(0.0, 0.33, 1.0, 1.0))
hsv_s = (c.max(2) - c.min(2)) / (c.max(2) + 1)
lum = c.mean(2) / 255
m = (lum > 0.58) & ((c[..., 2] - c[..., 0]) < 48)
m = binary_opening(m, iterations=2)
m = binary_closing(m, iterations=6)
m = binary_fill_holes(m)
lab, k = label(m)
if k:
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    m = lab == sizes.argmax()
m = gaussian_filter(m.astype(float), 7) > 0.5
pad = 12
c = np.pad(c, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
m = np.pad(m, pad)
m[-pad - 14:, :] = False  # the photo cuts the cloud's base: close it with a cut line
outline = binary_dilation(m, iterations=7) & ~m
paper = binary_dilation(m, iterations=7)
cimg = halftone_mix(c * 0.85 + 255 * 0.15, INK_BLUE, 0.18)
rgb = np.where(outline[..., None], np.array([15, 15, 20], float), cimg)
save_rgba(rgb, gaussian_filter(paper.astype(float), 0.8), "cloud-cut.webp")

# 4. screenshots as prints (light print look, kept sharp enough to read)
shots = {
    "bitit-1.webp": "Bit It/Steam Page/steam-screenshot-1.jpg",
    "bitit-2.webp": "Bit It/Steam Page/steam-screenshot-2.jpg",
    "bitit-3.webp": "Bit It/Steam Page/steam-screenshot-3.jpg",
    "bitit-5.webp": "Bit It/Steam Page/steam-screenshot-5.jpg",
    "bitit-6.webp": "Bit It/Steam Page/steam-screenshot-6.jpg",
    "bitit-logo.webp": "Bit It/Steam Page/capsule_616x353.jpg",
    "jam-scroll.webp": "Game Jams/Scroll Past Your Life/cover.png",
    "jam-scroll-2.webp": "Game Jams/Scroll Past Your Life/screenshot-1.png",
    "jam-blenda.webp": "Game Jams/Blend'a Maniac/cover.png",
    "jam-blenda-2.webp": "Game Jams/Blend'a Maniac/screenshot-3.png",
    "jam-steam.webp": "Game Jams/Full Steam/cover.png",
    "kinoklip-edit.webp": "Kinoklip & KDE/Website Screenshots/edit.png",
    "kinoklip-color.webp": "Kinoklip & KDE/Website Screenshots/color.png",
}
for name, src in shots.items():
    im = load(src, 900)
    im = im + (rng.random((*im.shape[:2], 1)) - 0.5) * 14
    save_rgb(np.clip(im, 0, 255), name, q=82)
