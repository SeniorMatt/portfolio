"""Builds assets/img/covers/<slug>.webp: a custom Xbox-style DVD wrap (back | spine | front) per project.
Same layout as the Sketchfab case texture (1024 px, standard wrap, stored flipped vertically like the glTF one),
so ps1.js can swap it in as the case's texture.  Only the author's own screenshots; the green XBOX band and
the spine logo are cut from the original case texture ("Original Xbox Case Battlefront II" by quentin.cdt, CC BY).
Run: python3 tools/make_covers.py   (needs Pillow)"""
import pathlib, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageEnhance, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
A = ROOT / "assets"
ORIG = pathlib.Path.home() / "ClaudeStudio/assets/library/models/sketchfab/original-xbox-case-battlefront-ii-d5f7df54/textures/cover_baseColor.png"
OUT = A / "img/covers"
OUT.mkdir(parents=True, exist_ok=True)

# wrap rectangle inside the 1024 texture (upright coordinates), measured from the original UVs
X0, X1, Y0, Y1 = 42, 983, 55, 670
SPX0, SPX1 = 481, 541                 # spine
W_BACK, W_SPINE, W_FRONT, H = SPX0 - X0, SPX1 - SPX0, X1 - SPX1, Y1 - Y0

GREEN = (122, 190, 40)
INK = (12, 14, 12)

# slug: title, kind, accent, pitch, spec, front image, focus (x,y 0..1 of the crop), back shots
P = [
 dict(slug="bit-it", title="Bit It", kind="Steam game · in development", accent=(240, 240, 240),
      pitch="A two-player platformer in a one-bit world. You only get through together.",
      spec=[("Genre", "co-op platformer"), ("Players", "2"), ("Engine", "Godot 4 · C#")],
      img="video/bit-it-poster.jpg", focus=(0.5, 0.5), shots=["img/bitit-2.webp", "img/bitit-5.webp"]),
 dict(slug="kinoklip", title="Kinoklip", kind="Tool · open source · ★ 231", accent=(255, 150, 40),
      pitch="A GPU-accelerated video editor for Linux.",
      spec=[("Language", "C++"), ("Built with", "Qt 6 · FFmpeg"), ("Runs on", "Linux")],
      img="img/kinoklip-edit.webp", focus=(0.5, 0.5), shots=["img/kinoklip-color.webp"]),
 dict(slug="kiri", title="Kiri", kind="Tool · open source · ★ 160", accent=(90, 170, 255),
      pitch="Scrolling tiling windows for KDE Plasma 6.",
      spec=[("Style", "niri-style tiling"), ("For", "KDE Plasma 6"), ("Based on", "Karousel")],
      img="video/kiri.jpg", focus=(0.5, 0.5), shots=["video/kiri.jpg"], back_focus=(0.25, 0.5)),
 dict(slug="scroll-past-your-life", title="Scroll past your life", kind="Game jam · GMTK 2026", accent=(255, 90, 140),
      pitch="Doom-scroll for five minutes. By the end you are eighty.",
      spec=[("Jam", "GMTK 2026"), ("Team", "solo"), ("Time", "4 days")],
      img="img/jam-scroll.webp", focus=(0.5, 0.45), shots=["img/jam-scroll-2.webp"]),
 dict(slug="blenda-maniac", title="Blend’a Maniac", kind="Game jam · Juniper Dev Jam", accent=(255, 210, 40),
      pitch="You are the blender. Smash fruit, keep the juice flowing.",
      spec=[("Jam", "Juniper Dev Jam"), ("Team", "4 people"), ("Time", "7 days")],
      img="img/jam-blenda.webp", focus=(0.5, 0.45), shots=["img/jam-blenda-2.webp"]),
 dict(slug="full-steam", title="Full Steam", kind="Game jam · Jerbob’s Silly Jam", accent=(255, 120, 50),
      pitch="Run a train: scan tickets, kick out the wrong passengers.",
      spec=[("Jam", "Jerbob’s Silly Jam"), ("Time", "3 days")],
      img="img/jam-steam.webp", focus=(0.5, 0.5), shots=["img/jam-steam.webp"], back_focus=(0.5, 0.8)),
 dict(slug="movement", title="Movement", kind="Prototype", accent=(255, 70, 60),
      pitch="Fast first-person movement in the spirit of ULTRAKILL.",
      spec=[("Kind", "prototype"), ("Feel", "fast, first-person")],
      img="video/proto-movement.jpg", focus=(0.5, 0.5), shots=["video/proto-movement.jpg"], back_focus=(0.8, 0.5)),
 dict(slug="platformer", title="Platformer", kind="Prototype", accent=(80, 210, 120),
      pitch="A 3D platformer test in the spirit of Mario.",
      spec=[("Kind", "prototype"), ("Feel", "3D platforming")],
      img="video/proto-platformer.jpg", focus=(0.5, 0.5), shots=["video/proto-platformer.jpg"], back_focus=(0.2, 0.5)),
]


def font(size, cond=True):
    try:
        f = ImageFont.truetype(str(A / "fonts/bricolage.woff2"), size)
        f.set_variation_by_axes([96, 800, 75 if cond else 100])
        return f
    except Exception:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf", size)


def mono(size):  # DejaVu has the star and arrow glyphs the site mono lacks
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", size)


def cover_crop(im, w, h, focus=(0.5, 0.5)):
    im = im.convert("RGB")
    k = max(w / im.width, h / im.height)
    nw, nh = max(w, round(im.width * k)), max(h, round(im.height * k))
    im = im.resize((nw, nh), Image.LANCZOS)
    x = round((nw - w) * focus[0]); y = round((nh - h) * focus[1])
    return im.crop((x, y, x + w, y + h))


def tweak(im, c=1.08, s=1.12):  # small punch, nothing heavy
    return ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(c)).enhance(s)


def wrap(draw, text, f, maxw):
    lines, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=f) <= maxw or not cur: cur = t
        else: lines.append(cur); cur = w
    lines.append(cur)
    return lines


def fit_title(draw, text, maxw, maxh, cap=118):
    for size in range(cap, 20, -2):
        f = font(size)
        lines = wrap(draw, text.upper(), f, maxw)
        lh = size * 0.92
        if len(lines) <= 3 and lh * len(lines) <= maxh and all(draw.textlength(l, font=f) <= maxw for l in lines):
            return f, lines, lh
    return font(20), [text.upper()], 20


def title_block(img, text, box, accent, align="left"):
    """draw a big title (white, dark outline, accent drop) into box=(x,y,w,h), bottom aligned"""
    d = ImageDraw.Draw(img)
    x, y, w, h = box
    f, lines, lh = fit_title(d, text, w, h)
    ty = y + h - lh * len(lines) - lh * 0.1
    for i, l in enumerate(lines):
        px = x if align == "left" else x + (w - d.textlength(l, font=f)) / 2
        py = ty + i * lh
        d.text((px + 3, py + 4), l, font=f, fill=accent, stroke_width=4, stroke_fill=accent)
        d.text((px, py), l, font=f, fill=(255, 255, 255), stroke_width=3, stroke_fill=INK)


def load(rel):
    return Image.open(A / rel)


def make_front(p, up):
    im = Image.new("RGB", (W_FRONT, H), INK)
    band_h = 68
    band = up.crop((1082, 711, 1963, 711 + 135)).resize((W_FRONT, band_h), Image.LANCZOS)
    art_h = 408
    art = tweak(cover_crop(load(p["img"]), W_FRONT, art_h, p["focus"]))
    # lower part: the same picture, blurred and darkened, so the title sits on a calm plate
    plate = cover_crop(load(p["img"]), W_FRONT, H - band_h - art_h + 60, (0.5, 0.5)).filter(ImageFilter.GaussianBlur(14))
    plate = ImageEnhance.Brightness(plate).enhance(0.42)
    im.paste(plate, (0, band_h + art_h - 60))
    im.paste(art, (0, band_h))
    # fade the picture into the plate
    fade = Image.new("L", (W_FRONT, 60), 0)
    for yy in range(60): ImageDraw.Draw(fade).line([(0, yy), (W_FRONT, yy)], fill=int(255 * yy / 59))
    im.paste(plate.crop((0, 0, W_FRONT, 60)), (0, band_h + art_h - 60), fade)
    im.paste(band, (0, 0))
    d = ImageDraw.Draw(im)
    a = p["accent"]
    d.rectangle([0, band_h, W_FRONT, band_h + 5], fill=GREEN)
    d.rectangle([0, band_h + 5, W_FRONT, band_h + 7], fill=a)
    # kind badge on the picture, like a rating box
    kf = mono(15)
    kt = p["kind"].upper()
    kw = d.textlength(kt, font=kf)
    d.rectangle([14, band_h + 20, 14 + kw + 18, band_h + 20 + 28], fill=INK, outline=a, width=2)
    d.text((23, band_h + 25), kt, font=kf, fill=(255, 255, 255))
    title_block(im, p["title"], (20, band_h + art_h - 70, W_FRONT - 40, H - band_h - art_h + 36), a)
    # bottom: thin accent line and a tiny pixel-ish footer
    d.rectangle([0, H - 7, W_FRONT, H], fill=GREEN)
    return im


def make_spine(p, up):
    im = Image.new("RGB", (W_SPINE, H), INK)
    top = up.crop((962, 711, 1082, 711 + 250)).resize((W_SPINE, 125), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    a = p["accent"]
    d.rectangle([0, 125, W_SPINE, H], fill=tuple(int(c * 0.55) for c in a))
    d.rectangle([0, 125, W_SPINE, 129], fill=GREEN)
    im.paste(top, (0, 0))
    # title rotated 90 deg clockwise (reads top to bottom, like a real spine)
    tw, th = H - 125 - 40, W_SPINE - 10
    t = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    td = ImageDraw.Draw(t)
    for size in range(60, 14, -2):
        f = font(size)
        if td.textlength(p["title"].upper(), font=f) <= tw - 8: break
    bb = td.textbbox((0, 0), p["title"].upper(), font=f)
    td.text((0, (th - (bb[3] - bb[1])) / 2 - bb[1]), p["title"].upper(), font=f, fill=(255, 255, 255), stroke_width=2, stroke_fill=INK)
    t = t.rotate(-90, expand=True)
    im.paste(t, (5, 125 + 18), t)
    d.rectangle([0, H - 6, W_SPINE, H], fill=GREEN)
    return im


def make_back(p, up):
    im = Image.new("RGB", (W_BACK, H), INK)
    d = ImageDraw.Draw(im)
    a = p["accent"]
    d.rectangle([0, 0, W_BACK, 6], fill=GREEN)
    # header: kind line
    d.text((18, 20), p["kind"].upper(), font=mono(16), fill=a)
    d.line([(18, 46), (W_BACK - 18, 46)], fill=(60, 70, 60), width=2)
    shots = p["shots"]
    sw = W_BACK - 36
    y = 58
    if len(shots) >= 2:
        sh = 178
        for s in shots[:2]:
            img = tweak(cover_crop(load(s), sw, sh))
            im.paste(img, (18, y)); d.rectangle([18, y, 18 + sw - 1, y + sh - 1], outline=GREEN, width=2)
            y += sh + 10
    else:
        sh = 290
        img = tweak(cover_crop(load(shots[0]), sw, sh, p.get("back_focus", (0.5, 0.5))))
        im.paste(img, (18, y)); d.rectangle([18, y, 18 + sw - 1, y + sh - 1], outline=GREEN, width=2)
        y += sh + 14
    # blurb
    for l in wrap(d, p["pitch"], font(25, cond=False), sw)[:3]:
        d.text((18, y), l, font=font(25, cond=False), fill=(235, 235, 225)); y += 28
    y += 8
    if len(shots) < 2:
        sf = mono(14)
        for k, v in p["spec"][:3]:
            d.text((18, y), k.upper(), font=sf, fill=GREEN); d.text((140, y), v, font=sf, fill=(220, 220, 210)); y += 22
    # footer bar
    by = H - 62
    d.rectangle([18, by, W_BACK - 18, H - 18], fill=GREEN)
    ft = "CLICK AGAIN TO OPEN  ▸"
    f = mono(22)
    tw = d.textlength(ft, font=f)
    d.text(((W_BACK - tw) / 2, by + 11), ft, font=f, fill=INK)
    return im


def build(p, up):
    canvas = Image.new("RGB", (1024, 1024), (128, 128, 128))
    canvas.paste(make_back(p, up), (X0, Y0))
    canvas.paste(make_spine(p, up), (SPX0, Y0))
    canvas.paste(make_front(p, up), (SPX1, Y0))
    # like the original texture: the wrap sits where it is, but is stored flipped vertically
    box = (X0, Y0, X1, Y1)
    canvas.paste(ImageOps.flip(canvas.crop(box)), box)
    return canvas


def main():
    up = ImageOps.flip(Image.open(ORIG).convert("RGB"))  # upright version of the original wrap
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    for p in P:
        if only and p["slug"] not in only: continue
        c = build(p, up)
        c.save(OUT / (p["slug"] + ".webp"), quality=88, method=6)
        print("wrote", p["slug"])


if __name__ == "__main__":
    main()
