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
torn(P(SUNO + 'p08.jpg', (4, 4, 726, 798)), 860, name='bit-it')
torn(P(SUNO + 'p06.jpg'), 760, name='full-steam')
torn(P(SUNO + 'p04.jpg'), 760, name='blenda-maniac')
torn(P(BOARD + 'p03.jpg', (3, 3, 733, 730)), 860, name='scroll-past-your-life')
torn(P(BOARD + 'p07.jpg'), 760, name='platformer')
torn(P(SUNO + 'p09.jpg'), 760, name='kinoklip')
torn(P(SUNO + 'p02.jpg', (3, 3, 732, 900)), 760, name='kiri')
# Movement: the moon is lifted off the sky into its own file, so it can rise
m = P(SUNO + 'p14.jpg'); a = np.asarray(m, float).copy(); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]
hole = ((x - 367) / 172) ** 2 + ((y - 322) / 172) ** 2 < 1; hole &= y < 505; lum = a.max(2)
cut = np.clip(1.6 - 0 * x, 0, 1) * (((x - 366) / 161) ** 2 + ((y - 329) / 161) ** 2 < 1); cut = cut * np.clip((lum - 34) / 45, 0, 1); cut = np.where((y < 340) & (((x - 366) / 159) ** 2 + ((y - 329) / 159) ** 2 < 1), 1, cut)
al = Image.fromarray((cut * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)); mo = m.copy(); mo.putalpha(al); mo.crop((200, 162, 532, 440)).resize((430, 360), Image.LANCZOS).save(OUT + 'moon.webp', quality=84, method=6)
sky = a[20:150, 20:700].reshape(-1, 3); a[hole] = sky[rng.integers(0, len(sky), hole.sum())]
torn(Image.fromarray(a.astype('uint8')), 760, name='movement')
# Bit It: the record's label is the game itself
b = Image.open('assets/video/bit-it-poster.jpg').convert('RGB'); s = 460; b = b.crop((330, 60, 930, 660)).resize((s, s), Image.LANCZOS); k = Image.new('L', (s * 2, s * 2)); d = ImageDraw.Draw(k); d.ellipse((4, 4, 2 * s - 4, 2 * s - 4), fill=255); d.ellipse((s - 26, s - 26, s + 26, s + 26), fill=0)
b.putalpha(k.resize((s, s), Image.LANCZOS)); e = ImageDraw.Draw(b); e.ellipse((4, 4, s - 5, s - 5), outline=(233, 228, 212, 255), width=5); e.ellipse((s // 2 - 40, s // 2 - 40, s // 2 + 40, s // 2 + 40), outline=(233, 228, 212, 255), width=3); b.save(OUT + 'bit-it-label.webp', quality=86, method=6)
# the end of the page: the road, torn off at the top
torn(P(SUNO + 'p12.jpg', (0, 425, 718, 846)), 1700, sides='t', rim=16, pad=0, name='road', q=74)
