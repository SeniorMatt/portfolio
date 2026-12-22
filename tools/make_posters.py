# Bakes the surreal posters of the Projects page from his Pinterest pins: torn paper edge, grain and shadow are in the file,
# so the page has no filters to draw. Run from site-v2: python3 tools/make_posters.py ../materials/References
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
R, OUT = sys.argv[1] + '/', 'assets/img/posters/'
SUNO, BOARD = R + 'pinterest-suno-surreal/', R + 'pinterest-2027-vision-board/'
rng = np.random.default_rng(7)
def wave(n, *oct):                                  # a wandering line: big slow waves plus small teeth
    y = np.zeros(n)
    for step, amp in oct: k = max(2, n // step + 2); y += np.interp(np.arange(n), np.linspace(0, n, k), rng.uniform(-amp, amp, k))
    return y
def grain(im, s): a = np.asarray(im, float); return Image.fromarray(np.clip(a + rng.normal(0, s, a.shape[:2])[..., None], 0, 255).astype('uint8'))
def torn(im, w, sides='tblr', rim=9, pad=26, name=None, q=80):
    im = im.convert('RGB'); im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS); im = grain(im, 7); W, H = im.size
    Y, X = np.mgrid[0:H, 0:W]; outer = np.ones((H, W), bool); inner = outer.copy()
    for s in sides:
        n = W if s in 'tb' else H; o = 9 + wave(n, (90, 5), (14, 2.2), (4, 1)); i = o + np.clip(rim + wave(n, (60, 6), (11, 3), (3, 1.4)), 1.5, 26)
        d, t = {'t': (Y, X), 'b': (H - 1 - Y, X), 'l': (X, Y), 'r': (W - 1 - X, Y)}[s]; outer &= d > o[t]; inner &= d > i[t]
    paper = np.array([240, 230, 208.]) + rng.normal(0, 7, (H, W))[..., None]; a = np.where(inner[..., None], np.asarray(im, float), paper)
    al = Image.fromarray((outer * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6)); body = Image.fromarray(np.clip(a, 0, 255).astype('uint8')); body.putalpha(al)
    c = Image.new('RGBA', (W + 2 * pad, H + 2 * pad)); sh = Image.new('L', c.size); sh.paste(al.point(lambda v: v * .62), (pad, pad + 10)); c.putalpha(sh.filter(ImageFilter.GaussianBlur(11))); c.alpha_composite(body, (pad, pad))
    c.save(OUT + name + '.webp', quality=q, method=6); print(name, c.size)
P = lambda f, box=None: (lambda i: i.crop(box) if box else i)(Image.open(f).convert('RGB'))
# A game case: the collage is its cover (torn paper behind clear plastic), spine on the left. All eight are the same size.
C, SP, PAD = 760, 46, 26
def case(im, name):
    w, h = C - SP - 20, C - 20; im = grain(im.convert('RGB').resize((w, h), Image.LANCZOS), 7); Y, X = np.mgrid[0:h, 0:w]; ok = np.ones((h, w), bool); ins = ok.copy()
    for d, n in ((Y, w), (h - 1 - Y, w), (X, h), (w - 1 - X, h)):
        o = 7 + wave(n, (90, 4), (14, 2), (4, 1)); i = o + np.clip(7 + wave(n, (60, 5), (11, 3), (3, 1.2)), 1.5, 20); k = X if n == w and (d is Y or d[0, 0] == h - 1) else Y; ok &= d > o[k]; ins &= d > i[k]
    paper = np.array([240, 230, 208.]) + rng.normal(0, 7, (h, w))[..., None]; art = np.where(ins[..., None], np.asarray(im, float), paper); art = np.where(ok[..., None], art, [22, 23, 28.])
    b = Image.new('RGB', (C, C), (30, 31, 37)); d = ImageDraw.Draw(b); d.rectangle((0, 0, SP, C), fill=(20, 21, 26))
    for y in range(10, C - 10, 7): d.line((8, y, SP - 12, y), fill=(44, 46, 54), width=2)
    b.paste(Image.fromarray(np.clip(art, 0, 255).astype('uint8')), (SP + 10, 10))
    f = np.asarray(b, float); y, x = np.mgrid[0:C, 0:C]; s = x + y * .42                       # the plastic: a window's reflection and lit edges
    f += (np.exp(-((s - 330) / 62) ** 2) * 20 + np.exp(-((s - 440) / 20) ** 2) * 14)[..., None]; e = np.minimum.reduce([x, y, C - 1 - x, C - 1 - y]); f += (np.where(e < 3, 70, 0) + np.where((x > SP) & (x < SP + 4), 55, 0) + np.where((x > SP + 3) & (x < SP + 9), -14, 0))[..., None]
    k = Image.new('L', (C * 2, C * 2)); ImageDraw.Draw(k).rounded_rectangle((0, 0, 2 * C - 1, 2 * C - 1), 20, fill=255); k = k.resize((C, C), Image.LANCZOS); body = Image.fromarray(np.clip(f, 0, 255).astype('uint8')); body.putalpha(k)
    c = Image.new('RGBA', (C + 2 * PAD,) * 2); sh = Image.new('L', c.size); sh.paste(k.point(lambda v: v * .7), (PAD, PAD + 9)); c.putalpha(sh.filter(ImageFilter.GaussianBlur(11))); c.alpha_composite(body, (PAD, PAD)); c.save(OUT + name + '.webp', quality=80, method=6)
# The disc: the game printed on it, the hub and the rim from a photo of a real CD (made grey, no rainbow)
D = 620; cd = Image.open('assets/img/big-cd.webp').convert('RGBA'); cd = cd.crop(cd.getchannel('A').getbbox()).resize((D, D), Image.LANCZOS); grey = np.asarray(cd.convert('L'), float); yy, xx = np.mgrid[0:D, 0:D]; rr = np.hypot(xx - D / 2 + .5, yy - D / 2 + .5) / (D / 2)
edge = lambda r0: np.clip((rr - r0) * D / 2 + .5, 0, 1)[..., None]
def disc(im, name):
    a = np.asarray(im.convert('RGB').resize((D, D), Image.LANCZOS), float); hub = np.repeat((grey * .75 + 45)[..., None], 3, 2) * [.98, .99, 1.02]
    a = hub * (1 - edge(.335)) + a * edge(.335); a = a * (1 - edge(.965)) + np.array([176, 179, 186.]) * edge(.965); a *= 1 - .35 * np.exp(-((rr - .335) / .012) ** 2)[..., None]
    al = (1 - edge(.995)[..., 0]) * edge(.125)[..., 0]; i = Image.fromarray(np.clip(a, 0, 255).astype('uint8')); i.putalpha(Image.fromarray((al * 255).astype('uint8'))); i.save(OUT + name + '-disc.webp', quality=82, method=6)
# the disc's shadow, a small picture (a blurred box-shadow on a moving disc is slow in Firefox)
z = Image.new('L', (360, 360)); ImageDraw.Draw(z).ellipse((33, 40, 327, 334), fill=165); g = Image.new('RGBA', z.size); g.putalpha(z.filter(ImageFilter.GaussianBlur(9))); g.save(OUT + 'shade.webp', quality=70, method=6)
# the light on a disc stays where it is while the disc turns: two pairs of soft rays
an = np.arctan2(yy - D / 2, xx - D / 2); ray = sum(g * np.exp(-((np.angle(np.exp(1j * (an - c))) / w) ** 2)) for c, w, g in ((-.9, .22, 1), (2.24, .22, 1), (-.35, .09, .5), (2.79, .09, .5)))
g = Image.new('RGBA', (D, D), (255, 255, 255, 0)); g.putalpha(Image.fromarray((np.clip(ray, 0, 1) * 62 * (1 - edge(.99)[..., 0]) * edge(.135)[..., 0]).astype('uint8'))); g.save(OUT + 'light.webp', quality=70, method=6)
case(P(SUNO + 'p08.jpg', (4, 4, 726, 726)), 'bit-it'); case(P(SUNO + 'p06.jpg', (30, 0, 736, 736)), 'full-steam'); case(P(SUNO + 'p04.jpg'), 'blenda-maniac'); case(P(BOARD + 'p03.jpg', (3, 3, 733, 730)), 'scroll-past-your-life')
case(P(BOARD + 'p07.jpg'), 'platformer'); case(P(SUNO + 'p09.jpg', (0, 160, 736, 896)), 'kinoklip'); case(P(SUNO + 'p02.jpg', (3, 160, 732, 889)), 'kiri')
# Movement: the moon is lifted off the sky into its own file, so it can rise
m = P(SUNO + 'p14.jpg'); a = np.asarray(m, float).copy(); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]
hole = ((x - 367) / 172) ** 2 + ((y - 322) / 172) ** 2 < 1; hole &= y < 505; lum = a.max(2)
cut = (((x - 366) / 161) ** 2 + ((y - 329) / 161) ** 2 < 1) * np.clip((lum - 34) / 45, 0, 1); cut = np.where((y < 340) & (((x - 366) / 159) ** 2 + ((y - 329) / 159) ** 2 < 1), 1, cut)
al = Image.fromarray((cut * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)); mo = m.copy(); mo.putalpha(al); mo.crop((200, 162, 532, 440)).resize((430, 360), Image.LANCZOS).save(OUT + 'moon.webp', quality=84, method=6)
sky = a[20:150, 20:700].reshape(-1, 3); a[hole] = sky[rng.integers(0, len(sky), hole.sum())]; case(Image.fromarray(a.astype('uint8')).crop((0, 64, 736, 800)), 'movement')
sq = lambda f, x, y, s: P(f, (x, y, x + s, y + s))
l = sq(R + '../bit-it-level-frame.png', 0, 0, 720) if Image.open(R + '../bit-it-level-frame.png').height == 720 else (lambda i: i.crop((i.width - i.height, 0, i.width, i.height)))(P(R + '../bit-it-level-frame.png'))
l = l.resize((D, D), Image.LANCZOS).convert('RGBA'); lg = Image.open('assets/img/bitit-logo.webp').convert('RGBA'); lg = lg.crop(lg.getchannel('A').getbbox()); lg = lg.resize((300, round(lg.height * 300 / lg.width)), Image.LANCZOS); l.alpha_composite(lg, (D // 2 - 150, 48)); disc(l, 'bit-it')
disc(sq('assets/img/jam-steam.webp', 60, 0, 738), 'full-steam'); disc(sq('assets/img/jam-blenda.webp', 0, 0, 681), 'blenda-maniac'); disc(sq('assets/img/jam-scroll.webp', 120, 0, 534), 'scroll-past-your-life')
disc(sq('assets/video/proto-movement.jpg', 250, 0, 720), 'movement'); disc(sq('assets/video/proto-platformer.jpg', 500, 0, 720), 'platformer'); disc(sq('assets/img/kinoklip-edit.webp', 190, 0, 506), 'kinoklip'); disc(sq('assets/video/kiri.jpg', 0, 0, 720), 'kiri')
# the end of the page: the road, torn off at the top
torn(P(SUNO + 'p12.jpg', (0, 425, 718, 846)), 1700, sides='t', rim=16, pad=0, name='road', q=74)
