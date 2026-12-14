# Packs the 49 favourite-game covers (assets/img/fav/*.webp, in the order of index.html .fclip) into one picture
# for the 3D cartridges (assets/js/cartridges.js): 7 x 7 tiles of 128 x 112, each cover shown as large as fits
# (hard-edged scaling, not always a whole multiple) on a flat colour taken from the cover itself. Writes assets/img/fav/cart-atlas.webp.
# usage: python3 -I tools/build_cart_atlas.py
import re, pathlib
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
srcs = re.findall(r'class="fclip[^"]*"[^>]*><a [^>]*><img src="(assets/img/fav/[^"]+)"', html)
assert len(srcs) == 49, len(srcs)
TW, TH, COLS = 128, 112, 7
atlas = Image.new('RGB', (COLS * TW, 7 * TH), (40, 40, 44))
for i, s in enumerate(srcs):
    im = Image.open(root / s).convert('RGB')
    px = im.resize((1, 1), Image.BOX).getpixel((0, 0))
    bg = tuple(int(c * .55) for c in px)
    tile = Image.new('RGB', (TW, TH), bg)
    k = min((TW - 6) / im.width, (TH - 6) / im.height)
    big = im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST)
    tile.paste(big, ((TW - big.width) // 2, (TH - big.height) // 2))
    atlas.paste(tile, ((i % COLS) * TW, (i // COLS) * TH))
atlas.save(root / 'assets/img/fav/cart-atlas.webp', quality=92, method=6)
print('ok', len(srcs), (root / 'assets/img/fav/cart-atlas.webp').stat().st_size)
