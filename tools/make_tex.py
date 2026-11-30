#!/usr/bin/env python3
"""Builds the owl cut-out (assets/3d/owl-tex.png + owl.json) from assets/img/owl.webp for assets/js/ps1.js.
Run with a python that has pillow, numpy, opencv:  python3 tools/make_tex.py"""
import json, os, sys
import numpy as np, cv2
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
OUT = os.path.join(SITE, 'assets/3d/tex')

BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], float) / 16 - 0.5

def retro(img, size, colors=32, strength=26):
    """img: PIL RGB(A). Downscale to size, ordered-dither + adaptive palette, keep alpha."""
    img = img.convert('RGBA').resize(size, Image.LANCZOS)
    a = np.array(img)
    rgb = a[..., :3].astype(float)
    h, w = rgb.shape[:2]
    bay = np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w, None]
    rgb = np.clip(rgb + bay * strength, 0, 255).astype(np.uint8)
    pal = Image.fromarray(rgb).quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
    out = np.array(pal)
    return Image.fromarray(np.dstack([out, a[..., 3]]), 'RGBA')

def warp(im, quad, size):
    src = np.float32(quad)
    dst = np.float32([[0, 0], [size[0], 0], [size[0], size[1]], [0, size[1]]])
    M = cv2.getPerspectiveTransform(src, dst)
    return cv2.warpPerspective(im, M, size, flags=cv2.INTER_AREA), M

def main():
    # --- owl: texture + outline (eroded to drop the white sticker border) ---
    ow = Image.open(os.path.join(SITE, 'assets/img/owl.webp')).convert('RGBA')
    a = np.array(ow)[..., 3]
    a = cv2.erode((a > 128).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (27, 27)))
    ow.putalpha(Image.fromarray(a))
    rgb = np.array(ow.convert('RGB')); hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(float)
    hsv[..., 1] = np.clip(hsv[..., 1] * 1.35, 0, 255); hsv[..., 2] = np.clip(hsv[..., 2] * 1.12 + 6, 0, 255)
    rgb = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB)
    ow = Image.fromarray(np.dstack([rgb, np.array(ow)[..., 3]]), 'RGBA')
    S = 512; scale = S / ow.width
    H = round(ow.height * scale)
    tex = ow.resize((S, H), Image.LANCZOS)   # real resolution, smooth alpha
    ta = np.array(tex)
    tex.save(f'{SITE}/assets/3d/owl-tex.png')
    m = (ta[..., 3] > 128).astype(np.uint8) * 255
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)
    c = cv2.approxPolyDP(c, 1.5, True)[:, 0, :].astype(float)
    for _ in range(2):  # Chaikin smoothing -> round plush silhouette
        n = np.roll(c, -1, axis=0)
        c = np.concatenate([0.75 * c + 0.25 * n, 0.25 * c + 0.75 * n]).reshape(2, -1, 2).transpose(1, 0, 2).reshape(-1, 2)
    c = np.round(c, 1)
    json.dump({'w': S, 'h': H, 'outline': c.tolist()}, open(f'{SITE}/assets/3d/owl.json', 'w'))
    print('ok; owl outline pts', len(c))

main()
