"""Real photos/logos -> small, ordered-dithered images in the site's one palette.
python3 tools/dither.py SRC OUT WIDTH [--logo] [--mode ramp|nearest]
- photos: luminance ramp ink -> blue -> paper (Bayer 4x4), keeps the photo as a little rectangle
- logos (--logo): nearest palette colour with Bayer dither, transparent background kept as hard alpha"""
import sys
from PIL import Image, ImageOps, ImageEnhance
PAL = {"ink": (22, 33, 63), "blue": (31, 79, 163), "paper": (239, 232, 211), "lime": (201, 239, 75)}
RAMP = [PAL["ink"], PAL["blue"], (128, 150, 190), PAL["paper"]]   # 4 steps; the 3rd is a blue/paper mix
B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

def ramp(im):
    g = ImageOps.autocontrast(im.convert("L"), cutoff=2); w, h = g.size
    out = Image.new("RGB", (w, h)); gp, op = g.load(), out.load(); n = len(RAMP) - 1
    for y in range(h):
        for x in range(w):
            v = gp[x, y] / 255 * n + (B4[y % 4][x % 4] + .5) / 16 - .5
            op[x, y] = RAMP[max(0, min(n, round(v)))]
    return out

def nearest(im):
    rgb = im.convert("RGB"); w, h = rgb.size; out = Image.new("RGB", (w, h)); ip, op = rgb.load(), out.load()
    cols = list(PAL.values())
    for y in range(h):
        for x in range(w):
            t = (B4[y % 4][x % 4] + .5) / 16 - .5
            r, g, b = (c + t * 70 for c in ip[x, y])
            op[x, y] = min(cols, key=lambda c: (c[0]-r)**2*.3 + (c[1]-g)**2*.59 + (c[2]-b)**2*.11)
    return out

if __name__ == "__main__":
    src, dst, width = sys.argv[1], sys.argv[2], int(sys.argv[3])
    logo = "--logo" in sys.argv; mode = sys.argv[sys.argv.index("--mode") + 1] if "--mode" in sys.argv else ("nearest" if logo else "ramp")
    im = Image.open(src).convert("RGBA")
    if logo:
        bb = im.getchannel("A").getbbox() if im.getchannel("A").getextrema()[0] < 255 else ImageOps.invert(im.convert("L")).point(lambda v: 255 if v > 12 else 0).getbbox()
        im = im.crop(bb)
        if im.getchannel("A").getextrema()[0] == 255:   # no alpha: treat near-white as background
            im.putalpha(ImageOps.invert(im.convert("L")).point(lambda v: 255 if v > 18 else 0))
    h = max(1, round(im.height * width / im.width)); small = im.resize((width, h), Image.BOX)
    body = Image.new("RGB", small.size, PAL["paper"]); body.paste(small, mask=small.getchannel("A"))
    body = ImageEnhance.Contrast(body).enhance(1.15)
    out = (nearest if mode == "nearest" else ramp)(body).convert("RGBA")
    out.putalpha(small.getchannel("A").point(lambda v: 255 if v > 110 else 0))
    out.save(dst); print(dst, out.size)
