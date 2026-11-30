"""Generates the site's original print-style art: a halftone cloud sky and a grass hill.

Run: python make_art.py OUT_DIR   (needs numpy, scipy, pillow)
Everything is procedural (seeded noise), so no third-party imagery is used.
"""
import sys
import numpy as np
from scipy.ndimage import zoom, gaussian_filter
from PIL import Image

rng = np.random.default_rng(7)
OUT = sys.argv[1] if len(sys.argv) > 1 else "."


def fbm(h, w, base=6, octaves=6, gain=0.5, seed=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    out = np.zeros((h, w))
    amp, total = 1.0, 0.0
    for o in range(octaves):
        n = base * 2 ** o
        g = r.random((max(2, int(n * h / w)) + 2, n + 2))
        z = zoom(g, (h / (g.shape[0] - 2), w / (g.shape[1] - 2)), order=3)
        out += amp * z[:h, :w]
        total += amp
        amp *= gain
    return out / total


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def halftone(lum, cell=7.0, angle=0.38):
    """lum in 0..1 (1 = paper). Returns ink coverage 0..1 with round dots."""
    h, w = lum.shape
    y, x = np.mgrid[0:h, 0:w].astype(float)
    c, s = np.cos(angle), np.sin(angle)
    u = (x * c + y * s) / cell
    v = (-x * s + y * c) / cell
    du = u - np.floor(u) - 0.5
    dv = v - np.floor(v) - 0.5
    d = np.sqrt(du * du + dv * dv)
    dark = 1 - gaussian_filter(lum, cell * 0.35)
    r = np.sqrt(np.clip(dark, 0, 1)) * 0.72  # dot radius in cell units
    aa = 0.9 / cell
    return smooth(r + aa, r - aa, d)


def grain(h, w, amt):
    return (rng.random((h, w)) - 0.5) * amt


def mix(a, b, t):
    a, b = np.array(a, float), np.array(b, float)
    return a + (b - a) * t[..., None]


def hexc(s):
    return [int(s[i:i + 2], 16) for i in (1, 3, 5)]


# ---------- sky ----------
W, H = 2400, 1500
y = np.linspace(0, 1, H)[:, None] * np.ones((1, W))
x = np.linspace(0, 1, W)[None, :] * np.ones((H, 1))

# cumulus: union of spheres at three scales (height field) -> cauliflower puffs; edges warped by fbm
wx = (fbm(H, W, base=14, octaves=4, seed=21) - 0.5) * 0.035
wy = (fbm(H, W, base=14, octaves=4, seed=22) - 0.5) * 0.035
X, Y = x + wx, y + wy
hf = np.zeros((H, W))
low = np.zeros((H, W))
aspect = W / H
towers = [(0.20, 0.68, 0.9), (0.48, 0.62, 1.4), (0.80, 0.66, 1.0), (0.03, 0.74, 0.55)]
for cx, cy, sc in towers:
    base = cy + 0.05 * sc
    for rmin, rmax, cnt in [(0.040, 0.075, 18), (0.018, 0.035, 90), (0.007, 0.014, 260)]:
        for k in range(int(cnt * sc)):
            r = (rmin + rng.random() * (rmax - rmin)) * sc ** 0.5
            bx = cx + rng.normal(0, 0.085 * sc)
            up = abs(rng.normal(0, 0.15 * sc)) * np.exp(-((bx - cx) / (0.11 * sc)) ** 2)
            by = min(base - r * 0.5, base - up)
            x0, x1 = int((bx - r / aspect * 1.2) * W) - 2, int((bx + r / aspect * 1.2) * W) + 2
            y0, y1 = int((by - r * 1.2) * H) - 2, int((by + r * 1.2) * H) + 2
            x0, y0 = max(x0, 0), max(y0, 0)
            if x1 <= x0 or y1 <= y0:
                continue
            sx, sy = X[y0:y1, x0:x1], Y[y0:y1, x0:x1]
            d2 = ((sx - bx) * aspect) ** 2 + (sy - by) ** 2
            sph = np.sqrt(np.clip(r * r - d2, 0, None)) * (sy < base + 0.003)
            hf[y0:y1, x0:x1] = np.maximum(hf[y0:y1, x0:x1], sph)
        low = np.maximum(low, smooth(base - 0.28 * sc, base, Y) * (np.abs(X - cx) < 0.3 * sc))
cloud = smooth(0.0, 0.003, hf)
gy, gx = np.gradient(gaussian_filter(hf, 1.0))
light = 0.62 - (gy * 1.0 + gx * 0.55) * 260   # light from top-left
light -= 0.45 * low                               # undersides fall into blue shadow
light += (fbm(H, W, base=40, octaves=3, seed=23) - 0.5) * 0.18
lit = np.clip(light, 0, 1)
sky_top, sky_bot = hexc("#1d4f93"), hexc("#86b6dc")
skycol = mix(sky_top, sky_bot, smooth(0, 1, y) ** 1.2)
cl_shadow, cl_light = hexc("#7f97b6"), hexc("#fbf7ea")
cloudcol = mix(cl_shadow, cl_light, smooth(0.05, 0.95, lit))
img = skycol * (1 - cloud[..., None]) + cloudcol * cloud[..., None]

# print look: halftone in deep ink over the luminance, blended with the color
lum = (img @ np.array([0.3, 0.59, 0.11])) / 255
ink = halftone(lum, cell=6.5)
inkcol = np.array(hexc("#14306b"), float)
img = img * (1 - 0.55 * ink[..., None]) + inkcol * 0.55 * ink[..., None]
img += grain(H, W, 26)[..., None]
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(f"{OUT}/sky.jpg", quality=84, optimize=True, progressive=True)

# ---------- grass hill (transparent top edge) ----------
W2, H2 = 2400, 900
yy, xx = np.mgrid[0:H2, 0:W2].astype(float)
top = (0.30 + 0.10 * np.sin(xx[0] / W2 * np.pi * 1.15 + 0.4) + 0.05 * np.sin(xx[0] / W2 * 7.3)
       + 0.012 * (fbm(1, W2, base=40, octaves=3, seed=9)[0] - 0.5)) * H2
edge = yy - top[None, :]
alpha = smooth(-1.5, 1.5, edge)

depth = np.clip(edge / (H2 * 0.75), 0, 1)
patch = fbm(H2, W2, base=4, octaves=5, seed=12)
g_light, g_dark = hexc("#b5d65a"), hexc("#2c6324")
t = np.clip(0.2 + depth * 0.5 + (patch - 0.5) * 0.8, 0, 1)
gimg = mix(g_light, g_dark, t)
from PIL import ImageDraw
layer = Image.fromarray(np.clip(gimg, 0, 255).astype(np.uint8))
dr = ImageDraw.Draw(layer)
N = 240000
bxs = rng.random(N) * W2
bys = rng.random(N) ** 0.8 * H2
for bx, by in zip(bxs, bys):
    yt = top[int(bx) % W2]
    if by < yt - 2:
        continue
    dd = min(1.0, (by - yt) / (H2 * 0.7))
    L = 4 + dd * 26 * (0.6 + rng.random() * 0.8)
    lean = rng.normal(0, 0.35) * L
    tone = np.clip(0.2 + dd * 0.5 + rng.normal(0, 0.22), 0, 1)
    c = tuple(int(v) for v in np.array(g_light) + (np.array(g_dark) - np.array(g_light)) * tone)
    dr.line([(bx, by), (bx + lean, by - L)], fill=c, width=1 + int(dd * 2.2))
gimg = np.asarray(layer).astype(float)
glum = (gimg @ np.array([0.3, 0.59, 0.11])) / 255
gink = halftone(glum, cell=6.5, angle=0.78)
gimg = gimg * (1 - 0.45 * gink[..., None]) + np.array(hexc("#163d14"), float) * 0.45 * gink[..., None]
gimg += grain(H2, W2, 30)[..., None]
rgba = np.dstack([np.clip(gimg, 0, 255), alpha * 255]).astype(np.uint8)
Image.fromarray(rgba, "RGBA").save(f"{OUT}/hill.webp", quality=82, method=6)

# small paper grain tile for the page background
P = 400
paper = 0.5 + grain(P, P, 1.0) * 0.6 + (fbm(P, P, base=8, octaves=4, seed=5) - 0.5) * 0.25
Image.fromarray(np.clip(paper * 255, 0, 255).astype(np.uint8), "L").save(f"{OUT}/grain.png", optimize=True)
print("done")
