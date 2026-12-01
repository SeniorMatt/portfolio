"""Builds assets/img/covers/<slug>.webp: a custom Xbox 360 style wrap (back | spine | front) per project.

Matches the label UVs of the case model assets/3d/models/xbox360_case.glb ("Xbox 360 Game Box" by
PepinoCosmico, CC BY 4.0): the label is one strip, u 0..0.4717 = back, 0.4717..0.5283 = spine (with its two
rounded corners), 0.5283..1 = front, v 0..1 = full height; stored flipped vertically like the glTF texture
(ps1.js loads it with flipY = false).  1536x1024 so the pixels on the case are square.
Only the author's own screenshots / video frames.  The white XBOX 360 header band and the spine logo are cut
from the model's original label texture (CC BY, see CREDITS.md); its "XBOX LIVE" mark is painted out.
Run: python3 tools/make_covers.py [slug ...] [--blank out.png]   (needs Pillow + ffmpeg)"""
import math, pathlib, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageEnhance, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
A = ROOT / "assets"
ORIG = pathlib.Path.home() / "ClaudeStudio/assets/library/models/sketchfab/xbox-360-game-box-fd9100a5/textures/label_baseColor.jpeg"
OUT = A / "img/covers"

W, H = 1536, 1024
SPX0, SPX1 = round(0.4717 * W), round(0.5283 * W)      # 725, 811
W_BACK, W_SPINE, W_FRONT = SPX0, SPX1 - SPX0, W - SPX1
BAND = 118                                            # header band height (same share as on the original)

GREEN = (110, 190, 30)
INK = (12, 13, 12)
WHITE = (250, 250, 246)

# src = image path under assets/ or (video, seconds); box = crop (fractions x0,y0,x1,y1) before fitting; f = focus
P = [
 dict(slug="bit-it", title="Bit It", kind="Steam game · in development", accent=(255, 214, 0),
      stamp=dict(kind="burst", text="ON STEAM", sub="MAIN GAME", fill=(255, 214, 0), ink=INK, rot=-11, big=True),
      pitch="A two-player platformer in a one-bit world. You only get through together.",
      spec=[("Genre", "co-op platformer"), ("Players", "2"), ("Engine", "Godot 4 · C#")],
      front=dict(src="img/bitit-3.webp", box=(0.0, 0.04, 0.56, 0.77), f=(0.45, 0.2)),
      shots=[dict(src="img/bitit-1.webp", f=(0.5, 0.6)), dict(src="img/bitit-2.webp")]),
 dict(slug="kinoklip", title="Kinoklip", kind="Tool · open source · ★ 231", accent=(255, 150, 40),
      stamp=dict(kind="badge", text="TOOL", fill=(255, 150, 40), ink=INK, rot=8),
      pitch="A GPU-accelerated video editor for Linux.",
      spec=[("Language", "C++"), ("Built with", "Qt 6 · FFmpeg"), ("Runs on", "Linux")],
      front=dict(src="img/kinoklip-color.webp", box=(0.27, 0.0, 0.73, 1.0), f=(0.5, 0.3)),
      shots=[dict(src="img/kinoklip-edit.webp"), dict(src="img/kinoklip-color.webp", box=(0.0, 0.52, 1.0, 1.0))]),
 dict(slug="kiri", title="Kiri", kind="Tool · open source · ★ 160", accent=(90, 180, 255),
      stamp=dict(kind="badge", text="TOOL", fill=(90, 180, 255), ink=INK, rot=-8),
      pitch="Scrolling tiling windows for KDE Plasma 6.",
      spec=[("Style", "niri-style tiling"), ("For", "KDE Plasma 6"), ("Based on", "Karousel")],
      front=dict(src=("video/kiri.mp4", 23), box=(0.1, 0.0, 0.62, 0.76), f=(0.3, 0.3)),
      shots=[dict(src=("video/kiri.mp4", 17), box=(0.24, 0.24, 0.76, 0.76)),
             dict(src=("video/kiri.mp4", 52), box=(0.5, 0.0, 1.0, 0.8))]),
 dict(slug="scroll-past-your-life", title="Scroll past your life", kind="Game jam · GMTK 2026", accent=(255, 90, 140),
      stamp=dict(kind="burst", text="GAME JAM", sub="GMTK 2026", fill=(255, 90, 140), ink=INK, rot=9),
      pitch="Doom-scroll for five minutes. By the end you are eighty.",
      spec=[("Jam", "GMTK 2026"), ("Team", "me + friends"), ("Time", "4 days")],
      front=dict(src="img/jam-scroll.webp", f=(0.55, 0.3)),
      shots=[dict(src="img/jam-scroll-2.webp")]),
 dict(slug="blenda-maniac", title="Blend’a Maniac", kind="Game jam · Juniper Dev Jam", accent=(255, 210, 40),
      stamp=dict(kind="burst", text="GAME JAM", sub="JUNIPER DEV JAM", fill=(255, 210, 40), ink=INK, rot=-8),
      pitch="You are the blender. Smash fruit, keep the juice flowing.",
      spec=[("Jam", "Juniper Dev Jam"), ("Team", "4 people"), ("Time", "7 days")],
      front=dict(src="img/jam-blenda.webp", box=(0.0, 0.34, 1.0, 1.0), f=(0.42, 0.5)),
      shots=[dict(src="img/jam-blenda-2.webp"), dict(src="img/jam-blenda.webp", box=(0.0, 0.0, 1.0, 0.45))]),
 dict(slug="full-steam", title="Full Steam", kind="Game jam · Jerbob’s Silly Jam", accent=(255, 120, 50),
      stamp=dict(kind="burst", text="GAME JAM", sub="JERBOB’S SILLY JAM", fill=(255, 120, 50), ink=INK, rot=10),
      pitch="Run a train: scan tickets, kick out the wrong passengers.",
      spec=[("Jam", "Jerbob’s Silly Jam"), ("Time", "3 days")],
      front=dict(src="img/jam-steam.webp", box=(0.28, 0.36, 1.0, 1.0), f=(0.4, 0.5)),
      shots=[dict(src="img/jam-steam.webp", box=(0.0, 0.05, 1.0, 0.6))]),
 dict(slug="movement", title="Movement", kind="Prototype", accent=(255, 70, 60),
      stamp=dict(kind="badge", text="PROTOTYPE", fill=(255, 70, 60), ink=INK, rot=-7),
      pitch="Fast first-person movement in the spirit of ULTRAKILL.",
      spec=[("Kind", "prototype"), ("Feel", "fast, first-person")],
      front=dict(src=("video/proto-movement.mp4", 22.5), box=(0.0, 0.0, 0.8, 1.0), f=(0.35, 0.5)),
      shots=[dict(src=("video/proto-movement.mp4", 9.7), box=(0.0, 0.0, 0.74, 1.0)),
             dict(src=("video/proto-movement.mp4", 15.3), box=(0.0, 0.0, 0.7, 1.0))]),
 dict(slug="platformer", title="Platformer", kind="Prototype", accent=(80, 210, 120),
      stamp=dict(kind="badge", text="PROTOTYPE", fill=(80, 210, 120), ink=INK, rot=7),
      pitch="A 3D platformer test in the spirit of Mario.",
      spec=[("Kind", "prototype"), ("Feel", "3D platforming")],
      front=dict(src=("video/proto-platformer.mp4", 6.5), f=(0.48, 0.5)),
      shots=[dict(src=("video/proto-platformer.mp4", 15.5), box=(0.15, 0.0, 1.0, 1.0)),
             dict(src=("video/proto-platformer.mp4", 12.5))]),
]

_tmp = pathlib.Path(tempfile.mkdtemp(prefix="covers-"))


def font(size, wdth=75, wght=800):
    try:
        f = ImageFont.truetype(str(A / "fonts/bricolage.woff2"), size)
        f.set_variation_by_axes([min(96, max(12, size)), wght, wdth])
        return f
    except Exception:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf", size)


def mono(size):  # DejaVu has the star and arrow glyphs the site mono lacks
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", size)


def load(src):
    if isinstance(src, tuple):                      # (video, seconds): one frame via ffmpeg
        vid, t = src
        out = _tmp / f"{pathlib.Path(vid).stem}-{t}.png"
        if not out.exists():
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", str(A / vid), "-frames:v", "1", str(out)], check=True)
        return Image.open(out).convert("RGB")
    return Image.open(A / src).convert("RGB")


def pick(spec, w, h):
    im = load(spec["src"])
    if spec.get("box"):
        x0, y0, x1, y1 = spec["box"]
        im = im.crop((round(x0 * im.width), round(y0 * im.height), round(x1 * im.width), round(y1 * im.height)))
    return tweak(cover_crop(im, w, h, spec.get("f", (0.5, 0.5))))


def cover_crop(im, w, h, focus=(0.5, 0.5)):
    k = max(w / im.width, h / im.height)
    nw, nh = max(w, round(im.width * k)), max(h, round(im.height * k))
    im = im.resize((nw, nh), Image.LANCZOS)
    x = round((nw - w) * focus[0]); y = round((nh - h) * focus[1])
    return im.crop((x, y, x + w, y + h))


def tweak(im, c=1.06, s=1.1):  # light punch only
    return ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(c)).enhance(s)


def wrap(draw, text, f, maxw):
    lines, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=f) <= maxw or not cur: cur = t
        else: lines.append(cur); cur = w
    lines.append(cur)
    return lines


def fit_title(draw, text, maxw, maxh, cap=250):
    for size in range(cap, 20, -2):
        f = font(size)
        lines = wrap(draw, text.upper(), f, maxw)
        lh = size * 0.9
        if len(lines) <= 3 and lh * len(lines) <= maxh and all(draw.textlength(l, font=f) <= maxw for l in lines):
            return f, lines, lh
    return font(20), [text.upper()], 20


def vgrad(w, h, top, bottom):
    g = Image.new("L", (1, h))
    for y in range(h): g.putpixel((0, y), round(top + (bottom - top) * (y / max(1, h - 1)) ** 1.3))
    return g.resize((w, h))


# ---------------------------------------------------------------- comic stamp
def stamp(st, scale=1.0):
    """jagged starburst or tilted badge: thick black outline, flat colour, condensed caps, offset shadow"""
    ss = 3                                             # supersample
    big = st.get("big")
    R = round((215 if big else 150) * scale)           # burst radius (px, final)
    size = (R * 2 + 60) * ss
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = size / 2
    off = 12 * ss
    if st["kind"] == "burst":
        n = 18 if big else 16
        pts = []
        for i in range(n * 2):
            a = math.pi * i / n - math.pi / 2
            r = (R if i % 2 == 0 else R * 0.74) * ss * (1 + 0.05 * math.sin(i * 2.3))
            pts.append((c + r * math.cos(a), c + r * 0.86 * math.sin(a)))
        d.polygon([(x + off, y + off) for x, y in pts], fill=(0, 0, 0, 230))
        d.polygon(pts, fill=st["fill"] + (255,), outline=INK, width=10 * ss)
        tw = R * 1.25 * ss
        main_f = None
        for s in range(140, 20, -2):
            main_f = font(s * ss)
            if d.textlength(st["text"], font=main_f) <= tw: break
        tb = d.textbbox((0, 0), st["text"], font=main_f)
        th = tb[3] - tb[1]
        sub = st.get("sub")
        sub_f = None
        if sub:
            for s in range(46, 10, -1):
                sub_f = font(s * ss, wdth=75, wght=700)
                if d.textlength(sub, font=sub_f) <= tw * 0.95: break
            sb = d.textbbox((0, 0), sub, font=sub_f); sh = sb[3] - sb[1]
            gap = 10 * ss
            y0 = c - (th + gap + sh) / 2
        else:
            y0 = c - th / 2
        tx = c - d.textlength(st["text"], font=main_f) / 2
        d.text((tx, y0 - tb[1]), st["text"], font=main_f, fill=st.get("ink", INK))
        if sub:
            sx = c - d.textlength(sub, font=sub_f) / 2
            bar_y = y0 + th + gap
            d.text((sx, bar_y - sb[1]), sub, font=sub_f, fill=st.get("ink", INK))
    else:  # badge: tilted rounded rectangle
        f = font(round(96 * scale) * ss)
        tw = d.textlength(st["text"], font=f)
        tb = d.textbbox((0, 0), st["text"], font=f)
        th = tb[3] - tb[1]
        pw, ph = 34 * ss, 24 * ss
        bw, bh = tw + pw * 2, th + ph * 2
        size = round(bw + 80 * ss)
        im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        c = size / 2
        box = [c - bw / 2, c - bh / 2, c + bw / 2, c + bh / 2]
        d.rounded_rectangle([box[0] + off, box[1] + off, box[2] + off, box[3] + off], 14 * ss, fill=(0, 0, 0, 230))
        d.rounded_rectangle(box, 14 * ss, fill=st["fill"] + (255,), outline=INK, width=10 * ss)
        d.rectangle([box[0] + 22 * ss, box[1] + 13 * ss, box[2] - 22 * ss, box[1] + 17 * ss], fill=INK)
        d.rectangle([box[0] + 22 * ss, box[3] - 17 * ss, box[2] - 22 * ss, box[3] - 13 * ss], fill=INK)
        d.text((c - tw / 2, c - th / 2 - tb[1]), st["text"], font=f, fill=st.get("ink", INK))
    im = im.rotate(st.get("rot", 0), resample=Image.BICUBIC, expand=True)
    bb = im.getbbox()
    im = im.crop(bb)
    return im.resize((max(1, im.width // ss), max(1, im.height // ss)), Image.LANCZOS)


# ---------------------------------------------------------------- faces
def header_band(up):
    """white XBOX 360 band of the original front, 'XBOX LIVE' painted out"""
    fx0 = round(0.5283 * 1024)
    band = up.crop((fx0, 0, 1024, BAND)).resize((W_FRONT, BAND), Image.LANCZOS)
    # paint out the right-hand logo with the plain white strip next to it (keeps the faint ring pattern off)
    lx = round((905 - fx0) / (1024 - fx0) * W_FRONT)
    clean = band.crop((lx - 150, 0, lx - 150 + 1, BAND)).resize((W_FRONT - lx, BAND))
    band.paste(clean, (lx, 0))
    return band


def make_front(p, up):
    im = Image.new("RGB", (W_FRONT, H), INK)
    art_h = H - BAND
    im.paste(pick(p["front"], W_FRONT, art_h), (0, BAND))
    # darken the bottom so the title reads (photo stays untouched above)
    sh = 330
    im.paste(Image.new("RGB", (W_FRONT, sh), INK), (0, H - sh), vgrad(W_FRONT, sh, 0, 225))
    im.paste(header_band(up), (0, 0))
    d = ImageDraw.Draw(im)
    a = p["accent"]
    # title: white, black outline, accent drop
    f, lines, lh = fit_title(d, p["title"], W_FRONT - 70, 300)
    y = H - 48 - lh * len(lines)
    for l in lines:
        d.text((38, y + 7), l, font=f, fill=a, stroke_width=6, stroke_fill=a)
        d.text((32, y), l, font=f, fill=WHITE, stroke_width=5, stroke_fill=INK)
        y += lh
    # small kind line under the band, like the publisher strip on real covers
    kf = mono(22)
    kt = p["kind"].upper()
    kw = d.textlength(kt, font=kf)
    d.rectangle([0, BAND, kw + 34, BAND + 40], fill=INK)
    d.rectangle([kw + 34, BAND, kw + 40, BAND + 40], fill=a)
    d.text((16, BAND + 8), kt, font=kf, fill=WHITE)
    # comic stamp, top right over the picture
    s = stamp(p["stamp"])
    sx = W_FRONT - s.width + (18 if p["stamp"]["kind"] == "burst" else -14)
    sy = BAND + (44 if p["stamp"]["kind"] == "burst" else 70)
    im.paste(s, (sx, sy), s)
    return im


def make_spine(p, up):
    im = Image.new("RGB", (W_SPINE, H), INK)
    sx0, sx1 = round(0.4717 * 1024), round(0.5283 * 1024)
    top_h = 230
    top = up.crop((sx0, 0, sx1, top_h)).resize((W_SPINE, top_h), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    a = p["accent"]
    im.paste(top, (0, 0))
    d.rectangle([0, top_h, W_SPINE, top_h + 6], fill=a)
    # title rotated 90 deg clockwise (reads top to bottom, like a real spine)
    tw, th = H - top_h - 90, W_SPINE - 30
    t = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    td = ImageDraw.Draw(t)
    for size in range(64, 14, -2):
        f = font(size)
        bb = td.textbbox((0, 0), p["title"].upper(), font=f)
        if bb[2] - bb[0] <= tw - 8 and bb[3] - bb[1] <= th: break
    td.text((0, (th - (bb[3] - bb[1])) / 2 - bb[1]), p["title"].upper(), font=f, fill=WHITE, stroke_width=2, stroke_fill=INK)
    t = t.rotate(-90, expand=True)
    im.paste(t, (15, top_h + 36), t)
    d.rectangle([14, H - 46, W_SPINE - 14, H - 34], fill=a)
    return im


def make_back(p, up):
    im = Image.new("RGB", (W_BACK, H), (16, 18, 16))
    d = ImageDraw.Draw(im)
    a = p["accent"]
    m = 42
    sw = W_BACK - 2 * m
    d.rectangle([0, 0, W_BACK, 10], fill=GREEN)
    d.text((m, 34), p["kind"].upper(), font=mono(26), fill=a)
    y = 82
    shots = p["shots"]
    if len(shots) >= 2:
        sh = 262
        for s in shots[:2]:
            im.paste(pick(s, sw, sh), (m, y)); d.rectangle([m - 3, y - 3, m + sw + 2, y + sh + 2], outline=a, width=3)
            y += sh + 22
    else:
        sh = 440
        im.paste(pick(shots[0], sw, sh), (m, y)); d.rectangle([m - 3, y - 3, m + sw + 2, y + sh + 2], outline=a, width=3)
        y += sh + 28
    pf = font(46, wdth=75, wght=700)
    for l in wrap(d, p["pitch"], pf, sw)[:3]:
        d.text((m, y), l, font=pf, fill=(240, 240, 230)); y += 52
    y += 14
    sf = mono(22)
    for k, v in p["spec"][:3]:
        if y > H - 150: break
        d.text((m, y), k.upper(), font=sf, fill=GREEN); d.text((m + 170, y), v, font=sf, fill=(220, 220, 210)); y += 32
    # footer bar
    by = H - 112
    d.rectangle([m, by, W_BACK - m, H - 36], fill=GREEN, outline=INK, width=3)
    ft = "CLICK AGAIN TO OPEN  ▸"
    f = mono(36)
    tw = d.textlength(ft, font=f)
    d.text(((W_BACK - tw) / 2, by + 18), ft, font=f, fill=INK)
    return im


def build(p, up):
    canvas = Image.new("RGB", (W, H), INK)
    canvas.paste(make_back(p, up), (0, 0))
    canvas.paste(make_spine(p, up), (SPX0, 0))
    canvas.paste(make_front(p, up), (SPX1, 0))
    return ImageOps.flip(canvas)          # stored flipped vertically, like the glTF texture


def blank(up):
    """neutral wrap baked into the .glb (shown only if a project cover fails to load)"""
    canvas = Image.new("RGB", (W, H), (22, 24, 22))
    canvas.paste(header_band(up), (SPX1, 0))
    sp = up.crop((round(0.4717 * 1024), 0, round(0.5283 * 1024), 230)).resize((W_SPINE, 230), Image.LANCZOS)
    canvas.paste(sp, (SPX0, 0))
    return ImageOps.flip(canvas)


def main():
    up = ImageOps.flip(Image.open(ORIG).convert("RGB"))  # upright version of the original label
    args = sys.argv[1:]
    if "--blank" in args:
        out = args[args.index("--blank") + 1]
        blank(up).resize((768, 512), Image.LANCZOS).save(out, quality=85)
        print("wrote", out); return
    (OUT / "768").mkdir(parents=True, exist_ok=True)
    only = [a for a in args if not a.startswith("--")]
    for p in P:
        if only and p["slug"] not in only: continue
        im = build(p, up)
        im.save(OUT / (p["slug"] + ".webp"), quality=84, method=6)
        # half size for the shelf (ps1.js draws the cover into a 768 px texture; caseview.js uses the full file)
        im.resize((W // 2, H // 2), Image.LANCZOS).save(OUT / "768" / (p["slug"] + ".webp"), quality=84, method=6)
        print("wrote", p["slug"])


if __name__ == "__main__":
    main()
