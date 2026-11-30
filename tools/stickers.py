"""Cut-out stickers from the owner's own photos (owl, gamepad, guitar, thinkpad) + 3D textures + drawing.

Run: python stickers.py   (needs numpy, scipy, pillow, pillow-heif, opencv-python-headless, rembg[cpu])
Sources: ../../materials/Real Photos   Output: ../assets/img (stickers), ../assets/3d (textures + outlines)
Sticker look: object cut along its own outline (rembg mask, cleaned), white paper rim, thin black marker line, light grain.
"""
import os, json, sys
import numpy as np
import cv2
import pillow_heif
from PIL import Image, ImageOps
from scipy.ndimage import gaussian_filter, binary_fill_holes, binary_dilation, binary_opening, binary_closing, label, distance_transform_edt

pillow_heif.register_heif_opener()
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "../../materials/Real Photos")
OUT = os.path.join(HERE, "../assets/img")
OUT3D = os.path.join(HERE, "../assets/3d")
CACHE = os.environ.get("STICKER_CACHE", "")  # optional dir to cache rembg masks
rng = np.random.default_rng(7)
_session = None


def load(name, box=None, long_side=None):
    im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, name))).convert("RGB")
    if box:
        W, H = im.size
        im = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
    if long_side:
        s = long_side / max(im.size)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    return im


def rembg_mask(im, key):
    """soft foreground probability 0..1 from rembg (isnet-general-use), cached on disk if STICKER_CACHE set"""
    global _session
    cp = os.path.join(CACHE, key + ".npy") if CACHE else None
    if cp and os.path.exists(cp):
        return np.load(cp)
    from rembg import remove, new_session
    if _session is None:
        _session = new_session("isnet-general-use")
    m = np.asarray(remove(im, session=_session, only_mask=True)).astype(float) / 255
    if cp:
        np.save(cp, m)
    return m


def largest(m):
    lab, k = label(m)
    if not k:
        return m
    sz = np.bincount(lab.ravel())
    sz[0] = 0
    return lab == sz.argmax()


def clean(m, thr=0.5, close=5, smooth=3.0, open_=0):
    """largest component, holes filled, slight smoothing"""
    m = m > thr
    if open_:
        m = binary_opening(m, iterations=open_)
    m = largest(m)
    p = close + 4
    m = np.pad(m, p)
    m = binary_closing(m, iterations=close)
    m = binary_fill_holes(m)
    m = gaussian_filter(m.astype(float), smooth) > 0.5
    m = m[p:-p, p:-p]
    return largest(m)


def grain_layer(h, w):
    g = gaussian_filter(rng.normal(0, 1, (h, w)), 0.7)
    return g / g.std()


def sticker(rgb, mask, name, rim=10, line=4, q=82):
    """rgb uint8 HxWx3, mask bool. paper rim + black marker line around the cut, light print grain"""
    pad = rim + line + 6
    rgb = np.pad(rgb, ((pad, pad), (pad, pad), (0, 0)), mode="edge").astype(float)
    m = np.pad(mask, pad)
    d_out = distance_transform_edt(~m)  # distance outside the object
    paper = d_out <= rim
    ink = (d_out > rim) & (d_out <= rim + line)
    whole = d_out <= rim + line
    # slightly wobbly rim (hand-cut), then soften
    out = np.where(m[..., None], rgb, np.array([247, 244, 234], float))
    out = np.where(ink[..., None], np.array([16, 16, 20], float), out)
    out += grain_layer(*m.shape)[..., None] * 3.2
    # light paper fibre in the rim only
    out += (paper & ~m)[..., None] * grain_layer(*m.shape)[..., None] * 1.5
    alpha = gaussian_filter(whole.astype(float), 0.8)
    a = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    img = Image.fromarray(np.dstack([np.clip(out, 0, 255).astype(np.uint8), a]), "RGBA")
    img.save(os.path.join(OUT, name), quality=q, method=6)
    print("wrote", name, img.size)
    return img


def bbox(m, margin=0):
    ys, xs = np.where(m)
    return max(xs.min() - margin, 0), max(ys.min() - margin, 0), xs.max() + 1 + margin, ys.max() + 1 + margin


def fit(im, mask, width=None, height=None, margin=2):
    """crop to the mask bbox and scale to given width/height"""
    x0, y0, x1, y1 = bbox(mask, margin)
    im = im.crop((x0, y0, x1, y1))
    mask = mask[y0:y1, x0:x1]
    s = (width / im.width) if width else (height / im.height)
    sz = (round(im.width * s), round(im.height * s))
    mi = Image.fromarray((mask * 255).astype(np.uint8)).resize(sz, Image.LANCZOS)
    return im.resize(sz, Image.LANCZOS), np.asarray(mi) > 127


def skin(rgb):
    """rough skin test (YCrCb) to take fingers off the cut"""
    ycc = cv2.cvtColor(rgb, cv2.COLOR_RGB2YCrCb).astype(int)
    cr, cb = ycc[..., 1], ycc[..., 2]
    return (cr > 138) & (cr < 175) & (cb > 85) & (cb < 128)


# ---------------------------------------------------------------- objects
def cut_gamepad():
    im = load("IMG_8682.heic", (0.04, 0.2, 0.96, 0.9), 1100)
    m = clean(rembg_mask(im, "gamepad"), close=6, smooth=3)
    return im, m


def poly_mask(shape, pts, ref):
    """polygon given in reference-image pixel coords (ref=(w,h)) -> bool mask of the given (h,w) shape"""
    h, w = shape
    p = np.array([[x / ref[0] * w, y / ref[1] * h] for x, y in pts], np.int32)
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [p], 1)
    return m.astype(bool)


# black body against a dark piano leg: rembg loses its left half, so add a hand-placed patch (ref 550x1000)
GUITAR_BODY = [(124, 596), (142, 604), (150, 640), (180, 675), (205, 705), (250, 760), (300, 800), (300, 940), (240, 985),
               (160, 975), (115, 940), (97, 890), (92, 830), (100, 760), (112, 700), (118, 650)]
# the laptop is a clean quad in the 1000x1000 photo; the hand is cut off along the keyboard edge
THINKPAD = [(155, 15), (890, 55), (803, 500), (885, 715), (938, 905), (938, 912), (100, 925), (100, 900), (130, 850),
            (196, 760), (205, 640), (206, 500)]


def cut_guitar():
    im = load("IMG_8763.heic", (0.25, 0.0, 0.8, 1.0), 1700)
    p = rembg_mask(im, "guitar") > 0.5
    p |= poly_mask(p.shape, GUITAR_BODY, (550, 1000))
    m = clean(p, close=4, smooth=2.5)
    # drop the amp cable that leaves the jack: open the lower part of the cut only (thin parts vanish)
    cut = int(m.shape[0] * 0.80)
    lo = binary_opening(m[cut:], iterations=int(m.shape[0] * 0.011))
    m[cut:] = lo
    return im, largest(m)


def cut_thinkpad():
    # rembg cannot see a black laptop on a black desk, so the outline is hand-placed (polygon), then smoothed
    im = load("IMG_8768.heic", None, 1000)
    m = poly_mask((im.height, im.width), THINKPAD, (1000, 1000))
    m = clean(m, close=2, smooth=2.0)
    return im, m


def cut_owl():
    im = load("IMG_8769.heic", (0.2, 0.2, 0.95, 0.9), 1100)
    # rembg already leaves the hand out; skin-colour tests can't be used (the owl's brown fur reads as skin)
    p = rembg_mask(im, "owl")
    m = clean(p, close=8, smooth=4, open_=4)
    return im, m


# ---------------------------------------------------------------- 3D textures + outline polygons
def principal_angle(mask):
    ys, xs = np.nonzero(mask)
    c = np.cov(np.vstack([xs, ys]))
    w, v = np.linalg.eigh(c)
    ax = v[:, 1]  # long axis (x,y)
    return np.degrees(np.arctan2(ax[0], -ax[1]))  # angle of axis from "up", clockwise positive


def texture(im, mask, name, long_side=512, upright=False):
    """RGBA texture without rim; outline polygon json. upright: rotate so the long axis points up (narrow end on top)."""
    rgb = np.asarray(im).copy()
    m = mask.copy()
    if upright:
        ang = principal_angle(m)
        # PIL rotate is counter-clockwise: rotate by +ang brings a clockwise-tilted axis back to vertical
        big = Image.fromarray(np.dstack([rgb, (m * 255).astype(np.uint8)]), "RGBA")
        big = big.rotate(ang, resample=Image.BICUBIC, expand=True)
        a = np.asarray(big)
        rgb, m = a[..., :3], a[..., 3] > 127
        x0, y0, x1, y1 = bbox(m)
        # the narrow end (headstock) must be on top: compare mean widths of the two end quarters
        h = y1 - y0
        top = m[y0:y0 + h // 4].sum() / (h // 4)
        bot = m[y1 - h // 4:y1].sum() / (h // 4)
        if top > bot:
            rgb, m = rgb[::-1, ::-1], m[::-1, ::-1]
    x0, y0, x1, y1 = bbox(m, 1)
    rgb, m = rgb[y0:y1, x0:x1], m[y0:y1, x0:x1]
    s = long_side / max(m.shape)
    sz = (round(m.shape[1] * s), round(m.shape[0] * s))
    ri = Image.fromarray(rgb).resize(sz, Image.LANCZOS)
    mi = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(sz, Image.LANCZOS)).astype(float)
    mm = gaussian_filter(mi, 1.0) > 127
    mm = binary_opening(mm, iterations=1)
    alpha = gaussian_filter(mm.astype(float), 0.6)
    tex = Image.fromarray(np.dstack([np.asarray(ri), np.clip(alpha * 255, 0, 255).astype(np.uint8)]), "RGBA")
    tex.save(os.path.join(OUT3D, name + "-tex.png"))
    # outline polygon: contour + Douglas-Peucker, tuned to 60..160 points
    cs, _ = cv2.findContours(mm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)
    peri = cv2.arcLength(c, True)
    best = None
    for eps in np.linspace(0.0015, 0.02, 60) * peri:
        ap = cv2.approxPolyDP(c, eps, True)[:, 0, :]
        if len(ap) <= 150:
            best = ap
            break
    if len(ap) < 60:
        best = cv2.approxPolyDP(c, 0.0025 * peri, True)[:, 0, :]
    pts = [[int(x), int(y)] for x, y in best]
    json.dump({"w": tex.width, "h": tex.height, "outline": pts}, open(os.path.join(OUT3D, name + ".json"), "w"))
    print("wrote", name + "-tex.png", tex.size, len(pts), "pts")


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(OUT3D, exist_ok=True)

    im, m = cut_gamepad()
    texture(im, m, "gamepad", upright=False)
    f, fm = fit(im, m, width=900 - 2 * 26)
    sticker(np.asarray(f), fm, "gamepad.webp")

    im, m = cut_guitar()
    texture(im, m, "guitar", upright=True)
    f, fm = fit(im, m, height=1100 - 2 * 26)
    sticker(np.asarray(f), fm, "guitar.webp")

    im, m = cut_thinkpad()
    f, fm = fit(im, m, width=900 - 2 * 26)
    sticker(np.asarray(f), fm, "thinkpad.webp")

    im, m = cut_owl()
    f, fm = fit(im, m, height=700 - 2 * 26)
    sticker(np.asarray(f), fm, "owl.webp")

    # drawing of the owner: square-ish crop, light grain only
    d = Image.open(os.path.join(SRC, "me-thinkpad.jpg")).convert("RGB")
    s = min(d.size)
    d = d.crop(((d.width - s) // 2, (d.height - s) // 2, (d.width + s) // 2, (d.height + s) // 2)).resize((800, 800), Image.LANCZOS)
    a = np.asarray(d).astype(float) + grain_layer(800, 800)[..., None] * 3
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(OUT, "me-drawing.webp"), quality=82, method=6)
    print("wrote me-drawing.webp (800, 800)")


if __name__ == "__main__":
    main()
