// ps1.js - low-poly PS1-look 3D objects pasted into the collage.
// Mounts: <div class="ps1" data-model="laptop|ipod|guitar|gamepad">. See ps1.css.
// One shared WebGLRenderer; each mount gets a small 2D canvas (upscaled with image-rendering: pixelated).
import * as THREE from './vendor/three.module.min.js';
import { createScreen, LCD_W } from './ipod.js';

const BASE = new URL('./', import.meta.url);
const asset = (p) => new URL('../' + p, BASE).href; // assets/<p>
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = matchMedia('(pointer: coarse)');
const TAU = Math.PI * 2;
// Clean, modern rendering by default (soft light, real-resolution textures, full DPR).
// Set window.PS1_RETRO = true before the module loads for the old PS1 look (snap, dither, pixelation).
const RETRO = !!window.PS1_RETRO;
// Pixel look (default): clean lighting and shading, rendered small and scaled up with hard pixel edges.
// Set window.PS1_PIXEL = false before the module loads for full-resolution rendering.
const PIXEL = RETRO || window.PS1_PIXEL !== false;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

// The iPod is an easter egg: hidden (ps1.css) until installer.js fires 'ipod:unlock' (the "maximise" error ->
// Eject). Remembered in localStorage, so it stays on every page after that.
try { if (localStorage.getItem('ipod') === '1') document.documentElement.classList.add('ipod-ok'); } catch (e) {}
addEventListener('ipod:unlock', () => {
  try { localStorage.setItem('ipod', '1'); } catch (e) {}
  const root = document.documentElement;
  if (root.classList.contains('ipod-ok')) return;
  root.classList.add('ipod-ok');
  if (window.SFX?.on) window.SFX.play('setup');
  if (REDUCED) return;
  for (const el of document.querySelectorAll('.ps1.ipod3d, .ipod')) {
    el.animate?.([{ transform: 'translateY(120%) rotate(8deg)' }, { transform: 'translateY(-14%) rotate(-3deg)', offset: 0.55 },
      { transform: 'translateY(4%) rotate(1deg)', offset: 0.8 }, { transform: 'none' }], { duration: 700, easing: 'steps(8, jump-end)' });
  }
});

/* ------------------------------------------------------------------ PS1 shader patch */
const BAYER = `
float ps1Bayer(vec2 p){
  ivec2 i = ivec2(mod(floor(p), 4.0));
  int idx = i.x + i.y * 4;
  float m[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.);
  return (m[idx] + 0.5) / 16.0;
}
`;
const DITHER_OPAQUE = `
  { float b = ps1Bayer(gl_FragCoord.xy);
    gl_FragColor.rgb = floor(gl_FragColor.rgb * 31.0 + (b - 0.5) * 0.85 + 0.5) / 31.0; }
`;
// shadow: stipple the blob (alpha -> ordered-dither coverage), solid pixels
const DITHER_SHADOW = `
  { float b = ps1Bayer(gl_FragCoord.xy);
    if (gl_FragColor.a * 0.6 < b * 0.95 + 0.04) discard;
    gl_FragColor.a = 0.5; }
`;

function patch(mat, snap, opt = {}) {
  if (!RETRO) return mat;
  const shadow = !!opt.shadow, affine = !!opt.affine;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = snap;
    sh.vertexShader = 'uniform vec2 uSnap;\nvarying float vAffW;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       { vec4 q = gl_Position;
         q.xy = floor(q.xy / q.w * uSnap + 0.5) / uSnap * q.w;
         gl_Position = q; }
       vAffW = gl_Position.w;
       ${affine ? '#ifdef USE_MAP\n vMapUv *= gl_Position.w;\n #endif' : ''}`);
    let fs = sh.fragmentShader;
    if (affine) fs = fs.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace(/vMapUv/g, '(vMapUv / vAffW)'));
    sh.fragmentShader = 'varying float vAffW;\n' + BAYER + fs.replace(
      '#include <dithering_fragment>', shadow ? DITHER_SHADOW : DITHER_OPAQUE);
  };
  mat.customProgramCacheKey = () => 'ps1' + (shadow ? 's' : 'o') + (affine ? 'a' : '');
  return mat;
}

/* ------------------------------------------------------------------ retro textures */
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// image/canvas -> small canvas, ordered-dither + posterize (alpha made binary when cut-out)
function retroCanvas(src, maxDim = 256, levels = 10, cut = false) {
  if (!RETRO) { maxDim = Math.max(maxDim, 1024); levels = 0; }
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  const k = Math.min(1, maxDim / Math.max(sw, sh));
  const w = Math.max(4, Math.round(sw * k)), h = Math.max(4, Math.round(sh * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  if (!levels) return c;
  const d = g.getImageData(0, 0, w, h), a = d.data, L = levels - 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, b = (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
    for (let ch = 0; ch < 3; ch++) a[i + ch] = Math.round(clamp(a[i + ch] / 255 * L + b * 0.6, 0, L)) / L * 255;
    if (cut) a[i + 3] = a[i + 3] > 128 ? 255 : 0;
  }
  g.putImageData(d, 0, 0);
  return c;
}
function nearestTex(src, wrap = false) {
  const t = new THREE.CanvasTexture(src);
  t.colorSpace = THREE.SRGBColorSpace; if (RETRO) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; } else t.anisotropy = 4;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const imgTex = (img, wrap) => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; if (RETRO) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; } else t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };

/* ------------------------------------------------------------------ helpers */
function canvasTex(w, h, filter = THREE.NearestFilter) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (RETRO) { t.minFilter = t.magFilter = filter; t.generateMipmaps = false; } else t.anisotropy = 4;
  return { c, g: c.getContext('2d'), tex: t };
}

function fitCamera(cam, halfW, halfH, aspect, lookY = 0) {
  const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const d = Math.max(halfH / t, halfW / (t * aspect));
  cam.userData.dist = d;
  cam.userData.lookY = lookY;
  cam.aspect = aspect;
  cam.updateProjectionMatrix();
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function blobShadow(snap, w, d) {
  const { tex, g } = canvasTex(64, 64, THREE.LinearFilter);
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(40,30,50,1)');
  gr.addColorStop(0.55, 'rgba(40,30,50,.6)');
  gr.addColorStop(1, 'rgba(40,30,50,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const m = patch(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: RETRO ? 1 : 0.42 }), snap, { shadow: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;
  return mesh;
}

const loadImg = (url) => new Promise((res) => {
  const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url;
});

/* ------------------------------------------------------------------ models */
// Each factory gets ctx = {snap, mat(color,opts), scene, m (mount), dirty()}
// and returns { group, update(t, dt, inp), click?(ndc), hover?(ndc), camera setup }

/* ---- LAPTOP ---- */
const APPS = ['Bit It', 'Kinoklip', 'Kiri', 'Terminal', 'Music'];
const SW = 384, BAR = 30;
let SH = 288; // set from the measured screen panel of the laptop model
const TILE = 46, TGAP = 5, TX = SW - TILE - 8, TY = 12;
const FONT_UI = 'bold 18px Tahoma, Verdana, "DejaVu Sans", sans-serif';
const FONT_MONO = 'bold 17px "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace';
const TRACKS = ["Inside of a Castle", "Everything's Aight"];

async function makeLaptop(ctx) {
  const { snap, mat, m } = ctx;
  const [gltf, iDeck, iLogo] = await Promise.all([
    loadGlb(asset('3d/models/laptop_black_boxy.glb')),
    loadImg(asset('3d/tex/web/thinkpad_t60_deck.png')),   // CC BY 2.0, Josh Carlson (Wikimedia Commons)
    loadImg(asset('3d/tex/web/thinkpad_lid_logo.png'))]); // CC0 (Wikimedia Commons)
  if (!gltf) throw new Error('laptop model missing');
  const group = new THREE.Group();
  const root = new THREE.Group();
  group.add(root);

  // plain matte-black materials on the CC-BY "Basic Laptop" mesh
  const MATTE = { mat17: 0x18191d, mat15: 0x2b2c31, mat21: 0x222328, mat4: 0x07080a };
  const scene = gltf.scene;
  const parts = {};
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const nm = o.material.name;
    parts[nm] = o;
    o.material = new THREE.MeshLambertMaterial({ color: MATTE[nm] ?? 0x1c1d21, emissive: 0x050506 });
  });
  const box0 = new THREE.Box3().setFromObject(scene), ctr0 = box0.getCenter(new THREE.Vector3()), sz0 = box0.getSize(new THREE.Vector3());
  const SC = 3.4 / sz0.x;
  const inner = new THREE.Group(); inner.add(scene); inner.scale.setScalar(SC);
  inner.position.set(-ctr0.x * SC, -box0.min.y * SC, -ctr0.z * SC);
  root.add(inner); root.updateMatrixWorld(true);
  const H = sz0.y * SC;

  // measure the display panel (the model's teal box) and cover it with the live canvas
  const worldVerts = (mesh, pick) => {
    const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal, out = [];
    const nm4 = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let k = 0; k < pos.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(mesh.matrixWorld);
      const n = new THREE.Vector3().fromBufferAttribute(nor, k).applyMatrix3(nm4).normalize();
      if (!pick || pick(n)) out.push({ v, n });
    }
    return out;
  };
  const panel = parts.mat4;
  let right = new THREE.Vector3(1, 0, 0);
  const pv = worldVerts(panel).map((p) => p.v);
  const mean = pv.reduce((q, v) => q.add(v), new THREE.Vector3()).multiplyScalar(1 / pv.length);
  let syy = 0, szz = 0, syz = 0;
  for (const v of pv) { const dy = v.y - mean.y, dz = v.z - mean.z; syy += dy * dy; szz += dz * dz; syz += dy * dz; }
  const ang = 0.5 * Math.atan2(2 * syz, syy - szz);           // principal axis in the (y,z) plane
  const up = new THREE.Vector3(0, Math.cos(ang), Math.sin(ang)); if (up.y < 0) up.negate();
  const nrm = new THREE.Vector3(0, -up.z, up.y);                  // faces the viewer (+z, up)
  if (nrm.z < 0) nrm.negate();
  let tmin = 1e9, tmax = -1e9, umin = 1e9, umax = -1e9, xmin = 1e9, xmax = -1e9;
  for (const v of pv) {
    const d = v.clone().sub(mean), t = d.dot(nrm), u = d.dot(up);
    tmin = Math.min(tmin, t); tmax = Math.max(tmax, t); umin = Math.min(umin, u); umax = Math.max(umax, u);
    xmin = Math.min(xmin, v.x); xmax = Math.max(xmax, v.x);
  }
  const w = xmax - xmin, h = umax - umin, back = -(tmax - tmin);
  const pc = mean.clone().addScaledVector(nrm, tmax).addScaledVector(up, (umax + umin) / 2);
  const cl = [];
  if (window.PS1_DEBUG) console.warn('panel', cl.length, JSON.stringify([pc, nrm, up, w, h, back, pv.length, SC].map((x) => (x.toArray ? x.toArray().map((q) => +q.toFixed(3)) : +x.toFixed(3))))); 
  const basis = new THREE.Matrix4().makeBasis(right, up, nrm);
  SH = clamp(Math.round(SW / (w / h)), 250, 340);
  const scr = canvasTex(SW, SH, THREE.LinearFilter);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.95, h * 0.94), new THREE.MeshBasicMaterial({ map: scr.tex, side: THREE.DoubleSide }));
  screen.quaternion.setFromRotationMatrix(basis);
  screen.position.copy(pc).addScaledVector(nrm, 0.004);
  root.add(screen);

  // lid logo (keyed out of the CC0 photo so only the lettering remains), small, on the lid back
  if (iLogo) {
    const lc = document.createElement('canvas'); lc.width = lc.height = 256;
    const lg = lc.getContext('2d', { willReadFrequently: true }); lg.drawImage(iLogo, 0, 0, 256, 256);
    const id = lg.getImageData(0, 0, 256, 256), a = id.data;
    for (let k = 0; k < a.length; k += 4) { const l = (a[k] + a[k + 1] + a[k + 2]) / 3; a[k + 3] = clamp((l - 95) * 6, 0, 255); }
    lg.putImageData(id, 0, 0);
    const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 4;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false, color: 0xcfcfd4 }));
    logo.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right.clone().negate(), up, nrm.clone().negate()));
    logo.position.copy(pc).addScaledVector(nrm, back - 0.01).addScaledVector(right, w * 0.2).addScaledVector(up, -h * 0.3);
    root.add(logo);
  }

  // keyboard deck: clean Commons photo of a ThinkPad deck laid over the model's keys + a red TrackPoint dot
  const keys = parts.mat15;
  const kb = new THREE.Box3().setFromObject(keys), all = new THREE.Box3().setFromObject(root);
  if (iDeck && keys) {
    const dw = (kb.max.x - kb.min.x) * 1.08, ASP = 184 / 256;
    const zBack = kb.min.z - 0.03, zFrontMax = all.max.z - 0.03;
    const dd = Math.min(dw * ASP, zFrontMax - zBack), f = dd / (dw * ASP);
    const dt = imgTex(iDeck); dt.repeat.set(1, ASP * f); dt.offset.set(0, 1 - ASP * f);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(dw, dd), new THREE.MeshLambertMaterial({ map: dt, emissive: 0x1a1a1c }));
    deck.rotation.x = -Math.PI / 2;
    const cxk = (kb.min.x + kb.max.x) / 2;
    deck.position.set(cxk, kb.max.y + 0.004, zBack + dd / 2);
    root.add(deck);
  }

  // soft contact shadow under the floating laptop
  const shadow = blobShadow(snap, 4.4, 3.2);
  shadow.position.y = -0.55;
  group.add(shadow);

  /* --- screen state --- */
  const imgs = {};
  loadImg(asset('img/bitit-1.webp')).then((i) => { imgs.bitit = i; S.dirty = true; });
  loadImg(asset('img/kinoklip-edit.webp')).then((i) => { imgs.kino = i; S.dirty = true; });
  loadImg(asset('img/bitit-logo.webp')).then((i) => { imgs.logo = i; S.dirty = true; });
  const S = { app: null, openedAt: 0, hover: null, dirty: true, version: 0, now: 0, playing: -1 };

  const g = scr.g;
  function bevel(x, y, w, h, base, hi = 'rgba(255,255,255,.7)', lo = 'rgba(0,0,0,.45)') {
    g.fillStyle = base; g.fillRect(x, y, w, h);
    g.fillStyle = hi; g.fillRect(x, y, w, 2); g.fillRect(x, y, 2, h);
    g.fillStyle = lo; g.fillRect(x, y + h - 2, w, 2); g.fillRect(x + w - 2, y, 2, h);
  }
  function cover(img, x, y, w, h) {
    if (!img) { g.fillStyle = '#223'; g.fillRect(x, y, w, h); return; }
    const s = Math.max(w / img.width, h / img.height);
    const sw = w / s, sh = h / s;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  }
  const tileRect = (i) => ({ x: TX, y: TY + i * (TILE + TGAP), w: TILE, h: TILE });
  const closeRect = { x: SW - 28, y: 3, w: 24, h: 24 };

  function icon(name, x, y, s) {
    g.save(); g.translate(x, y);
    if (name === 'Bit It') {
      if (imgs.logo) g.drawImage(imgs.logo, 5, 5, s - 10, s - 10);
      else { g.fillStyle = '#222'; g.fillRect(8, 8, s - 16, s - 16); g.fillStyle = '#7fd'; g.fillRect(14, 14, 8, 8); g.fillRect(26, 26, 8, 8); }
    } else if (name === 'Kinoklip') {
      g.fillStyle = '#16181d'; g.fillRect(6, 9, s - 12, s - 18);
      g.fillStyle = '#e9e5d8';
      for (let i = 0; i < 4; i++) { g.fillRect(9 + i * 9, 11, 5, 4); g.fillRect(9 + i * 9, s - 15, 5, 4); }
      g.fillStyle = '#e8573c'; g.fillRect(10, 19, 11, 8); g.fillStyle = '#3c9de8'; g.fillRect(24, 19, 12, 8);
    } else if (name === 'Kiri') {
      g.fillStyle = '#2b3550'; g.fillRect(5, 8, s - 10, s - 16);
      g.fillStyle = '#6fc3a0'; g.fillRect(7, 11, 10, s - 22);
      g.fillStyle = '#e9b44c'; g.fillRect(19, 11, 14, s - 22);
      g.fillStyle = '#c96a8a'; g.fillRect(35, 11, 6, s - 22);
    } else if (name === 'Terminal') {
      g.fillStyle = '#0b0f0b'; g.fillRect(5, 8, s - 10, s - 16);
      g.fillStyle = '#6fe36f'; g.font = 'bold 18px monospace'; g.fillText('>_', 9, 31);
    } else if (name === 'Music') {
      g.fillStyle = '#e9edf4'; g.fillRect(5, 8, s - 10, s - 16);
      g.fillStyle = '#2d4f8c'; g.beginPath(); g.arc(18, 30, 6, 0, TAU); g.arc(32, 27, 6, 0, TAU); g.fill();
      g.fillRect(22, 11, 3, 19); g.fillRect(36, 8, 3, 19); g.fillRect(22, 8, 17, 4);
    }
    g.restore();
  }

  function drawDesktop() {
    const gr = g.createLinearGradient(0, 0, SW * 0.6, SH);
    gr.addColorStop(0, '#47688a'); gr.addColorStop(1, '#a9bfd1');
    g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
    g.fillStyle = 'rgba(255,255,255,.07)';
    for (let y = 0; y < SH; y += 4) g.fillRect(0, y, SW, 1);
    // WM clip decor
    bevel(8, 8, 40, 40, '#9aa0aa'); g.fillStyle = '#334'; g.fillRect(18, 16, 4, 24); g.fillRect(18, 16, 12, 4); g.fillRect(26, 16, 4, 14);
    // about window
    const wx = 70, wy = 70, ww = 220, wh = 100;
    g.fillStyle = '#d8dce2'; g.fillRect(wx, wy, ww, wh);
    const tb = g.createLinearGradient(0, wy, 0, wy + 20); tb.addColorStop(0, '#3a4a78'); tb.addColorStop(1, '#1d2748');
    g.fillStyle = tb; g.fillRect(wx, wy, ww, 20);
    g.fillStyle = '#fff'; g.font = FONT_UI; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillText('ThinkPad T61', wx + 8, wy + 15);
    g.fillStyle = '#1b2230'; g.font = 'bold 19px Tahoma, Verdana, sans-serif';
    g.fillText('Linux', wx + 12, wy + 50);
    g.fillText('Window Maker', wx + 12, wy + 76);
    g.fillStyle = '#5a6a88'; g.font = 'bold 15px Tahoma, Verdana, sans-serif';
    g.fillText('click an icon  >>', wx + 12, wy + 94);
    g.strokeStyle = '#1b2230'; g.lineWidth = 2; g.strokeRect(wx + 1, wy + 1, ww - 2, wh - 2);
    // dock
    APPS.forEach((n, i) => {
      const r = tileRect(i), hv = S.hover === 't' + i;
      bevel(r.x, r.y, r.w, r.h, hv ? '#cdd6e2' : '#9ba3b0');
      icon(n, r.x, r.y, TILE);
    });
    if (S.hover && S.hover[0] === 't') {
      const n = APPS[+S.hover.slice(1)], r = tileRect(+S.hover.slice(1));
      g.font = FONT_UI; const tw = g.measureText(n).width + 12;
      g.fillStyle = '#fffbe0'; g.fillRect(r.x - tw - 6, r.y + 12, tw, 22);
      g.strokeStyle = '#222'; g.lineWidth = 1; g.strokeRect(r.x - tw - 5.5, r.y + 12.5, tw - 1, 21);
      g.fillStyle = '#111'; g.fillText(n, r.x - tw, r.y + 28);
    }
  }

  function frame(title) {
    const tb = g.createLinearGradient(0, 0, 0, BAR); tb.addColorStop(0, '#4a64a8'); tb.addColorStop(1, '#1d2a55');
    g.fillStyle = tb; g.fillRect(0, 0, SW, BAR);
    g.fillStyle = '#fff'; g.font = FONT_UI; g.textAlign = 'center'; g.fillText(title, SW / 2, 21); g.textAlign = 'left';
    const c = closeRect, hv = S.hover === 'close';
    bevel(c.x, c.y, c.w, c.h, hv ? '#ffd2cc' : '#c9ced8');
    g.strokeStyle = '#7a1010'; g.lineWidth = 3; g.beginPath();
    g.moveTo(c.x + 7, c.y + 7); g.lineTo(c.x + 17, c.y + 17); g.moveTo(c.x + 17, c.y + 7); g.lineTo(c.x + 7, c.y + 17); g.stroke();
  }

  const TERM = [
    ['c', 'matthew@t61:~$ neofetch'], ['o', 'OS      Linux'], ['o', 'WM      Window Maker'],
    ['o', 'Laptop  ThinkPad T61'], ['o', 'Editor  godot'],
    ['c', 'matthew@t61:~$ ls projects'], ['o', 'bit-it  kinoklip  kiri'], ['p', 'matthew@t61:~$ '],
  ];
  function drawTerminal(t) {
    g.fillStyle = '#0a0e0a'; g.fillRect(0, BAR, SW, SH - BAR);
    g.font = FONT_MONO; g.textBaseline = 'alphabetic';
    let clock = REDUCED ? 1e9 : t * 1000, y = BAR + 26;
    for (const [k, s] of TERM) {
      let shown = s;
      if (k === 'c') { const need = s.length * 38; if (clock < 0) shown = ''; else if (clock < need) shown = s.slice(0, Math.floor(clock / 38)); clock -= need + 260; }
      else if (k === 'o') { if (clock < 0) shown = ''; clock -= 90; }
      else if (clock < 0) shown = '';
      if (!shown) break;
      if (k === 'c' || k === 'p') {
        const pl = 'matthew@t61:~$ '.length, pre = shown.slice(0, pl), rest = shown.slice(pl);
        g.fillStyle = '#6fe36f'; g.fillText(pre, 10, y);
        g.fillStyle = '#f2f2f2'; g.fillText(rest, 10 + g.measureText(pre).width, y);
        if (k === 'p' || (k === 'c' && shown.length < s.length)) {
          if (REDUCED || Math.floor(t * 2) % 2 === 0) {
            g.fillStyle = '#f2f2f2'; g.fillRect(10 + g.measureText(shown).width + 1, y - 14, 9, 17);
          }
        }
      } else { g.fillStyle = '#c9e8c9'; g.fillText(shown, 10, y); }
      y += 24;
    }
  }

  const KC = ['#6fc3a0', '#e9b44c', '#c96a8a', '#5f9be0', '#b58be0', '#e8825a'];
  const KW = [150, 110, 190, 130, 160, 120];
  function drawKiri(t) {
    const gr = g.createLinearGradient(0, BAR, 0, SH); gr.addColorStop(0, '#1d2740'); gr.addColorStop(1, '#2d3b5e');
    g.fillStyle = gr; g.fillRect(0, BAR, SW, SH - BAR);
    const gap = 10, n = KW.length, period = 1.7;
    const cyc = REDUCED ? 2 : t / period, idx = Math.floor(cyc), f = cyc - idx;
    const e = f < 0.35 ? (1 - Math.pow(1 - f / 0.35, 3)) : 1;
    const focus = (idx % n) + e;  // fractional focus position
    // column x positions
    const xs = []; let x = 0;
    for (let i = 0; i < n; i++) { xs.push(x); x += KW[i] + gap; }
    const total = x;
    const centerOf = (fi) => { const a = Math.floor(fi) % n, b = (a + 1) % n, k = fi - Math.floor(fi);
      const ca = xs[a] + KW[a] / 2; let cb = xs[b] + KW[b] / 2; if (b < a) cb += total; return ca + (cb - ca) * k; };
    const off = SW / 2 - centerOf(focus);
    const top = BAR + 12, hh = SH - BAR - 40;
    for (let rep = -1; rep <= 1; rep++) for (let i = 0; i < n; i++) {
      const wx = xs[i] + off + rep * total;
      if (wx > SW || wx + KW[i] < 0) continue;
      const isF = i === (idx % n);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(wx + 4, top + 4, KW[i], hh);
      g.fillStyle = '#e8ecf2'; g.fillRect(wx, top, KW[i], hh);
      g.fillStyle = KC[i % KC.length]; g.fillRect(wx, top, KW[i], 20);
      g.fillStyle = 'rgba(0,0,0,.18)';
      for (let l = 0; l < 6; l++) g.fillRect(wx + 8, top + 32 + l * 20, KW[i] - 16 - ((l * 37 + i * 23) % 50), 8);
      if (isF) { g.strokeStyle = '#ffd24a'; g.lineWidth = 4; g.strokeRect(wx - 2, top - 2, KW[i] + 4, hh + 4); }
    }
    g.fillStyle = '#cfd8ea'; g.font = 'bold 15px Tahoma, Verdana, sans-serif'; g.textAlign = 'center';
    g.fillText('niri-style scrolling tiling for KDE Plasma', SW / 2, SH - 18); g.textAlign = 'left';
  }

  const rowRect = (i) => ({ x: 14, y: BAR + 22 + i * 62, w: SW - 28, h: 52 });
  function drawMusic() {
    const gr = g.createLinearGradient(0, BAR, 0, SH); gr.addColorStop(0, '#dfe8f5'); gr.addColorStop(1, '#a9bcd8');
    g.fillStyle = gr; g.fillRect(0, BAR, SW, SH - BAR);
    TRACKS.forEach((tn, i) => {
      const r = rowRect(i), hv = S.hover === 'row' + i;
      bevel(r.x, r.y, r.w, r.h, hv ? '#fff' : '#eef2f8', 'rgba(255,255,255,.9)', 'rgba(40,60,100,.5)');
      g.fillStyle = S.playing === i ? '#d8431f' : '#2d4f8c';
      g.beginPath(); g.moveTo(r.x + 14, r.y + 14); g.lineTo(r.x + 14, r.y + 38); g.lineTo(r.x + 34, r.y + 26); g.fill();
      g.fillStyle = '#18233a'; g.font = 'bold 21px Tahoma, Verdana, sans-serif'; g.textAlign = 'left';
      g.fillText(tn, r.x + 46, r.y + 33);
    });
    g.fillStyle = '#4a5c80'; g.font = 'bold 17px Tahoma, Verdana, sans-serif';
    g.fillText('click a track to play', 18, SH - 14);
  }

  function draw(t) {
    g.save(); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    if (!S.app) drawDesktop();
    else {
      frame(S.app);
      const bx = 0, by = BAR, bw = SW, bh = SH - BAR;
      if (S.app === 'Bit It') cover(imgs.bitit, bx, by, bw, bh);
      else if (S.app === 'Kinoklip') cover(imgs.kino, bx, by, bw, bh);
      else if (S.app === 'Kiri') drawKiri(t - S.openedAt);
      else if (S.app === 'Terminal') drawTerminal(t - S.openedAt);
      else if (S.app === 'Music') drawMusic();
    }
    g.restore();
    scr.tex.needsUpdate = true; S.version++;
  }

  function open(name) {
    S.app = name; S.openedAt = S.now; S.dirty = true; S.hover = null;
    window.dispatchEvent(new CustomEvent('ps1:app', { detail: { app: name, name } }));
  }
  function close() {
    S.app = null; S.dirty = true; S.hover = null;
    window.dispatchEvent(new CustomEvent('ps1:app', { detail: { app: null, name: null } }));
  }

  const ray = new THREE.Raycaster();
  function hitScreen(ndc) {
    ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), m.camera);
    const hits = ray.intersectObject(root, true);
    const h = hits[0];
    if (!h || h.object !== screen || !h.uv) return null;
    return { x: h.uv.x * SW, y: (1 - h.uv.y) * SH };
  }
  const inR = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  function zone(p) {
    if (!p) return null;
    if (!S.app) { for (let i = 0; i < APPS.length; i++) if (inR(p, tileRect(i))) return 't' + i; return null; }
    if (inR(p, { x: closeRect.x - 4, y: 0, w: closeRect.w + 8, h: BAR })) return 'close';
    if (S.app === 'Music') for (let i = 0; i < TRACKS.length; i++) if (inR(p, rowRect(i))) return 'row' + i;
    return 'any';
  }

  let lastPoll = -1;
  function pollPlaying(t) {
    if (t - lastPoll < 0.3) return; lastPoll = t;
    const title = (document.querySelector('.ipod .title')?.textContent || '').toLowerCase();
    const a = document.querySelector('.ipod audio');
    let idx = -1;
    if (a && !a.paused) idx = TRACKS.findIndex((n) => title.includes(n.toLowerCase().replace(/['’]/g, '').slice(0, 9)) || title.includes(n.toLowerCase().slice(0, 9)));
    if (idx !== S.playing) { S.playing = idx; S.dirty = true; }
  }

  const api = {
    group, camFov: 26,
    open: (n) => open(n), close,
    setup(aspect) {
      fitCamera(m.camera, 2.4, H / 2 + 0.95, aspect, H / 2 - 0.3); m.camera.userData.elev = 0.38;
    },
    update(t, dt, inp) {
      S.now = t; pollPlaying(t);
      const d = inp.drag;
      const sway = REDUCED ? 0 : Math.sin(t * 0.32) * 0.1;
      const bob = REDUCED ? 0 : Math.sin(t * 0.6) * 0.06;
      const ty = sway + inp.mx * 0.3 + d.yaw;
      group.rotation.y = damp(group.rotation.y, ty, 5, dt);
      group.rotation.x = damp(group.rotation.x, inp.my * 0.08 + d.pitch, 5, dt);
      group.rotation.z = 0;
      group.position.y = bob;
      shadow.position.y = -0.55 - bob;
      const s = 1 - bob * 0.8; shadow.scale.set(s, s, s);
      const anim = !REDUCED && (S.app === 'Kiri' || S.app === 'Terminal');
      if (S.dirty || anim) { draw(t); S.dirty = false; }
    },
    sig: () => S.version,
    busy: () => !REDUCED && (S.app === 'Kiri' || S.app === 'Terminal'),
    hover(ndc) {
      const z = zone(hitScreen(ndc));
      const key = z === 'any' ? null : z;
      if (key !== S.hover) { S.hover = key; S.dirty = true; }
      return !!key;
    },
    click(ndc) {
      const p = hitScreen(ndc); const z = zone(p);
      if (!z) return;
      if (!S.app) { if (z[0] === 't') open(APPS[+z.slice(1)]); return; }
      if (z === 'close' || z === 'any') { close(); return; }
      if (z.startsWith('row')) {
        const i = +z.slice(3);
        window.dispatchEvent(new CustomEvent('ps1:play', { detail: { index: i } }));
      }
    },
  };
  return api;
}

/* ---- IPOD ---- */
function makeIpod(ctx, glb) {
  const { snap, mat, m } = ctx;
  const group = new THREE.Group();
  const root = new THREE.Group(); group.add(root);
  // layout (procedural body by default; replaced by the measured glb box when a model is given)
  let L = { cx: 0, FZ: 0.19, lw: 0.72, lh: 0.54, ly: 0.46, wr: 0.42, wy: -0.43, bw: 1.0, bh: 1.66, bottom: -1.05, bezel: true };
  if (glb) {
    const gm = makeGlb(ctx, glb, { size: 2.4, rx: 90 });
    const pivot = gm.group.children[0]; root.add(pivot);
    const bx = new THREE.Box3().setFromObject(pivot), bw = bx.max.x - bx.min.x, bh = bx.max.y - bx.min.y;
    const lw = bw * 0.8;
    L = { cx: (bx.min.x + bx.max.x) / 2, FZ: bx.max.z + 0.004, lw, lh: lw * 0.75, ly: bx.max.y - bh * 0.235, wr: bw * 0.37, wy: bx.max.y - bh * 0.72, bw, bh, bottom: bx.min.y - 0.25, bezel: false };
  } else {
    const BW = 1.0, BH = 1.66, DEP = 0.16;
    const geo = new THREE.ExtrudeGeometry(roundedRect(BW, BH, 0.11), {
      depth: DEP, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, curveSegments: 3,
    });
    geo.translate(0, 0, -DEP / 2);
    root.add(new THREE.Mesh(geo, [mat(0xe9e9ec), mat(0x9b9ba3)]));
    const bez = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.64), mat(0x16161a));
    bez.position.set(0, 0.46, L.FZ); root.add(bez);
  }
  const FZ = L.FZ;
  const sc = canvasTex(112, 84, THREE.LinearFilter);
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(L.lw, L.lh),
    patch(new THREE.MeshBasicMaterial({ map: sc.tex }), snap));
  lcd.position.set(L.cx, L.ly, FZ + 0.004);
  // wheel
  const wc = canvasTex(128, 128);
  { const g = wc.g; g.fillStyle = '#f4f4f6'; g.beginPath(); g.arc(64, 64, 63, 0, TAU); g.fill();
    g.fillStyle = '#6a6a72'; g.font = 'bold 14px Verdana, sans-serif'; g.textAlign = 'center';
    g.fillText('MENU', 64, 20);
    g.fillRect(14, 58, 4, 12); g.beginPath(); g.moveTo(30, 54); g.lineTo(20, 64); g.lineTo(30, 74); g.fill();
    g.fillRect(110, 58, 4, 12); g.beginPath(); g.moveTo(98, 54); g.lineTo(108, 64); g.lineTo(98, 74); g.fill();
    g.beginPath(); g.moveTo(52, 104); g.lineTo(52, 118); g.lineTo(62, 111); g.fill();
    g.fillRect(66, 104, 3, 14); g.fillRect(72, 104, 3, 14); }
  const wheel = new THREE.Mesh(new THREE.CircleGeometry(L.wr, 24),
    patch(new THREE.MeshLambertMaterial({ map: wc.tex, emissive: 0x303030 }), snap));
  wheel.position.set(L.cx, L.wy, FZ);
  const cbtn = new THREE.Mesh(new THREE.CircleGeometry(L.wr * 0.36, 16), mat(0xdcdce0));
  cbtn.position.set(L.cx, L.wy, FZ + 0.006);
  root.add(lcd, wheel, cbtn);

  const shadow = blobShadow(snap, L.bw * 1.4, L.bw);
  shadow.position.set(0, L.bottom, 0); group.add(shadow);

  /* DOM sync + lcd */
  const q = (s) => document.querySelector(s);
  const st = { title: '', prog: -1, playing: false, dirty: true, version: 0, mq: 0 };
  function readDom() {
    const title = (q('.ipod .title')?.textContent || '').trim() || 'No track';
    const w = parseFloat(q('.ipod .bar i')?.style.width) || 0;
    const a = q('.ipod audio'); const playing = !!a && !a.paused;
    if (title !== st.title || Math.abs(w - st.prog) > 0.4 || playing !== st.playing) {
      if (title !== st.title) st.mq = 0;
      st.title = title; st.prog = w; st.playing = playing; st.dirty = true;
    }
  }
  function drawLcd(t) {
    const g = sc.g, W = 112, H = 84;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#e7f1fb'); gr.addColorStop(1, '#a9c8e6');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#3d6fa8'; g.fillRect(0, 0, W, 14);
    g.fillStyle = '#fff'; g.font = 'bold 10px Verdana, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText('Music', W / 2, 11);
    g.textAlign = 'left';
    g.fillStyle = '#fff';
    if (st.playing) { g.fillRect(6, 3, 3, 8); g.fillRect(11, 3, 3, 8); } else { g.beginPath(); g.moveTo(6, 3); g.lineTo(6, 11); g.lineTo(13, 7); g.fill(); }
    g.fillRect(W - 18, 4, 12, 6); g.fillRect(W - 6, 5.5, 2, 3);
    g.fillStyle = '#16314f'; g.font = 'bold 14px Verdana, sans-serif';
    const tw = g.measureText(st.title).width, avail = W - 12;
    let x = 6;
    if (tw > avail) { const span = tw - avail + 14; const p = (REDUCED ? 0 : (t * 18)) % (span + 30); x = 6 - Math.max(0, p - 15); x = Math.max(x, 6 - span); }
    g.save(); g.beginPath(); g.rect(4, 24, avail + 4, 24); g.clip(); g.fillText(st.title, x, 42); g.restore();
    g.fillStyle = '#5b7ca3'; g.font = 'bold 9px Verdana, sans-serif';
    g.fillText(st.playing ? 'NOW PLAYING' : 'PAUSED', 6, 22);
    g.fillStyle = 'rgba(22,49,79,.25)'; g.fillRect(6, 62, W - 12, 8);
    g.fillStyle = '#2f6fb5'; g.fillRect(6, 62, (W - 12) * clamp(st.prog, 0, 100) / 100, 8);
    g.strokeStyle = '#16314f'; g.lineWidth = 1; g.strokeRect(6.5, 62.5, W - 13, 7);
    sc.tex.needsUpdate = true; st.version++;
  }

  const ray = new THREE.Raycaster();
  function wheelHit(ndc) {
    ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), m.camera);
    const h = ray.intersectObject(wheel, false)[0];
    if (!h || !h.uv) return null;
    const dx = h.uv.x - 0.5, dy = h.uv.y - 0.5, r = Math.hypot(dx, dy);
    if (r < 0.19) return 'play';
    if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'prev' : 'next';
    return 'play';
  }

  let vel = 0, lastY = window.scrollY, lastT = performance.now(), swayZ = 0, swayV = 0;
  window.addEventListener('scroll', () => {
    const now = performance.now(), y = window.scrollY;
    const v = (y - lastY) / Math.max(1, now - lastT); // px/ms
    vel = clamp(vel * 0.5 + v * 0.5, -4, 4); lastY = y; lastT = now;
  }, { passive: true });

  let lastDom = 0;
  return {
    group, hitOnly: true,
    setup(aspect) { fitCamera(m.camera, L.bw * 0.72, L.bh * 0.62, aspect, 0.0); m.camera.userData.elev = 0.05; },
    update(t, dt, inp) {
      if (t - lastDom > 0.12) { readDom(); lastDom = t; }
      // scroll-velocity spring
      vel *= Math.exp(-dt * 6);
      const target = REDUCED ? 0 : clamp(vel * 0.35, -0.5, 0.5);
      const acc = (target - swayZ) * 60 - swayV * 7;
      swayV += acc * dt; swayZ += swayV * dt;
      const bob = REDUCED ? 0 : Math.sin(t * 1.1) * 0.05;
      const beat = st.playing && !REDUCED ? Math.abs(Math.sin(t * Math.PI * 1.9)) * 0.06 : 0;
      group.rotation.z = swayZ * 0.8 - inp.mx * 0.06;
      group.rotation.y = damp(group.rotation.y, inp.mx * 0.5 + swayZ * 0.5, 6, dt);
      group.rotation.x = damp(group.rotation.x, inp.my * 0.25 - clamp(vel * 0.1, -0.2, 0.2), 6, dt);
      group.position.y = bob + beat;
      const s = 1 + (beat > 0 ? beat * 0.25 : 0); group.scale.set(s, 1 / Math.sqrt(s) * (1 + beat * .1), s);
      shadow.position.y = L.bottom - bob - beat;
      const sh = 1 - (bob + beat) * 1.2; shadow.scale.set(sh, sh, sh);
      const marquee = !REDUCED && (sc.g.measureText ? true : false);
      if (st.dirty || (marquee && st.playing)) { drawLcd(t); st.dirty = false; }
    },
    sig: () => st.version,
    busy: () => (st.playing && !REDUCED) || Math.abs(swayZ) + Math.abs(swayV) + Math.abs(vel) > 1e-3,
    hover(ndc) { return !!wheelHit(ndc); },
    click(ndc) {
      const w = wheelHit(ndc); if (!w) return false;
      const b = q('.ipod .' + w); if (b) b.click();
      return true;
    },
  };
}

/* ---- IPOD (the downloaded model): drag turns it, a click picks it up, the click wheel works ----
   The screen is a copy of the model's own screen triangles with the live canvas from ipod.js on it.
   Big: the mount moves to the middle of the window over a dark layer and renders at its new size, so the
   screen's pixels land 1:1 on the canvas (about 3 CSS px each). The flight there is drawn frame by frame: the
   mount's box, the camera fit and the pixel size all go from the corner's values to the big ones, so every
   frame is a fresh render in hard pixels (no CSS transform: browsers smooth a scaled canvas while it moves). */
// ipod_sf.glb texture layout: screen face and click wheel in UV space (measured from its texture)
const IPOD_UV = { scr: [0.68, 0.99, 0, 0.25], wc: [0.207, 0.1953], wr: 0.1475, cr: 0.046 };
const IPOD_H = 1.3;   // half height of the model in world units (size 2.6)
// click wheel feedback, painted by the model's own material (no extra geometry): a soft shade follows the
// finger round the ring (uWGlow: direction in UV, strength), and a pressed button sinks in (uWPress: direction,
// strength, 1 = the centre button), darker towards its rim like a key pushed below the surface
const f3 = (x) => x.toFixed(4);
const WHEEL_FS = `
#ifdef USE_MAP
{ vec2 d = vMapUv - vec2(${f3(IPOD_UV.wc[0])}, ${f3(IPOD_UV.wc[1])}); float r = length(d);
  const float CR = ${f3(IPOD_UV.cr)}, WR = ${f3(IPOD_UV.wr)};
  if (r < WR) {
    vec2 n = d / max(r, 1e-4);
    float ring = smoothstep(CR, CR + 0.006, r) * (1.0 - smoothstep(WR - 0.008, WR, r));
    float mid = 1.0 - abs(r - (CR + WR) * 0.5) / ((WR - CR) * 0.5);
    float shade = uWGlow.z * ring * smoothstep(0.5, 1.0, dot(n, uWGlow.xy)) * (0.5 + 0.5 * mid) * 0.22;
    if (uWPress.w > 0.5) shade += uWPress.z * (1.0 - smoothstep(CR - 0.004, CR, r)) * (0.14 + 0.2 * smoothstep(CR * 0.45, CR, r));
    else shade += uWPress.z * ring * smoothstep(0.62, 0.86, dot(n, uWPress.xy)) * (0.1 + 0.16 * smoothstep(CR + 0.03, WR, r));
    gl_FragColor.rgb *= 1.0 - shade;
  }
}
#endif
`;
// snow mode (html.snow, snow.js): the iPod turns Christmas red with a green click wheel and a cream centre
// button. Only pale, grey parts of the texture are recoloured (the casing, the wheel); the dark bezel, the
// labels and the live screen keep theirs. uXmas eases 0..1 so the switch is a quick fade, not a jump.
const XMAS_FS = `
{ vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(.299, .587, .114));
  float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float pale = smoothstep(0.32, 0.55, l) * (1.0 - smoothstep(0.08, 0.2, sat));
  vec3 tint = vec3(0.74, 0.06, 0.10);
#ifdef USE_MAP
  float r2 = length(vMapUv - vec2(${f3(IPOD_UV.wc[0])}, ${f3(IPOD_UV.wc[1])}));
  if (r2 < ${f3(IPOD_UV.wr)}) tint = r2 < ${f3(IPOD_UV.cr)} ? vec3(0.98, 0.90, 0.72) : vec3(0.05, 0.46, 0.18);
#endif
  gl_FragColor.rgb = mix(c, min(tint * l * 1.12, vec3(1.0)), pale * uXmas);
}
`;
// the wheel's parts as UV directions (u grows towards MENU, v towards the back button)
const WHEEL_DIR = { menu: [1, 0], play: [-1, 0], prev: [0, 1], next: [0, -1] };

function makeIpodGlb(ctx, gltf, opt) {
  const { m } = ctx;
  const gm = makeGlb(ctx, gltf, { keep: true, size: IPOD_H * 2, sway: 0.15, ...opt });
  const group = gm.group, shadow = group.children[1];
  let body = null;
  gm.scene.traverse((o) => { if (o.isMesh && !body) body = o; });

  const ui = createScreen();
  const tex = new THREE.CanvasTexture(ui.canvas);
  // one filter for every size, so nothing switches at the ends of the flight: texels bigger than a pixel
  // (big) stay hard; smaller ones (corner) read from mip levels, each sampled hard, blended between levels
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter; tex.generateMipmaps = true;
  let ver = 0, scrW = 1, scrZ = 0;
  const wheelC = new THREE.Vector3();
  if (body) {
    const geo = body.geometry, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, I = geo.index;
    const [u0, u1, v0, v1] = IPOD_UV.scr;
    const isScr = (k) => N.getX(k) > 0.95 && U.getX(k) > u0 && U.getX(k) < u1 && U.getY(k) >= v0 && U.getY(k) < v1;
    const tri = [], n = I ? I.count : P.count, at = (t) => (I ? I.getX(t) : t);
    for (let t = 0; t < n; t += 3) { const a = at(t), b = at(t + 1), c = at(t + 2); if (isScr(a) && isScr(b) && isScr(c)) tri.push(a, b, c); }
    // front face: u runs along y and v along z (the texture is turned); gives the wheel centre
    let fx = -1e9; for (let k = 0; k < P.count; k++) if (N.getX(k) > 0.95) fx = Math.max(fx, P.getX(k));
    let lo = -1, hi = -1, lv = -1, hv = -1;
    for (let k = 0; k < P.count; k++) {
      if (N.getX(k) < 0.95 || P.getX(k) < fx - 0.01) continue;
      if (lo < 0 || U.getX(k) < U.getX(lo)) lo = k;
      if (hi < 0 || U.getX(k) > U.getX(hi)) hi = k;
      if (lv < 0 || U.getY(k) < U.getY(lv)) lv = k;
      if (hv < 0 || U.getY(k) > U.getY(hv)) hv = k;
    }
    if (lo >= 0) {
      const lerp = (a, b, f) => a + (b - a) * f;
      wheelC.set(fx, lerp(P.getY(lo), P.getY(hi), (IPOD_UV.wc[0] - U.getX(lo)) / (U.getX(hi) - U.getX(lo))),
        lerp(P.getZ(lv), P.getZ(hv), (IPOD_UV.wc[1] - U.getY(lv)) / (U.getY(hv) - U.getY(lv))));
    }
    if (tri.length) {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const k of tri) { a0 = Math.min(a0, U.getX(k)); a1 = Math.max(a1, U.getX(k)); b0 = Math.min(b0, U.getY(k)); b1 = Math.max(b1, U.getY(k)); }
      const pos = [], uv = [];
      for (const k of tri) {
        pos.push(P.getX(k) + 0.002, P.getY(k), P.getZ(k));
        uv.push((U.getX(k) - a0) / (a1 - a0), (U.getY(k) - b0) / (b1 - b0));
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const screen = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      body.add(screen);
      group.updateMatrixWorld(true);
      const sb = new THREE.Box3().setFromObject(screen);
      scrW = sb.max.x - sb.min.x; scrZ = sb.max.z;
    }
  }

  /* click wheel feedback: uniforms on the body's material, eased in update() and drawn only while they move */
  const uGlow = new THREE.Vector4(1, 0, 0, 0), uPress = new THREE.Vector4(1, 0, 0, 0);
  const isSnow = () => document.documentElement.classList.contains('snow');
  const uXmas = { value: isSnow() ? 1 : 0 };
  addEventListener('snowmode', () => {
    const to = isSnow() ? 1 : 0, from = uXmas.value, t0 = performance.now();
    const go = () => { const f = REDUCED ? 1 : Math.min(1, (performance.now() - t0) / 400); uXmas.value = from + (to - from) * f; kick(); if (f < 1) requestAnimationFrame(go); };
    go();
  });
  if (body && !Array.isArray(body.material)) {
    const bm = body.material;
    bm.onBeforeCompile = (sh) => {
      sh.uniforms.uWGlow = { value: uGlow }; sh.uniforms.uWPress = { value: uPress }; sh.uniforms.uXmas = uXmas;
      sh.fragmentShader = 'uniform vec4 uWGlow;\nuniform vec4 uWPress;\nuniform float uXmas;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + XMAS_FS + WHEEL_FS);
    };
    bm.customProgramCacheKey = () => 'ipod-wheel';
    bm.needsUpdate = true;
  }
  const secs = () => performance.now() / 1000;
  // glow angle is a screen angle (0 = right, y down); part = the pressed button, held while the finger stays
  const wfx = { a: 0.7, shown: 0.7, t: -9, part: null, t0: -9, t1: -9, held: false, on: false, sig: '' };
  function glowAt(a) { wfx.a = a; if (wfx.t < secs() - 0.4 || REDUCED) wfx.shown = a; wfx.t = secs(); kick(); }
  function glowStep(dir) {   // wheel or keys: the shade walks round the ring the way a finger would
    if (wfx.t < secs() - 0.4) wfx.a = wfx.shown = 0.7;
    glowAt(wfx.a + dir * 0.36);
  }
  function pressIn(part) { wfx.part = part; wfx.t0 = secs(); wfx.held = true; kick(); }
  function pressOut() { if (wfx.held) { wfx.held = false; wfx.t1 = Math.max(secs(), wfx.t0 + 0.08); kick(); } }
  function tapPart(part) { pressIn(part); pressOut(); }
  function wheelFx(dt) {
    const t = secs();
    let da = wfx.a - wfx.shown; da -= Math.round(da / TAU) * TAU;
    wfx.shown = REDUCED ? wfx.a : wfx.shown + da * (1 - Math.exp(-dt * 30));
    const g = clamp(1 - (t - wfx.t - 0.06) / 0.3, 0, 1);
    uGlow.set(-Math.sin(wfx.shown), -Math.cos(wfx.shown), g, 0);
    let p = 0;
    if (wfx.part) p = clamp((t - wfx.t0) / 0.04, 0, 1) * (wfx.held ? 1 : clamp(1 - (t - wfx.t1) / 0.15, 0, 1));
    if (wfx.part && !wfx.held && p === 0 && t > wfx.t1) wfx.part = null;
    const dir = WHEEL_DIR[wfx.part] || [1, 0];
    uPress.set(dir[0], dir[1], p, wfx.part === 'select' ? 1 : 0);
    wfx.on = g > 0 || !!wfx.part || Math.abs(da) > 0.01;
    const k = g.toFixed(3) + p.toFixed(3) + wfx.shown.toFixed(3);
    if (k !== wfx.sig) { wfx.sig = k; ver++; }
  }

  /* camera fits: the corner one (f = 0) leaves room to turn; the big one (f = 1) is tight around the body.
     In between (the flight) they are mixed */
  const R0 = 0.5 * Math.hypot(gm.size.x, gm.size.y, gm.size.z) * (IPOD_H * 2 / Math.max(gm.size.x, gm.size.y, gm.size.z)) * 1.12;
  const mix = (a, b, f) => a + (b - a) * f;
  function fitFor(cam, aspect, f) {
    fitCamera(cam, mix(R0, 0.86, f), mix(R0, 1.42, f), aspect, 0); cam.userData.elev = mix(0.1, 0, f);
  }
  const pc = new THREE.PerspectiveCamera(m.camera.fov, 1, 1, 40);
  function bigBox() {
    const vw = innerWidth, vh = innerHeight, pad = vw < 600 ? 12 : 28, A = 0.62;
    const h = Math.max(200, Math.min(vh - pad * 2, (vw - pad * 2) / A)), w = h * A;
    return { left: Math.round((vw - w) / 2), top: Math.round((vh - h) / 2), width: Math.round(w), height: Math.round(h) };
  }
  // render scale that puts one screen texel on one canvas pixel
  function bigScale(b) {
    if (!PIXEL) return DPR;
    fitFor(pc, b.width / b.height, 1);
    const t = Math.tan(THREE.MathUtils.degToRad(pc.fov / 2));
    const visW = 2 * (pc.userData.dist * 0.97 - scrZ) * t * (b.width / b.height);
    return LCD_W / (scrW / visW * b.width);
  }

  /* picking */
  const ray = new THREE.Raycaster();
  const pick = (ndc) => { ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), m.camera); return ray.intersectObject(gm.scene, true)[0] || null; };
  function wheelPart(h) {
    if (!h || h.object !== body || !h.uv || !h.face || h.face.normal.x < 0.9) return null;
    const du = h.uv.x - IPOD_UV.wc[0], dv = h.uv.y - IPOD_UV.wc[1], r = Math.hypot(du, dv);
    if (r > IPOD_UV.wr) return null;
    if (r < IPOD_UV.cr) return 'select';
    if (Math.abs(du) > Math.abs(dv)) return du > 0 ? 'menu' : 'play';
    return dv > 0 ? 'prev' : 'next';
  }
  function wheelScreen() {
    const v = body.localToWorld(wheelC.clone()).project(m.camera), r = m.canvas.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }

  /* open / close */
  const el = m.el, root = document.documentElement;
  let big = false, busy = false, smallScale = 0, dim = null, dimT = 0;
  function redraw() { // right after a size change: draw now, so no blank frame shows
    renderMount(m); m.dirty = true; kick();
  }
  function place(b) {
    el.classList.add('ipod-big');
    Object.assign(el.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', right: 'auto', bottom: 'auto' });
  }
  function smallRect() { // where the corner iPod sits (a hidden stand-in with the same classes)
    const p = document.createElement('div');
    p.className = 'ps1 ipod3d ps1-live'; p.style.visibility = 'hidden';
    el.after(p); const r = p.getBoundingClientRect(); p.remove();
    return r;
  }

  /* the flight between the corner (k = 0) and the middle (k = 1), one fresh render per frame. The box, the
     camera fit and the pixel size are mixed; the pixel grows from the corner's (2 CSS px) to the big one's
     (about 3), so it is the same kind of hard pixel at both ends and every step between */
  const FLY_MS = 450, SH0 = shadow.material.opacity;
  const ease = (() => {   // cubic-bezier(.16, 1, .3, 1), the old CSS easing
    const bz = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
    return (x) => { let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const md = (lo + hi) / 2; if (bz(0.16, 0.3, md) < x) lo = md; else hi = md; } return bz(1, 1, (lo + hi) / 2); };
  })();
  let fly = null, fk = 0;
  function flyAt(k) {
    const a = fly.a, b = fly.b, L = (p) => Math.round(mix(a[p], b[p], k)) + 'px';
    el.classList.add('ipod-big');
    Object.assign(el.style, { left: L('left'), top: L('top'), width: L('width'), height: L('height'), right: 'auto', bottom: 'auto' });
    fk = k;
    m.scale = 1 / mix(1 / smallScale, 1 / fly.bs, k);
    shadow.material.opacity = SH0 * (1 - k); shadow.visible = k < 1;
    m.resize();   // new box: canvas size and camera fit; the loop renders it this frame
  }
  function flyStep(now) {
    if (!fly || fly.hold) return;
    const u = Math.min(1, (now - fly.t0) / FLY_MS), e = ease(u);
    flyAt(fly.dir > 0 ? e : 1 - e);
    if (u >= 1) { const f = fly; fly = null; clearTimeout(f.timer); f.done(); }
  }
  function flyStart(dir, a, b, done) {
    fly = { dir, a, b, bs: bigScale(b), t0: performance.now(), done };
    const f = fly;   // a stalled loop (hidden tab, lost context) must never leave the iPod stuck half-way
    f.timer = setTimeout(function tick() { if (fly === f) { if (f.hold) f.timer = setTimeout(tick, 500); else flyStep(Infinity); } }, FLY_MS + 400);
    flyStep(f.t0); redraw();
  }

  function makeDim() {
    dim = document.createElement('div');
    dim.className = 'ipod-dim'; dim.hidden = true; dim.tabIndex = -1;
    dim.setAttribute('role', 'dialog'); dim.setAttribute('aria-modal', 'true');
    dim.setAttribute('aria-label', 'iPod. Up and down arrows scroll, Enter selects, Space plays or pauses, left and right skip, Backspace goes back, Escape closes.');
    dim.innerHTML = '<button type="button" class="ipod-x">Close <span>Esc</span></button>';
    document.body.appendChild(dim);
    dim.addEventListener('click', (e) => { if (e.target === dim || e.target.closest('.ipod-x')) close(); });
    dim.addEventListener('wheel', onWheel, { passive: true });
  }
  function showDim(on) {
    if (!dim) makeDim();
    clearTimeout(dimT);
    if (on) { dim.hidden = false; void dim.offsetWidth; dim.classList.add('on'); dim.focus({ preventScroll: true }); }
    else {
      dim.classList.remove('on');
      if (dim.contains(document.activeElement)) document.activeElement.blur();
      dimT = setTimeout(() => { dim.hidden = true; }, REDUCED ? 0 : 220);
    }
  }
  let wantClose = false;   // the page was scrolled while the iPod was still flying out: shut it as soon as it lands
  function open() {
    if (big || busy) return;
    wantClose = false;
    const a = el.getBoundingClientRect();
    smallScale = m.scale; big = true; busy = true;
    ui.wake();
    root.classList.add('ipod-open'); showDim(true);
    const b = bigBox();
    if (REDUCED) { shadow.visible = false; fk = 1; place(b); m.scale = bigScale(b); m.resize(); redraw(); busy = false; return; }
    flyStart(1, a, b, () => { busy = false; if (wantClose) { wantClose = false; close(); } });
  }
  function close() {
    if (!big || busy) return;
    busy = true; root.classList.remove('ipod-open'); showDim(false);
    const done = () => {
      big = false; busy = false; fk = 0;
      shadow.material.opacity = SH0; shadow.visible = true;
      el.classList.remove('ipod-big');
      for (const k of ['left', 'top', 'width', 'height', 'right', 'bottom']) el.style[k] = '';
      m.scale = smallScale; m.resize(); redraw();
    };
    if (REDUCED) { done(); return; }
    flyStart(-1, smallRect(), el.getBoundingClientRect(), done);
  }
  addEventListener('resize', () => {
    if (!big) return;
    if (fly) { if (fly.dir > 0) { fly.b = bigBox(); fly.bs = bigScale(fly.b); } else fly.a = smallRect(); return; }
    if (busy) return;
    const b = bigBox(); m.scale = bigScale(b); place(b); m.resize(); redraw();
  });

  /* mouse wheel, keys */
  let wAcc = 0, wLast = 0;
  function onWheel(e) {   // the wheel never gets trapped: it always scrolls the page, and the picked-up iPod puts itself back
    if (!big) return;
    if (busy) wantClose = true; else close();
  }
  addEventListener('keydown', (e) => {
    if (!big || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if ((k === 'Enter' || k === ' ') && e.target.closest && e.target.closest('.ipod-x')) return;
    if (k === 'Escape') close();
    else if (k === 'ArrowUp') { ui.scroll(-1); glowStep(-1); }
    else if (k === 'ArrowDown') { ui.scroll(1); glowStep(1); }
    else if (k === 'ArrowLeft') { ui.press('prev'); tapPart('prev'); }
    else if (k === 'ArrowRight') { ui.press('next'); tapPart('next'); }
    else if (k === 'Enter') { ui.press('select'); tapPart('select'); }
    else if (k === ' ' || k === 'Spacebar') { ui.press('play'); tapPart('play'); }
    else if (k === 'Backspace') { ui.press('menu'); tapPart('menu'); }
    else return;
    e.preventDefault(); kick();
  });

  return {
    group,
    setup(aspect) { fitFor(m.camera, aspect, fk); },
    update(t, dt, inp) {
      flyStep(performance.now());
      if (big && !(fly && fly.dir < 0)) {   // held still in front of you: no sway, the screen faces the camera
        const d = inp.drag;
        group.rotation.y = damp(group.rotation.y, d.yaw + inp.mx * 0.06, 6, dt);
        group.rotation.x = damp(group.rotation.x, d.pitch + inp.my * 0.04, 6, dt);
        group.position.y = damp(group.position.y, 0, 8, dt);
      } else {
        const y0 = group.position.y;
        gm.update(t, dt, inp);   // the corner's sway and lean; on the way back they damp in from the big pose
        if (fly) group.position.y = mix(y0, group.position.y, Math.min(1, dt * 8));   // the bob, too
      }
      if (ui.update(t, big)) { tex.needsUpdate = true; ver++; }
      wheelFx(dt);
    },
    sig: () => ver,
    busy: () => big || busy || ui.animating || wfx.on,
    bind(mm) {
      const c = mm.canvas;
      let down = null, hoverOn = false;
      /* the corner iPod can be dragged anywhere on the screen (mouse and touch). The move is an offset from its
         usual corner, kept in the html element's --ipx / --ipy and in localStorage; CSS turns it into translate
         for every .ipod3d that is not picked up, so the "put back" flight lands where you left it. */
      const KEY = 'ipod-pos', offs = { x: 0, y: 0 };
      const clampOff = (x, y) => {
        const r = el.getBoundingClientRect(), bl = r.left - offs.x, bt = r.top - offs.y, br = bl + r.width, bb = bt + r.height;
        return { x: clamp(x, -bl, Math.max(0, innerWidth - br)), y: clamp(y, -bt, Math.max(0, innerHeight - bb)) };
      };
      const setOff = (x, y) => {
        if (big) return;
        const o = clampOff(x, y); offs.x = o.x; offs.y = o.y;
        root.style.setProperty('--ipx', o.x + 'px'); root.style.setProperty('--ipy', o.y + 'px');
      };
      try {   // (the mount may not be laid out yet at bind time, so wait for a real size before clamping)
        const v = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (v && isFinite(v.x) && isFinite(v.y)) {
          let tries = 0;
          const restore = () => { if (el.getBoundingClientRect().width > 20 || ++tries > 120) setOff(v.x, v.y); else requestAnimationFrame(restore); };
          requestAnimationFrame(restore);
        }
      } catch (_) {}
      addEventListener('resize', () => { if (offs.x || offs.y) setOff(offs.x, offs.y); });
      if (COARSE.matches) el.style.pointerEvents = 'auto';   // a finger has no hover, so the mount itself takes the touch
      const setHover = (on) => { if (on === hoverOn) return; hoverOn = on; el.style.pointerEvents = on ? 'auto' : ''; c.style.cursor = on ? 'pointer' : ''; };
      // corner, mouse: the mount lets clicks through, except over the model itself
      addEventListener('pointermove', (e) => {
        if (big || down || e.pointerType === 'touch' || !mm.visible || mm.failed) return;
        setHover(inside(mm, e) && !!pick(ndcOf(mm, e)));
      }, { passive: true });
      // corner, touch: no hover, so a tap is caught on its way to the page
      addEventListener('click', (e) => {
        // (a finger on a phone: anywhere on the small corner mount counts, the model alone is too small to hit)
        if (big || busy || e.target === c || !mm.visible || mm.failed || !inside(mm, e)) return;
        if (!(COARSE.matches && innerWidth <= 820) && !pick(ndcOf(mm, e))) return;
        e.preventDefault(); e.stopPropagation(); open();
      }, true);
      c.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        const h = pick(ndcOf(mm, e)), part = big ? wheelPart(h) : null;
        down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, touch: e.pointerType === 'touch', hit: !!h, part, dragging: false, ang: null, turn: 0, steps: 0, ox: offs.x, oy: offs.y };
        if (part && part !== 'select') { down.wc = wheelScreen(); down.ang = Math.atan2(e.clientY - down.wc.y, e.clientX - down.wc.x); }
        if (part) pressIn(part);
        if (big) { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {} }
        mm.drag.active = false;
      });
      c.addEventListener('pointermove', (e) => {
        if (down && e.pointerId === down.id) {
          if (down.ang !== null) {   // a finger going round the wheel scrolls
            const a = Math.atan2(e.clientY - down.wc.y, e.clientX - down.wc.x);
            let da = a - down.ang; da -= Math.round(da / TAU) * TAU; down.ang = a; down.turn += da;
            const STEP = 0.36;
            while (down.turn > STEP) { ui.scroll(1); down.turn -= STEP; down.steps++; }
            while (down.turn < -STEP) { ui.scroll(-1); down.turn += STEP; down.steps++; }
            if (down.steps || Math.abs(down.turn) > 0.12) { pressOut(); glowAt(a); }   // going round: no press, the shade follows
            kick(); return;
          }
          if (!big) {   // in the corner a drag carries the iPod across the screen
            if (!down.dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > (down.touch ? 8 : 4)) {
              down.dragging = true; c.style.cursor = 'grabbing';
              try { c.setPointerCapture(e.pointerId); } catch (_) {}
            }
            if (down.dragging) { setOff(down.ox + e.clientX - down.x, down.oy + e.clientY - down.y); kick(); }
            return;
          }
          if (!down.hit) return;
          const dx = e.clientX - down.lx, dy = e.clientY - down.ly, tx = e.clientX - down.x, ty = e.clientY - down.y;
          if (!down.dragging && Math.hypot(tx, ty) > (down.touch ? 8 : 3) && (big || !down.touch || Math.abs(tx) > Math.abs(ty) * 1.2)) {
            down.dragging = true; mm.drag.active = true; c.style.cursor = 'grabbing';
            try { c.setPointerCapture(e.pointerId); } catch (_) {}
          }
          if (down.dragging) {
            const k = 0.011;
            mm.drag.yaw += dx * k; mm.drag.vyaw = dx * k * 60;
            mm.drag.pitch = clamp(mm.drag.pitch + dy * k, -0.5, 0.5);
            mm.drag.idle = 0; mm.dirty = true; kick();
          }
          down.lx = e.clientX; down.ly = e.clientY;
          return;
        }
        if (big && e.pointerType !== 'touch') { const h = pick(ndcOf(mm, e)); c.style.cursor = wheelPart(h) ? 'pointer' : (h ? 'grab' : ''); }
      });
      const end = (e) => {
        if (!down || e.pointerId !== down.id) return;
        const d = down; down = null; mm.drag.active = false;
        pressOut();
        c.style.cursor = !big && hoverOn ? 'pointer' : '';
        if (d.dragging && !big) { try { localStorage.setItem(KEY, JSON.stringify({ x: offs.x, y: offs.y })); } catch (_) {} }
        if (e.type !== 'pointerup' || d.dragging || d.steps) return;
        const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
        if (!big) { if ((d.hit || (d.touch && COARSE.matches && innerWidth <= 820)) && moved < 10) open(); return; }
        if (d.part) { ui.press(d.part); kick(); return; }
        if (!d.hit && moved < 10) close();
      };
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
      c.addEventListener('wheel', onWheel, { passive: true });
    },
    debug: { open, close, ui, wfx, glowAt, tapPart, get big() { return big; }, get flying() { return !!fly; }, freeze() { if (fly) fly.hold = true; } },
  };
}

/* ---- PHOTO CUT-OUT (guitar / gamepad) ---- */
function placeholderCutout(kind) {
  // used only when window.PS1_PLACEHOLDER is set and the real files are missing
  const w = 400, h = 1000;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const body = [[200, 470], [270, 450], [330, 520], [310, 600], [350, 680], [330, 800], [260, 860], [200, 850], [140, 860], [70, 800], [50, 680], [90, 600], [70, 520], [130, 450]];
  const neck = [[185, 470], [215, 470], [220, 120], [180, 120]];
  const head = [[170, 120], [230, 120], [240, 20], [160, 20]];
  g.fillStyle = '#b8431f'; for (const poly of [body, neck, head]) { g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); }
  g.fillStyle = '#e8d5a8'; g.fillRect(190, 140, 20, 320);
  g.fillStyle = '#222'; g.fillRect(150, 700, 100, 14); g.fillRect(150, 740, 100, 14);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#ccc'; g.fillRect(193 + i * 3, 140, 1, 600); }
  const outline = []; // convex-ish union: simple hand outline
  [[170, 20], [230, 20], [240, 120], [218, 120], [215, 450], [270, 450], [330, 520], [310, 600], [350, 680], [330, 800], [260, 860], [200, 850], [140, 860], [70, 800], [50, 680], [90, 600], [70, 520], [130, 450], [185, 450], [182, 120], [160, 120]].forEach((p) => outline.push(p));
  return { json: { w, h, outline }, img: c };
}

async function loadCutout(name) {
  try {
    const r = await fetch(asset(`3d/${name}.json`));
    if (!r.ok) throw new Error('missing');
    const json = await r.json();
    const img = await loadImg(asset(`3d/${name}-tex.png`));
    if (!img) throw new Error('no tex');
    return { json, img };
  } catch (e) {
    if (window.PS1_PLACEHOLDER && name === 'guitar') return placeholderCutout(name);
    return null;
  }
}

const CUT = {
  guitar: { H: 3.4, sway: 0.45, follow: 0.4, plush: false },
  gamepad: { H: 3.0, sway: 0.4, follow: 0.4, plush: false },
  owl: { H: 3.0, sway: 0, follow: 0.9, plush: true },
};

function makeCutout(ctx, data, name) {
  const { snap, mat, m } = ctx;
  const { json, img } = data;
  const o = CUT[name] || CUT.guitar;
  const H = o.H, k = H / json.h;
  const pts = json.outline.map(([x, y]) => new THREE.Vector2((x - json.w / 2) * k, (json.h / 2 - y) * k));
  const shape = new THREE.Shape(pts);
  const dep = H * (o.plush ? 0.16 : 0.045), bev = H * (o.plush ? 0.05 : 0.01);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: dep, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: o.plush ? 3 : 1, curveSegments: 2 });
  geo.translate(0, 0, -dep / 2);
  // photo UVs: planar from the outline's frame; extrusion walls therefore get the photo's edge colours
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (json.w * k) + 0.5, pos.getY(i) / (json.h * k) + 0.5);
  const tex = nearestTex(retroCanvas(img, 256, 10, true));
  const cap = patch(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, color: o.plush ? 0xffffff : 0xffffff, emissive: o.plush ? 0x2a2018 : 0x1a1a1a }), snap);
  const side = patch(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, color: 0xa8a8a8, emissive: o.plush ? 0x2e251c : 0x101010 }), snap);
  const mesh = new THREE.Mesh(geo, [cap, side]);
  const group = new THREE.Group();
  const root = new THREE.Group(); root.add(mesh); group.add(root);
  const shadow = blobShadow(snap, Math.max(json.w * k * 1.2, 1.6), 1.4);
  shadow.position.y = -H / 2 - 0.3; group.add(shadow);
  const wide = json.w / json.h;
  return {
    group,
    setup(aspect) { fitCamera(m.camera, Math.max(H * wide / 2, 0.9) * 1.3, H / 2 * 1.2, aspect, 0); m.camera.userData.elev = 0.03; },
    update(t, dt, inp) {
      const d = inp.drag;
      const sway = REDUCED ? 0 : Math.sin(t * 0.35) * o.sway;
      group.rotation.y = damp(group.rotation.y, sway + inp.mx * o.follow + d.yaw, 5, dt);
      group.rotation.x = damp(group.rotation.x, inp.my * 0.2 + d.pitch, 5, dt);
      const bob = REDUCED ? 0 : Math.sin(t * 0.8 + 2) * (o.plush ? 0.05 : 0.06);
      group.position.y = bob; shadow.position.y = -H / 2 - 0.3 - bob;
    },
    sig: () => 0,
  };
}

/* ---- GLB (CC0 / CC-BY models) with the same PS1 treatment ---- */
let gltfLoader = null;
async function loadGlb(url) {
  try {
    const mod = await import('./gltf.js');   // GLTFLoader + the meshopt decoder the .glb files need
    gltfLoader = gltfLoader || mod.gltfLoader();
    return await gltfLoader.loadAsync(new URL(url, document.baseURI).href);
  } catch (e) { console.warn('ps1: glb failed', url, e && (e.message || e)); return null; }
}

function makeGlb(ctx, gltf, opt = {}) {
  const { snap, m } = ctx;
  const scene = gltf.scene;
  const cache = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    const conv = (old) => {
      if (cache.has(old)) return cache.get(old);
      let map = null;
      const im = old.map?.image;
      if (window.PS1_DEBUG) console.warn('mat', old.name, !!im, im && (im.width + 'x' + im.height + ' ' + im.constructor.name), old.color && old.color.getHexString(), old.transparent, old.alphaTest, o.geometry.attributes.color ? 'vc' : '', o.geometry.attributes.uv ? 'uv' : 'nouv', o.geometry.attributes.normal ? 'n' : 'nonormal');
      if (im && (im.width || im.naturalWidth)) { map = nearestTex(retroCanvas(im, 256, 10, !!old.alphaTest || old.transparent)); map.flipY = false; map.needsUpdate = true; }
      const mm = patch(new THREE.MeshLambertMaterial({
        color: old.color ? old.color.clone() : 0xffffff, map, vertexColors: !!o.geometry.attributes.color,
        transparent: !!old.transparent, opacity: old.opacity ?? 1, alphaTest: old.alphaTest || 0, side: old.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide,
        emissive: 0x141414,
      }), snap);
      cache.set(old, mm); return mm;
    };
    const keep = (old) => {
      if (cache.has(old)) return cache.get(old);
      const mm = old.clone();
      // no environment map here: cap metalness so metal parts don't render black
      if ('metalness' in mm) mm.metalness = Math.min(mm.metalness ?? 0, 0.25);
      if (mm.map) mm.map.anisotropy = 4;
      // glass-like parts (transmission) need a scene behind them that we don't have: draw them solid
      // many downloads mark solid parts as 'blend': that breaks draw order (back faces show through)
      if (mm.transparent && (mm.opacity ?? 1) > 0.98) { mm.transparent = false; mm.depthWrite = true; if (!mm.alphaTest && mm.alphaMap == null && mm.map) mm.alphaTest = 0.5; }
      if (mm.transmission > 0) { mm.transmission = 0; mm.transparent = false; mm.opacity = 1; mm.depthWrite = true; }
      cache.set(old, mm); return mm;
    };
    const f = opt.keep ? keep : conv;
    o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material);
  });
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
  const maxD = Math.max(size.x, size.y, size.z);
  const S = (opt.size || 3.2) / maxD;
  const pivot = new THREE.Group();
  scene.position.sub(ctr);
  const inner = new THREE.Group(); inner.add(scene); inner.scale.setScalar(S);
  inner.rotation.set(THREE.MathUtils.degToRad(opt.rx || 0), THREE.MathUtils.degToRad(opt.ry || 0), THREE.MathUtils.degToRad(opt.rz || 0));
  pivot.add(inner);
  const group = new THREE.Group(); group.add(pivot);
  const R = (opt.size || 3.2) / 2;
  const shadow = blobShadow(snap, R * 2.2, R * 1.4);
  shadow.position.y = -R - 0.25; group.add(shadow);
  return {
    group, scene, inner, size,
    setup(aspect) { const rr = 0.5 * Math.hypot(size.x, size.y, size.z) * S * 1.12; fitCamera(m.camera, rr, rr, aspect, 0); m.camera.userData.elev = 0.1; },
    update(t, dt, inp) {
      const d = inp.drag;
      const sway = REDUCED ? 0 : Math.sin(t * 0.3) * (opt.sway ?? 0.4);
      group.rotation.y = damp(group.rotation.y, sway + inp.mx * 0.35 + d.yaw, 5, dt);
      group.rotation.x = damp(group.rotation.x, inp.my * 0.15 + d.pitch, 5, dt);
      const bob = REDUCED ? 0 : Math.sin(t * 0.7) * 0.05;
      group.position.y = bob; shadow.position.y = -R - 0.25 - bob;
    },
    sig: () => 0,
    hitOnly: !!opt.hitOnly,
    ...(opt.onClick ? {
      hover(ndc) { return hitsScene(m, scene, ndc); },
      click(ndc) { if (!hitsScene(m, scene, ndc)) return false; opt.onClick(); return true; },
    } : {}),
  };
}
/* ---- SHELF: a cover-flow row of Xbox 360 game cases (CC BY "Xbox 360 Game Box" by PepinoCosmico) ----
   Covers: assets/img/covers/<slug>.webp from tools/make_covers.py (1536x1024, the model's label UV layout).
   One case per <li class="card"> in the mount. Click a side case: it moves to the centre. Click the centre case:
   it turns to show its back. Click it again: the link is followed. Drag, shift+wheel, buttons and focus move the selection. */
const CASE_H = 2.4, FLOOR_Y = -CASE_H / 2 - 0.02;
const COVER_W = 768;             // cover texture width (the files are 1536 wide)
const FRONT_Y = 0;               // case front faces +z when the flip is 0 (set to Math.PI if the model faces away)
const FLOW = { gap: 2.35, step: 0.95, tilt: 1.1, zc: 0.9, zside: 1.0, zstep: 0.2 };
const dmp = (cur, target, lambda, dt) => (REDUCED ? target : damp(cur, target, lambda, dt));
// a damped spring that rests at 0: s = { x, v }, w = stiffness (rad/s), z = damping ratio. Sub-stepped so a
// slow frame (dt up to 0.1 s) stays stable; a kick SETS the velocity (never adds), so fast switching
// (wheel spam) cannot pile up a big swing or leave a queue of motion behind
const spring = () => ({ x: 0, v: 0 });
function springStep(s, w, z, dt) {
  if (!s.x && !s.v) return false;
  const n = Math.ceil(dt / 0.008), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (-w * w * s.x - 2 * z * w * s.v) * h; s.x += s.v * h; }
  if (Math.abs(s.x) < 2e-4 && Math.abs(s.v) < 4e-3) { s.x = 0; s.v = 0; }
  return true;
}
/* Shelf intro: the cases drop in one by one (centre first), land with a little bounce and settle.
   Played once per page load. Hook for scroll-driven transitions (window.PS1.shelfIntro):
     PS1.shelfIntro()        play it now (no-op once played)
     PS1.shelfIntro(p)       scrub it by hand, p = 0..1 (reversible; 1 = all cases down = done)
     PS1.shelfIntro(x, el)   only the shelf element el (or its index among the shelves); default: every shelf
   Without a call, a shelf plays by itself ~200 ms after it first scrolls into view. A scrub that stops
   short of 1 for 2 s plays the rest. Shelves built later get the last call. Reduced motion: no intro. */
const shelfIntros = [];
let introLast = null;
function shelfIntro(arg, which) {
  introLast = { arg, which };
  for (const s of shelfIntros) if (s.match(which)) s.run(arg);
}

function reflectMat(mat) {          // mirrored copy: low alpha, fading out with depth below the floor
  const mm = mat.clone();
  mm.transparent = true; mm.depthWrite = false; mm.opacity = 0.3; mm.side = THREE.DoubleSide;
  mm.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vRefY;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vRefY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'varying float vRefY;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
      `if (vRefY > ${FLOOR_Y.toFixed(3)}) discard;\n gl_FragColor.a *= pow(clamp(1.0 - (${FLOOR_Y.toFixed(3)} - vRefY) / 1.5, 0.0, 1.0), 1.6);\n#include <dithering_fragment>`);
  };
  mm.customProgramCacheKey = () => 'shelf-refl';
  return mm;
}

async function makeShelf(ctx, el) {
  const { m } = ctx;
  const links = [...el.querySelectorAll('.cards a')];
  if (!links.length) return null;
  const gltf = await loadGlb(asset('3d/models/xbox360_case.glb'));
  if (!gltf) return null;
  const raw = gltf.scene;
  const box = new THREE.Box3().setFromObject(raw);
  const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
  const S = CASE_H / size.y;
  raw.position.sub(ctr);

  // calmer light for the covers (createMount's daylight rig is made for the other models)
  m.scene.traverse((o) => {
    if (o.isAmbientLight) o.intensity = 0.75;
    else if (o.isHemisphereLight) o.intensity = 1.0;
    else if (o.isDirectionalLight) o.intensity *= 0.8;
  });

  const group = new THREE.Group();
  const mirror = new THREE.Group(); mirror.scale.y = -1; mirror.position.y = 2 * FLOOR_Y;
  group.add(mirror);
  const n = links.length;
  const cases = links.map((a, i) => {
    // pz / roll / pitch: springs for the pull-out wobble; hop / sq: the intro landing bounce and squash
    const st = { i, off: 0, flip: 0, flipT: 0, lift: 0, mats: [], parts: [], hidden: false, landed: false,
      pz: spring(), roll: spring(), pitch: spring(), hop: spring(), sq: spring() };
    for (const refl of [false, true]) {
      const body = raw.clone(true);
      body.traverse((o) => {
        if (!o.isMesh) return;
        let mm = o.material.clone();
        if ('metalness' in mm) { mm.metalness = 0; mm.roughness = Math.max(mm.roughness ?? 0.6, 0.55); }
        const isCover = mm.name === 'label';   // the paper wrap (back | spine | front); 'material' = green plastic
        if (isCover) { mm.polygonOffset = true; mm.polygonOffsetFactor = -1; mm.polygonOffsetUnits = -2; st.mats.push(mm); }
        o.material = refl ? reflectMat(mm) : mm;
        if (refl && isCover) { o.material.map = mm.map; st.mats.push(o.material); }
      });
      const inner = new THREE.Group(); inner.add(body); inner.scale.setScalar(S);
      const scaleG = new THREE.Group(); scaleG.add(inner);
      const flipG = new THREE.Group(); flipG.add(scaleG);
      const holder = new THREE.Group(); holder.add(flipG);
      holder.userData.idx = i;
      (refl ? mirror : group).add(holder);
      st.parts.push({ holder, flipG, scaleG, refl });
    }
    const shadow = blobShadow(ctx.snap, 2.2, 0.9); shadow.position.y = FLOOR_Y + 0.01; group.add(shadow); st.shadow = shadow;
    // the project's own cover; on error the model's own texture stays. The files are 1536 px wide (caseview.js
    // measures its panels in that size); the texture gets half of that, which is still more than a case ever
    // shows on screen (the mipmaps would sample that level anyway), at a quarter of the GPU memory. So the shelf
    // loads the half-size copy (covers/768/<slug>.webp, tools/make_covers.py): ~2.6x fewer bytes; the full file
    // only if that copy is missing
    const url = a.dataset.cover && new URL(a.dataset.cover, document.baseURI).href;
    const half = url && url.replace(/\/([^/]+)$/, '/768/$1');
    if (url) loadImg(half).then((img) => img || loadImg(url)).then((img) => {
      if (!img) return;
      const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.min(1, COVER_W / iw);
      const cc = document.createElement('canvas'); cc.width = Math.round(iw * k); cc.height = Math.round(ih * k);
      const cg = cc.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(img, 0, 0, cc.width, cc.height);
      const t = new THREE.CanvasTexture(cc);
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
      for (const mm of st.mats) { if (mm.map !== undefined) { mm.map = t; mm.needsUpdate = true; } }
      m.dirty = true; kick();
    });
    return st;
  });
  // the reflected copy of the cover must use the new texture as well: st.mats holds all cover materials (real + mirrored)
  const reals = cases.map((c) => c.parts[0].holder);

  // data-start="none": nothing picked yet, every case stands in one even row (on wide screens); a click opens it
  const st = parseInt(el.dataset.start ?? '', 10);
  let sel = Math.min(n - 1, Math.max(0, isFinite(st) ? st : Math.floor((n - 1) / 2)));
  let none = el.dataset.start === 'none', wide = true, rowK = none ? 1 : 0, rowGap = 1.2, rowS = 0.8;
  const inRow = () => none && wide;
  cases.forEach((c) => { c.off = c.i - (inRow() ? (n - 1) / 2 : sel); });
  let hov = -1;

  // ----- DOM: buttons + caption -----
  const ui = document.createElement('div'); ui.className = 'shelf-ui';
  ui.innerHTML = '<button type="button" class="shelf-btn prev" aria-label="Previous case">&#8249;</button>' +
    '<button type="button" class="shelf-btn next" aria-label="Next case">&#8250;</button>' +
    '<div class="shelf-cap" aria-hidden="true"><span class="k"></span><b class="t"></b><span class="hint"></span></div>';
  el.appendChild(ui);
  const bPrev = ui.querySelector('.prev'), bNext = ui.querySelector('.next');
  const capT = ui.querySelector('.t'), capK = ui.querySelector('.k'), capH = ui.querySelector('.hint');
  const textOf = (a, sel) => a.querySelector(sel)?.textContent.trim() || '';
  function refreshUi() {
    const r = inRow(), i = r ? hov : sel, a = links[i];
    ui.classList.toggle('row', r);
    capT.textContent = a ? textOf(a, '.card-title') : ''; capK.textContent = a ? textOf(a, '.card-kind') : '';
    capH.textContent = a ? 'Click to open' : 'Pick a game';
    bPrev.setAttribute('aria-disabled', sel === 0 ? 'true' : 'false');
    bNext.setAttribute('aria-disabled', sel === n - 1 ? 'true' : 'false');
  }
  function select(i) {
    i = Math.min(n - 1, Math.max(0, i));
    if (inRow()) { none = false; sel = i; refreshUi(); m.dirty = true; kick(); return; }   // leaving the row: this one comes to the middle
    if (i === sel) return;
    cases.forEach((c) => { c.flipT = 0; });
    if (!REDUCED) {
      // the new case is pulled off the shelf towards the viewer and wobbles as it settles; the old one
      // is pushed back into the row and bumps against it
      const dir = Math.sign(i - sel), a = cases[i], b = cases[sel];
      a.pz.v = 7.5; a.roll.v = dir * 2.5; a.pitch.v = 1.75;   // peaks: ~0.17 out, ~4 deg roll, ~3 deg tip
      b.pz.v = -5; b.roll.v = -dir * 1.2;
    }
    sel = i; refreshUi(); m.dirty = true; kick();
  }
  function turn(on) { cases[sel].flipT = on ? Math.PI : 0; refreshUi(); m.dirty = true; kick(); }
  function click(i) {
    if (i < 0) return;
    el.closest('.shelf-group')?.classList.add('touched');   // hides the "CLICK!" sticker for good
    if (inRow()) { openCase(i); return; }   // the row: one click opens any case
    if (i !== sel) { select(i); return; }
    openCase(sel);
  }
  // the case's box on screen (CSS px), for caseview.js: its paper copy starts exactly where the 3D case is
  const _b = new THREE.Box3(), _p = new THREE.Vector3();
  function caseRect(i) {
    const r = el.getBoundingClientRect();
    _b.setFromObject(cases[i].parts[0].holder);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 8; k++) {
      _p.set(k & 1 ? _b.max.x : _b.min.x, k & 2 ? _b.max.y : _b.min.y, k & 4 ? _b.max.z : _b.min.z).project(m.camera);
      const x = r.left + (_p.x + 1) / 2 * r.width, y = r.top + (1 - _p.y) / 2 * r.height;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  }
  el.pxHoles = () => cases.filter((c) => !c.hidden).map((c) => caseRect(c.i));   // pxfield.js never draws over a case
  function hideCase(i, h) {
    cases[i].hidden = h;   // update() sets the visibility (the intro hides cases too)
    for (const p of cases[i].parts) p.holder.visible = !h;
    cases[i].shadow.visible = !h; m.dirty = true; kick();
  }
  function settle(c) { for (const s of [c.pz, c.roll, c.pitch, c.hop, c.sq]) { s.x = 0; s.v = 0; } }
  function openCase(i) {
    const a = links[i];
    // the hand-over pose is the resting one: any wobble left is dropped (caseRect measures the case)
    settle(cases[i]); m.model?.update?.(performance.now() / 1000, 0, m.inp);
    if (!window.CaseView) { a.click(); return; }
    window.CaseView.open(a, { rect: () => caseRect(i), hide: (h) => hideCase(i, h) });
  }
  // caseview.js: pulling an open page sideways opens the next case; it asks here for that case's place on the shelf
  window.ShelfOpts = window.ShelfOpts || new Map();
  links.forEach((a, i) => window.ShelfOpts.set(a, () => {
    if (i !== sel) { sel = i; refreshUi(); m.dirty = true; kick(); }
    settle(cases[i]);
    return { rect: () => caseRect(i), hide: (h) => hideCase(i, h) };
  }));
  bPrev.addEventListener('click', () => select(sel - 1));
  bNext.addEventListener('click', () => select(sel + 1));
  el.addEventListener('focusin', (e) => {
    const a = e.target.closest && e.target.closest('.cards a');
    if (a) { el.classList.add('shelf-focus'); select(links.indexOf(a)); }
  });
  el.addEventListener('focusout', (e) => { if (e.target.closest && e.target.closest('.cards a')) el.classList.remove('shelf-focus'); });
  refreshUi();
  el.classList.add('shelf-3d');

  let step = FLOW.step, busy = false;
  // ----- intro (see shelfIntro above): t = seconds into it; each case starts c.at s in and drops for DROP s
  const DROP = 0.24, GAP = 0.085, SETTLE = 0.45, HIGH = 0.55;   // the centre case nearly fills the canvas height: a short drop
  const intro = { state: REDUCED ? 'done' : 'wait', t: 0, ext: false, lastExt: 0, len: 0 };
  function order() {   // centre case first, then outwards, the right one of each pair a beat earlier
    cases.forEach((c) => { const d = c.i - sel; c.at = (Math.abs(d) * 2 - (d > 0 ? 1 : 0)) * GAP * 0.5 + (d ? GAP * 0.5 : 0); });
    intro.len = Math.max(...cases.map((c) => c.at)) + DROP;
  }
  order();
  function introRun(arg) {
    if (intro.state === 'done') return;
    if (intro.state === 'wait') order();
    intro.ext = true;
    if (typeof arg === 'number' && isFinite(arg)) {
      intro.state = 'scrub'; intro.lastExt = performance.now();
      intro.t = clamp(arg, 0, 1) * intro.len;
      if (arg >= 1) intro.state = 'play';   // the last bounces still play out, then it is done
    } else intro.state = 'play';
    m.dirty = true; kick();
  }
  if (!REDUCED) {
    const all = () => [...document.querySelectorAll('.shelf[data-model="shelf"]')];
    shelfIntros.push({ run: introRun, match: (w) => w == null || w === el || (typeof w === 'number' && all()[w] === el) });
    if (introLast && shelfIntros[shelfIntros.length - 1].match(introLast.which)) introRun(introLast.arg);
    // nobody drives it: play it ~200 ms after the shelf first shows (a third of it in view)
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setTimeout(() => { if (!intro.ext && intro.state === 'wait') { order(); intro.state = 'play'; m.dirty = true; kick(); } }, 200);
    }, { threshold: 0.35 });
    io.observe(el);
    // and again every time it comes back: once the shelf is fully off screen the cases are lifted off, and when a
    // third of it is back in view they pop in and drop onto the shelf again
    let away = false;
    if (!window.SITE || window.SITE.pop) new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting && intro.state === 'done') { away = true; intro.state = 'wait'; intro.t = 0; intro.ext = false; m.dirty = true; }
        else if (away && e.intersectionRatio >= 0.35 && intro.state === 'wait') { away = false; order(); intro.state = 'play'; m.dirty = true; kick(); }
      }
    }, { threshold: [0, 0.35] }).observe(el);
  }
  // reflections live on layer 1: renderMount draws them in a separate, chunkier pass
  mirror.traverse((o) => o.layers.set(1));
  m.scene.traverse((o) => { if (o.isLight) o.layers.enable(1); });
  // where the cases are on screen, for fx.js: the Work background swirls under each case. Kept in page
  // coordinates and turned into screen ones when fx.js reads them, so they follow the scroll exactly
  // between two updates (an idle shelf updates 12 times a second)
  const warp = { t: 0, doc: [], get pts() { const sx = scrollX, sy = scrollY; return this.doc.map((p) => ({ x: p.x - sx, y: p.y - sy, r: p.r, s: p.s })); } };
  const _v = new THREE.Vector3();
  (window.PS1warp = window.PS1warp || []).push(warp);
  // the row: every case the same size, evenly spaced, facing you
  const mixRow = (L, off, k) => ({ x: L.x + (off * rowGap - L.x) * k, z: L.z + (FLOW.zc - FLOW.zside - L.z) * k,
    s: L.s + (rowS - L.s) * k, tilt: L.tilt * (1 - k), dy: -(L.s - rowS) * k * ROWDY });
  const ROWDY = 1.1;   // a smaller case keeps its bottom on the floor (it scales about its middle)
  const lerpFlow = (off) => {
    const a = Math.abs(off), sg = Math.sign(off), c = Math.min(a, 1), far = Math.max(0, a - 1);
    return { x: sg * (c * FLOW.gap + far * step), z: FLOW.zc - c * FLOW.zside - far * FLOW.zstep,
      s: 1.12 - 0.17 * c, tilt: -sg * c * FLOW.tilt };
  };

  return {
    group,
    setup(aspect) {
      // phones (a tall-ish shelf): frame tighter, so the picked case is bigger and its neighbours only peek in
      fitCamera(m.camera, aspect < 1.4 ? 2.3 : 2.9, 1.95, aspect, -0.3); m.camera.userData.elev = 0.05;
      // the shelf runs across the whole window: spread the side cases so the 4th one out reaches the
      // window's edge and the rest are cut off by it (narrow screens keep the tight stack)
      step = Math.min(2.2, Math.max(FLOW.step, (Math.max(2.9, 1.95 * aspect) * 1.08 - FLOW.gap) / 3));
      wide = aspect >= 1.4;
      rowGap = Math.min(1.55, Math.max(2.9, 1.95 * aspect) * 2 * 0.86 / n); rowS = Math.min(0.9, rowGap / 1.55 * 0.86);
    },
    update(t, dt) {
      let moved = false;
      // the intro clock: plays by itself, or follows shelfIntro(p); a scrub left hanging plays the rest
      if (intro.state === 'scrub' && performance.now() - intro.lastExt > 2000) intro.state = 'play';
      if (intro.state === 'play') intro.t += dt;
      if (intro.state === 'play' && intro.t >= intro.len + SETTLE) { intro.state = 'done'; delete el.dataset.deal; }
      const intro_on = intro.state !== 'done';
      const rect = rectOf(m), ox = rect.left + rect.sx, oy = rect.top + rect.sy;
      warp.t = performance.now(); warp.doc.length = 0;
      const k0 = rowK; rowK = dmp(rowK, inRow() ? 1 : 0, 9, dt); if (Math.abs(rowK - (inRow() ? 1 : 0)) < 1e-3) rowK = inRow() ? 1 : 0;
      if (rowK !== k0) moved = true;
      for (const c of cases) {
        const o0 = c.off, f0 = c.flip, l0 = c.lift;
        const tgt = c.i - (inRow() ? (n - 1) / 2 : sel);
        c.off = dmp(c.off, tgt, 9, dt);
        c.flip = dmp(c.flip, c.flipT, 7, dt);
        c.lift = dmp(c.lift, hov === c.i && (inRow() || c.i !== sel) ? 1 : (hov === c.i ? 0.5 : 0), 14, dt);
        if (Math.abs(c.off - tgt) < 1e-3) c.off = tgt;
        if (Math.abs(c.flip - c.flipT) < 1e-3) c.flip = c.flipT;
        if (c.off !== o0 || c.flip !== f0 || c.lift !== l0) moved = true;
        // intro: u <= 0 not there yet, 0..DROP popping in and falling (gravity), then landed
        const u = intro_on ? intro.t - c.at : Infinity, fall = clamp(u / DROP, 0, 1);
        if (intro_on && u >= DROP && !c.landed) {   // touch down: a small hop, a squash and a rock
          c.landed = true; c.hop.v = 3.2; c.sq.v = -5; c.roll.v = (c.i % 2 ? 1 : -1) * 1.4;
        } else if (u < DROP && c.landed) { c.landed = false; settle(c); }   // scrubbed back up
        // springs: pull-out / push-in (z), the wobble (roll + pitch), the landing hop + squash
        if (springStep(c.pz, 20, 0.42, dt) | springStep(c.roll, 24, 0.3, dt) | springStep(c.pitch, 22, 0.36, dt) |
            springStep(c.hop, 26, 0.18, dt) | springStep(c.sq, 30, 0.35, dt)) moved = true;
        const flat = 1 - c.flip / Math.PI;   // a turned case (about to open) holds still
        const roll = c.roll.x * flat, pitch = c.pitch.x * flat;
        const L = rowK > 0 ? mixRow(lerpFlow(c.off), c.off, rowK) : lerpFlow(c.off);
        const mid = 1 - Math.min(1, Math.abs(c.off));
        const sway = REDUCED ? 0 : Math.sin(t * 0.7) * 0.05 * mid * (1 - c.flip / Math.PI);
        const bob = REDUCED ? 0 : (1 + Math.sin(t * 0.9)) * 0.0125 * mid;   // never below the floor (no fighting with the shadow / reflection)
        // the row: every case floats on its own beat, a wave running along the shelf, and turns a little
        const wv = REDUCED ? 0 : rowK * flat, rb = wv * (1 + Math.sin(t * 1.7 - c.i * 0.85)) * 0.02, ry = wv * Math.sin(t * 1.1 - c.i * 0.7) * 0.07;
        const q = c.sq.x * 0.6;   // squash: flatter and wider on landing (y keeps its bottom on the floor)
        // a rolled case rocks on its bottom edge: lifted about as much as its low corner would sink (the centre case
        // nearly touches the canvas top, so no more than that); the hop is |x| (a ball's bounce)
        const y = (L.dy || 0) + c.lift * 0.12 + bob + rb + Math.abs(Math.sin(roll)) * 0.55 * L.s +
          Math.abs(c.hop.x) + q * 1.2 * L.s + (1 - fall * fall) * HIGH;
        const z = L.z + c.pz.x * 0.75;
        const spin = (1 - fall) * (1 - fall) * 0.5 * (c.i - sel >= 0 ? 1 : -1);
        const show = !c.hidden && u > 0;
        const grow = 0.5 + 0.5 * (1 - (1 - fall) * (1 - fall));   // pops in small, full size on landing
        for (const p of c.parts) {
          p.holder.visible = show;
          p.holder.position.set(L.x, y, z);
          p.holder.rotation.set(pitch, L.tilt + sway + spin + ry, roll);
          p.flipG.rotation.y = FRONT_Y + c.flip;
          p.scaleG.scale.set(L.s * grow * (1 - q * 0.5), L.s * grow * (1 + q + 0.08 * (1 - fall)), L.s * grow * (1 - q * 0.5));
        }
        c.shadow.visible = show;
        c.shadow.position.x = L.x; c.shadow.position.z = z;
        _v.set(L.x, y - 0.25, z).project(m.camera);
        if (show && _v.x > -1.4 && _v.x < 1.4) warp.doc.push({
          x: ox + (_v.x + 1) / 2 * rect.width, y: oy + (1 - _v.y) / 2 * rect.height,
          r: rect.height * 0.3 * L.s, s: (0.55 + 0.45 * mid + c.lift * 0.6 + Math.abs(c.hop.x) * 3 + Math.max(0, c.pz.x) * 2) * fall,
        });
        c.shadow.scale.setScalar(L.s * Math.max(0.2, 1 - y * 1.5) * grow);
      }
      // full frame rate only while cases slide, turn, lift, wobble or drop in; the idle sway of the middle case is
      // drawn on the loop's 12 fps ticks (nothing to draw while the cases wait for the intro)
      busy = moved || intro.state === 'play' || intro.state === 'scrub';
      if (busy || (!REDUCED && intro.state !== 'wait')) m.dirty = true;
    },
    sig: () => 0,
    busy: () => busy,
    follow: false,
    refl: true,
    bind(mm) {
      const c = mm.canvas;
      c.style.touchAction = 'pan-y';
      const pick = (e) => {
        _ray.setFromCamera(ndcOf(mm, e), mm.camera);
        const h = _ray.intersectObjects(reals, true)[0];
        if (!h) return -1;
        let o = h.object; while (o && o.userData.idx === undefined) o = o.parent;
        return o ? o.userData.idx : -1;
      };
      let down = null, acc = 0, lastWheel = 0, wx = 0;
      this.debug.pick = pick;
      c.addEventListener('pointerdown', (e) => { down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, dragging: false, touch: e.pointerType === 'touch' }; acc = 0; });
      c.addEventListener('pointermove', (e) => {
        if (down && e.pointerId === down.id) {
          const dx = e.clientX - down.lx; down.lx = e.clientX;
          const tx = e.clientX - down.x, ty = e.clientY - down.y;
          if (!down.dragging && !inRow() && Math.hypot(tx, ty) > (down.touch ? 8 : 5) && (!down.touch || Math.abs(tx) > Math.abs(ty) * 1.2)) {
            down.dragging = true; c.style.cursor = 'grabbing'; try { c.setPointerCapture(e.pointerId); } catch (_) {}
          }
          if (down.dragging) {
            acc += dx; const step = Math.max(36, mm.w * 0.07);
            while (acc > step) { select(sel - 1); acc -= step; }
            while (acc < -step) { select(sel + 1); acc += step; }
          }
          return;
        }
        if (e.pointerType === 'touch') return;
        const i = pick(e);
        if (i !== hov) { hov = i; mm.dirty = true; kick(); if (inRow()) refreshUi(); }
        c.style.cursor = i >= 0 ? 'pointer' : 'grab';
      });
      const end = (e) => {
        if (!down || e.pointerId !== down.id) return;
        const was = down; down = null; c.style.cursor = '';
        if (!was.dragging && e.type === 'pointerup') click(pick(e));
      };
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
      c.addEventListener('pointerleave', () => { if (hov !== -1) { hov = -1; mm.dirty = true; kick(); if (inRow()) refreshUi(); } if (!down) c.style.cursor = ''; });
      c.addEventListener('wheel', (e) => {
        // the row shows every case, so the wheel never moves it (a touchpad's sideways drift used to throw the
        // shelf out of the row while you scrolled the page); off the row a real sideways swipe is needed
        if (inRow() || !(e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 2)) return;
        e.preventDefault();
        wx += e.deltaX || e.deltaY; if (Math.abs(wx) < 40) return;
        const now = performance.now(); if (now - lastWheel < 140) return; lastWheel = now;
        select(sel + (wx > 0 ? 1 : -1)); wx = 0;
      }, { passive: false });
    },
    debug: { select, turn, get sel() { return sel; }, cases, intro },
  };
}
const _ray = new THREE.Raycaster();
function hitsScene(m, scene, ndc) {
  if (!ndc) return false;
  _ray.setFromCamera(ndc, m.camera);
  return _ray.intersectObject(scene, true).length > 0;
}

/* ------------------------------------------------------------------ renderer + mounts */
let renderer = null;
const mounts = [];
const mouse = { x: null, y: null };
let hoverHtml = false;

function initRenderer() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: !PIXEL, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) return false;
    renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: !PIXEL });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setScissorTest(true);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); mounts.forEach((mm) => { mm.el.classList.remove('ps1-live', 'shelf-3d'); mm.live = false; mm.failed = true; mm.visible = false; }); document.documentElement.classList.remove('ps1-ipod-on'); });
    return true;
  } catch (e) { return false; }
}

const SCALE = RETRO ? { laptop: 0.7, ipod: 0.8, guitar: 0.45, gamepad: 0.45, owl: 0.55, glb: 0.5, shelf: 0.6, playdate: 0.45 }
  : PIXEL ? { laptop: 0.8, ipod: 0.5, guitar: 0.4, gamepad: 0.4, owl: 0.45, glb: 0.4, shelf: 0.8, playdate: 0.4 }
  : { laptop: 1, ipod: 1, guitar: 1, gamepad: 1, owl: 1, glb: 1, shelf: 1, playdate: 1 };
const DPR = PIXEL ? 1 : Math.min(window.devicePixelRatio || 1, 2);

function makeCtx(m) {
  const snap = { value: new THREE.Vector2(100, 100) };
  const mat = (color, o = {}) => patch(new THREE.MeshLambertMaterial({ color, flatShading: RETRO, ...o }), snap);
  return { snap, mat, m };
}

async function createMount(el) {
  const type = el.dataset.model;
  if (!['laptop', 'ipod', 'guitar', 'gamepad', 'owl', 'glb', 'shelf', 'playdate'].includes(type)) return;
  const m = {
    el, type, visible: true, w: 0, h: 0, lw: 0, lh: 0, last: NaN, model: null,
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(type === 'laptop' ? 26 : 28, 1, 1, 40),
    drag: { yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, active: false, idle: 0, lock: null },
    inp: { mx: 0, my: 0, drag: null }, dirty: true,
  };
  m.inp.drag = m.drag;
  const ctx = makeCtx(m);
  m.snapU = ctx.snap;

  // lights: soft daylight. Sky-blue hemisphere fill over a grassy bounce, warm key, cool rim from behind
  m.scene.add(new THREE.AmbientLight(0xffffff, RETRO ? 0.9 : 0.55));
  m.scene.add(new THREE.HemisphereLight(0xcfe6ff, RETRO ? 0x6b5a48 : 0xb9cf9a, RETRO ? 1.5 : 1.7));
  const dl = new THREE.DirectionalLight(0xfff3dc, RETRO ? 2.3 : 2.1); dl.position.set(-3, 5, 6); m.scene.add(dl);
  const fill = new THREE.DirectionalLight(0xa8ccff, RETRO ? 0.9 : 0.8); fill.position.set(5, 1, 4); m.scene.add(fill);
  const rim = new THREE.DirectionalLight(0xdfeeff, RETRO ? 1.6 : 1.4); rim.position.set(2, 3, -6); m.scene.add(rim);

  const dataSet = el.dataset;
  const glbOpt = { rz: parseFloat(dataSet.rotZ) || 0, size: parseFloat(dataSet.size) || undefined, ry: parseFloat(dataSet.rotY) || 0, rx: dataSet.rotX !== undefined ? parseFloat(dataSet.rotX) : 0 };
  if (type === 'laptop') {
    const g = await loadGlb(dataSet.src || asset('3d/models/thinkpad_sf.glb'));
    m.model = g ? makeGlb(ctx, g, { keep: true, size: 3.4, rx: glbOpt.rx, ry: dataSet.rotY !== undefined ? glbOpt.ry : -25, sway: 0.25 }) : await makeLaptop(ctx);
  }
  else if (type === 'ipod') {
    const g = await loadGlb(dataSet.src || asset('3d/models/ipod_sf.glb'));
    // the downloaded iPod with a live screen; a click picks it up (makeIpodGlb)
    m.model = g ? makeIpodGlb(ctx, g, { rx: glbOpt.rx, ry: dataSet.rotY !== undefined ? glbOpt.ry : -90, rz: glbOpt.rz }) : makeIpod(ctx, null);
  }
  else if (type === 'glb') {
    const g = dataSet.src ? await loadGlb(dataSet.src) : null;
    if (!g) return;
    m.model = makeGlb(ctx, g, glbOpt);
  }
  else if (type === 'shelf') {
    m.model = await makeShelf(ctx, el);
    if (!m.model) { el.classList.remove('shelf-3d'); return; } // no model: the plain card grid stays
  } else {
    let g = null;
    if (type === 'gamepad') g = await loadGlb(dataSet.src || asset('3d/models/xbox360_sf.glb'));
    else if (dataSet.src) g = await loadGlb(dataSet.src); // guitar / owl: only a real model file, never a home-made cut-out
    if (!g) return; // the photo inside the mount stays
    m.model = makeGlb(ctx, g, { ...glbOpt, ry: dataSet.rotY !== undefined ? glbOpt.ry : (type === 'gamepad' ? -90 : 0), keep: true });
  }
  m.scene.add(m.model.group);

  m.canvas = document.createElement('canvas');
  m.canvas.className = 'ps1-canvas';
  if (PIXEL) m.canvas.style.imageRendering = 'pixelated';
  m.canvas.setAttribute('aria-hidden', 'true');
  m.g2 = m.canvas.getContext('2d');
  m.g2.imageSmoothingEnabled = !PIXEL;
  m.g2.globalCompositeOperation = 'copy';   // each frame replaces the last one: no clearRect pass
  el.appendChild(m.canvas);
  m.live = false;

  const scale = (parseFloat(el.dataset.scale) || SCALE[type]) * DPR;
  m.scale = scale;
  const resize = () => {
    const r = el.getBoundingClientRect();
    m.rc = rectRec(r, performance.now());
    // the laptop is scaled by the scroll and wants its size on screen; the others float and tilt, so they take the layout size (a turn must not resize them)
    m.w = Math.max(1, type === 'laptop' ? r.width : el.offsetWidth); m.h = Math.max(1, type === 'laptop' ? r.height : el.offsetHeight);
    m.lw = Math.max(16, Math.round(m.w * m.scale)); m.lh = Math.max(16, Math.round(m.h * m.scale));
    if (m.canvas.width !== m.lw) m.canvas.width = m.lw;   // same size: keep the frame (no blank flash)
    if (m.canvas.height !== m.lh) m.canvas.height = m.lh;
    m.g2.imageSmoothingEnabled = !PIXEL;
    m.g2.globalCompositeOperation = 'copy';   // a size change resets the context's state
    m.model.setup(m.lw / m.lh);
    m.dirty = true; kick();
  };
  resize(); m.resize = resize;
  new ResizeObserver(resize).observe(el);
  new IntersectionObserver((es) => { m.visible = es[es.length - 1].isIntersecting; m.dirty = true; kick(); }, { rootMargin: '80px' }).observe(el);

  bindPointer(m);
  mounts.push(m);
  m.model.update(performance.now() / 1000, 0.016, m.inp); renderMount(m); markLive(m);
  m.tickT = performance.now();
  kick();
}

// the fallback stays visible until the first frame has been drawn into the canvas. No pixels are read back
// (getImageData stalls the GPU and makes Chrome move the canvas to the CPU): a lost context is the failure
// case, caught here once and later by the webglcontextlost listener in initRenderer
function markLive(m) {
  if (m.live || m.failed) return;
  if (renderer.getContext().isContextLost()) {
    m.failed = true; m.visible = false; m.canvas.remove(); m.el.classList.remove('shelf-3d');
    return;
  }
  m.live = true;
  m.el.classList.add('ps1-live');
  if (m.type === 'ipod') document.documentElement.classList.add('ps1-ipod-on');
}

// element boxes, measured only when something can have moved them: a scroll or resize since the last
// measure, a ResizeObserver call, or a second gone by (CSS animations). Never per frame while idle.
let scrollGen = 0;
addEventListener('scroll', () => { scrollGen++; }, { passive: true });
addEventListener('resize', () => { scrollGen++; });
const rectRec = (r, now) => ({ left: r.left, top: r.top, width: r.width, height: r.height, sx: scrollX, sy: scrollY, gen: scrollGen, t: now });
function rectOf(m, now = performance.now()) {
  const c = m.rc;
  if (c && c.gen === scrollGen && now - c.t < 1000) return c;
  return (m.rc = rectRec(m.el.getBoundingClientRect(), now));
}

function ndcOf(m, e) {
  const r = m.canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 };
}
const inside = (m, e) => { const r = m.canvas.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };

function bindPointer(m) {
  const el = m.el;
  if (m.model.bind) { m.model.bind(m); return; }
  if (m.model.hitOnly) { // fixed overlay: don't capture the page, hit-test on window events
    el.style.pointerEvents = 'none';
    window.addEventListener('click', (e) => {
      if (!m.visible || !inside(m, e)) return;
      m.model.click(ndcOf(m, e)); m.dirty = true; kick();
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || !m.visible) return;
      const on = inside(m, e) && m.model.hover(ndcOf(m, e));
      if (on !== hoverHtml) { hoverHtml = on; document.documentElement.style.cursor = on ? 'pointer' : ''; }
    }, { passive: true });
    return;
  }
  const c = m.canvas;
  c.style.touchAction = 'pan-y';
  let down = null;
  c.addEventListener('pointerdown', (e) => {
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, dragging: false, touch: e.pointerType === 'touch' };
    m.drag.active = false;
  });
  c.addEventListener('pointermove', (e) => {
    if (down && e.pointerId === down.id) {
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
      const tx = e.clientX - down.x, ty = e.clientY - down.y;
      if (!down.dragging) {
        const th = down.touch ? 8 : 3;
        if (Math.hypot(tx, ty) > th && (!down.touch || Math.abs(tx) > Math.abs(ty) * 1.2)) {
          down.dragging = true; m.drag.active = true; try { c.setPointerCapture(e.pointerId); } catch (_) {}
        }
      }
      if (down.dragging) {
        const k = 0.011;
        m.drag.yaw += dx * k; m.drag.vyaw = dx * k * 60;
        if (!down.touch) { m.drag.pitch = clamp(m.drag.pitch + dy * k, -0.5, 0.5); }
        m.drag.idle = 0; m.dirty = true; kick();
      }
      down.lx = e.clientX; down.ly = e.clientY;
      return;
    }
    if (e.pointerType !== 'touch' && m.model.hover) c.style.cursor = m.model.hover(ndcOf(m, e)) ? 'pointer' : (m.type === 'laptop' || m.type === 'guitar' || m.type === 'gamepad' || m.type === 'playdate' ? 'grab' : '');
  });
  const end = (e) => {
    if (!down || e.pointerId !== down.id) return;
    if (!down.dragging && m.model.click && e.type === 'pointerup') { m.model.click(ndcOf(m, e)); m.dirty = true; kick(); }
    down = null; m.drag.active = false;
  };
  c.addEventListener('pointerup', end);
  c.addEventListener('pointercancel', end);
  c.addEventListener('pointerleave', () => { if (!down) c.style.cursor = ''; });
}

// the pointer: the models lean towards it, so a move wakes them up for a moment (see active())
let mouseT = -1e9;
window.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouseT = performance.now(); kick(); }, { passive: true });

/* ------------------------------------------------------------------ device tilt (phones, tablets) */
// Every model leans a little with the phone. The pose at the first reading counts as level, so any way of
// holding the phone is neutral; tilting past the full lean drags that neutral along. The lean follows the
// sensor critically damped, and is laid over the model's own rotation (drag, lockYaw, sway, lean to the
// pointer) after its update and taken off again before the next one, so they add up and never fight.
// A mount takes a new lean only when it moved by more than 0.3 deg, on its normal tick (12 fps when idle).
const TILT_YAW = 12 * Math.PI / 180, TILT_PITCH = 8 * Math.PI / 180, TILT_STEP = 0.3 * Math.PI / 180;
const TILT_H = 20, TILT_V = 16;   // degrees of phone tilt for the full lean
const tilt = { on: false, a: null, h0: 0, v0: 0, ty: 0, tx: 0, y: 0, x: 0, vy: 0, vx: 0, t: 0 };
function tiltRead(beta, gamma) {
  if (REDUCED || beta == null || gamma == null || !isFinite(beta) || !isFinite(gamma)) return;
  const a = ((screen.orientation && screen.orientation.angle) ?? +(window.orientation || 0)) % 360;
  // the axes as the viewer sees the screen: h = tip left/right, v = tip towards/away
  let h = gamma, v = beta;
  if (a === 90) { h = -beta; v = gamma; } else if (a === 270 || a === -90) { h = beta; v = -gamma; }
  if (tilt.a !== a) { tilt.a = a; tilt.h0 = h; tilt.v0 = v; }   // first reading, or the screen turned
  let dh = h - tilt.h0, dv = v - tilt.v0;
  if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  if (dv > 180) dv -= 360; else if (dv < -180) dv += 360;
  if (Math.abs(dh) > TILT_H) { dh = Math.sign(dh) * TILT_H; tilt.h0 = h - dh; }
  if (Math.abs(dv) > TILT_V) { dv = Math.sign(dv) * TILT_V; tilt.v0 = v - dv; }
  tilt.ty = (dh / TILT_H) * TILT_YAW; tilt.tx = (dv / TILT_V) * TILT_PITCH;
  if (!tilt.on) { tilt.on = true; tilt.t = performance.now(); kick(); }
}
// critically damped follow (the SmoothDamp step), ~0.4 s to settle
function tiltStep(now) {
  const dt = clamp((now - tilt.t) / 1000, 0, 0.1); tilt.t = now;
  const w = 9, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  let c = tilt.y - tilt.ty, k = (tilt.vy + w * c) * dt; tilt.vy = (tilt.vy - w * k) * e; tilt.y = tilt.ty + (c + k) * e;
  c = tilt.x - tilt.tx; k = (tilt.vx + w * c) * dt; tilt.vx = (tilt.vx - w * k) * e; tilt.x = tilt.tx + (c + k) * e;
}
if (!REDUCED && 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches) {
  const listen = () => addEventListener('deviceorientation', (e) => tiltRead(e.beta, e.gamma), { passive: true });
  const DOE = window.DeviceOrientationEvent;
  if (typeof DOE.requestPermission === 'function') {   // iOS: ask on the first tap anywhere, no UI of ours
    let asking = false;
    const ask = () => {
      if (asking) return; asking = true;
      DOE.requestPermission().then((s) => {
        removeEventListener('touchend', ask, true); removeEventListener('click', ask, true);
        if (s === 'granted') listen();
      }).catch(() => { asking = false; });   // not a user gesture (e.g. end of a scroll): try the next tap
    };
    addEventListener('touchend', ask, true); addEventListener('click', ask, true);
  } else listen();
}

/* ------------------------------------------------------------------ main loop */
// A mount is drawn only when something changed. While it is being touched (drag, hover, a case dealt,
// slid or turned, a camera move from motion.js, a texture arriving, the pointer moving) it runs at the full
// frame rate; left alone, its idle sway and bob tick at 60 fps (owner: no low fps), and when
// nothing on screen is busy the loop sleeps between those ticks. Off-screen mounts and hidden tabs: nothing.
const IDLE_MS = 1000 / 30, MOUSE_MS = 1000;   // idle sway at 30 fps (smooth, half the GPU work); full rate while anything is touched or moving
let running = false, timer = 0;
// a project page (caseview.js) covers the screen: only the corner iPod keeps drawing
let held = false;
addEventListener('cv:pause', (e) => { held = !!e.detail; if (!held) { mounts.forEach((m) => { m.dirty = true; }); kick(); } });
function kick() {
  if (!renderer || document.hidden) return;
  if (timer) { clearTimeout(timer); timer = 0; running = false; }   // waiting for an idle tick: go now
  if (!running) { running = true; requestAnimationFrame(loop); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

// needs the full frame rate this frame (checked before the update)
function active(m, now) {
  const d = m.drag;
  return m.dirty || d.active || d.lock != null || Math.abs(d.vyaw) > 0.02 || Math.abs(d.yaw) > 0.004 || Math.abs(d.pitch) > 0.004 ||
    (m.model.follow !== false && now - mouseT < MOUSE_MS) || !!(m.model.busy && m.model.busy());
}

function loop(now) {
  if (document.hidden) { running = false; return; }
  const t = now / 1000;
  if (tilt.on) tiltStep(now);
  let any = false, fast = false, next = Infinity;
  for (const m of mounts) {
    if (!m.visible || m.failed || (held && m.type !== 'ipod')) continue;
    any = true;
    const act = active(m, now);
    if (!act && now - m.tickT < IDLE_MS - 4) { next = Math.min(next, m.tickT + IDLE_MS); continue; }
    const dt = clamp((now - m.tickT) / 1000, 0, 0.1); m.tickT = now;
    const r = rectOf(m, now);
    const nx = mouse.x == null ? 0 : clamp((mouse.x - (r.left + r.width / 2)) / (innerWidth / 2), -1, 1);
    const ny = mouse.x == null ? 0 : clamp((mouse.y - (r.top + r.height / 2)) / (innerHeight / 2), -1, 1);
    m.inp.mx = nx; m.inp.my = ny;
    // drag inertia + return to front
    const d = m.drag;
    // whole turns are dropped from the yaw AND the model together (same pose), so a spun model
    // finishes its turn forwards instead of unwinding backwards
    const turns = Math.round(d.yaw / TAU) * TAU;
    if (turns && d.lock == null) { d.yaw -= turns; m.model.group.rotation.y -= turns; }
    if (d.lock != null) { d.yaw = d.lock; d.vyaw = 0; d.idle = 0; m.dirty = true; }   // driven from outside (motion.js)
    else if (!d.active) {
      d.idle += dt;
      d.yaw += d.vyaw * dt; d.vyaw *= Math.exp(-dt * 3.5);
      if (d.idle > 0.9) { d.yaw = damp(d.yaw, 0, 1.6, dt); d.pitch = damp(d.pitch, 0, 2, dt); }
    }
    const g = m.model.group, ta = m.tilt;
    if (ta) { g.rotation.y -= ta.y; g.rotation.x -= ta.x; }   // the model updates its own pose without the lean
    m.model.update(t, dt, m.inp);
    if (tilt.on) {   // lay the lean back on: the wide shelf leans half as much; frozen while dragged
      const tk = m.type === 'shelf' ? 0.5 : 1, a = m.tilt || (m.tilt = { y: 0, x: 0 });
      if (!d.active && (Math.abs(tilt.y * tk - a.y) > TILT_STEP || Math.abs(tilt.x * tk - a.x) > TILT_STEP)) { a.y = tilt.y * tk; a.x = tilt.x * tk; }
      g.rotation.y += a.y; g.rotation.x += a.x;
    }
    if (act || (m.model.busy && m.model.busy())) fast = true; else next = Math.min(next, now + IDLE_MS);
    const sig = g.rotation.x * 7 + g.rotation.y * 13 + g.rotation.z * 17 + g.position.y * 19 + g.scale.x * 23 + (m.model.sig ? m.model.sig() * 0.37 : 0);
    if (!m.dirty && Math.abs(sig - m.last) < 1e-5) continue;
    m.last = sig; m.dirty = false;
    renderMount(m);
    if (!m.live) markLive(m);
  }
  if (!any) { running = false; return; }
  if (fast) { requestAnimationFrame(loop); return; }
  // everything idle: sleep until the next idle tick (kick() cuts the wait short)
  timer = setTimeout(() => { timer = 0; requestAnimationFrame(loop); }, Math.max(0, next - performance.now() - 4));
}

// The shared WebGL canvas is as big as the largest mount drawn in the last 1.5 s (it used to keep the largest
// size ever, e.g. the hero laptop's, for every later copy): a copy into a 2D canvas that lives on the CPU reads
// back the whole GL canvas, so it should not be much bigger than what is on screen now. It does not follow
// every single mount either: resizing a GL canvas reallocates its buffers.
// Shelf reflections are drawn at a third of the CSS size (3 px blocks), copied on the GPU into a small
// texture and stretched back over the canvas with hard edges, then the cases are drawn on top: one copy
// out per frame instead of two, same pixels as the old two-drawImage composite.
const _o = new THREE.Vector2();
const blitMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: null } },
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D map;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = texture2D(map, vUv); }',
  blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false,
});
const blitScene = new THREE.Scene(), blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{ const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), blitMat); q.frustumCulled = false; blitScene.add(q); }

function renderMount(m) {
  const w = m.lw, h = m.lh, refl = !!m.model.refl;
  const rw = refl ? Math.max(1, Math.round(m.w / 3)) : 0, rh = refl ? Math.max(1, Math.round(m.h / 3)) : 0;
  const cv = renderer.domElement;
  m.cw = Math.max(w, rw); m.ch = Math.max(h, rh); m.drawnT = performance.now();
  let tw = m.cw, th = m.ch;
  for (const o of mounts) if (o !== m && o.visible && !o.failed && m.drawnT - o.drawnT < 1500) { tw = Math.max(tw, o.cw); th = Math.max(th, o.ch); }
  if (cv.width !== tw || cv.height !== th) renderer.setSize(tw, th, false);
  const ch = cv.height;
  const cam = m.camera, d = (cam.userData.dist || 8) * (m.zoom || 1), ly = cam.userData.lookY || 0; // m.zoom > 1: the camera backs away (motion.js)
  cam.position.set(0, ly + d * (cam.userData.elev ?? 0.2), d * 0.97); cam.lookAt(0, ly, 0);
  if (refl) {
    renderer.setViewport(0, 0, rw, rh); renderer.setScissor(0, 0, rw, rh); renderer.clear();
    m.snapU.value.set(rw, rh); cam.layers.set(1);
    renderer.render(m.scene, cam);
    if (!m.reflTex || m.reflTex.image.width !== rw || m.reflTex.image.height !== rh) {
      if (m.reflTex) m.reflTex.dispose();
      m.reflTex = new THREE.FramebufferTexture(rw, rh);   // nearest filtering, no mipmaps
    }
    renderer.copyFramebufferToTexture(m.reflTex, _o.set(0, 0));
    renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.clear();
    blitMat.uniforms.map.value = m.reflTex;
    renderer.autoClear = false;
    renderer.render(blitScene, blitCam);
    m.snapU.value.set(w, h); cam.layers.set(0);
    renderer.render(m.scene, cam);
    renderer.autoClear = true;
  } else {
    renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h);
    renderer.clear();
    m.snapU.value.set(w * 1.0, h * 1.0);
    renderer.render(m.scene, cam);
  }
  m.g2.drawImage(cv, 0, ch - h, w, h, 0, 0, w, h);
}

/* ------------------------------------------------------------------ boot */
// The hero laptop, the owl and the iPod load at once. Once they are in and the page has loaded, the shelves
// are built in the background while the browser is idle (nearest first), so they are ready before the reader
// scrolls down to them; board.js waits for 'ps1:warmed' and then does the same with the cork board. The other
// models (guitar, Playdate, gamepad) load when they come within 1.5 screens. Until a model is in, its mount
// shows its fallback content.
const EAGER = ['laptop', 'owl', 'ipod'], WARM = ['shelf', 'guitar', 'playdate', 'glb'];   // built behind the loading screen, so the photo never swaps for the model in front of you
// fn runs when the browser is idle after the pictures on the first screen are in (or the page's load event,
// whichever comes first: on a slow line that event also waits for pictures far down the page)
const whenIdle = (fn) => {
  let done = false;
  const go = () => {
    if (done) return; done = true;
    if (window.requestIdleCallback) requestIdleCallback(() => fn(), { timeout: 2000 }); else setTimeout(fn, 200);
  };
  if (document.readyState === 'complete') return go();
  addEventListener('load', go, { once: true });
  const first = [...document.images].filter((i) => !i.complete && i.getBoundingClientRect().top < innerHeight);
  Promise.all(first.map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))).then(go);
};
async function boot() {
  const els = [...document.querySelectorAll('.ps1[data-model]')].slice(0, 8);
  if (!els.length) return;
  if (!initRenderer()) return;
  // the shelves will be 3D: give them their 3D height now, so the tall card list doesn't show and then
  // collapse under the reader when the cases load (every failure path takes shelf-3d off again)
  els.filter((el) => el.dataset.model === 'shelf').forEach((el) => el.classList.add('shelf-3d'));
  const started = new Set();
  const make = (el) => {
    if (started.has(el)) return null;   // the warm-up and the scroll can both ask for the same mount
    started.add(el);
    return createMount(el).catch((e) => { console.warn('ps1 mount failed', e); el.classList.remove('shelf-3d'); });
  };
  const now = els.filter((el) => EAGER.includes(el.dataset.model)), later = els.filter((el) => !now.includes(el));
  let io = null;
  if (later.length && 'IntersectionObserver' in window) {
    io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); make(e.target); }
    }, { rootMargin: '150% 0px' });
    later.forEach((el) => io.observe(el));
  } else now.push(...later);
  await Promise.all(now.map(make));
  window.PS1 = {
    mounts,
    open: (n) => mounts.find((m) => m.type === 'laptop')?.model.open(n),
    close: () => mounts.find((m) => m.type === 'laptop')?.model.close(),
    kick,
    shelfIntro,   // the shelf intro hook, see shelfIntro() at the shelf code
    __tilt: (beta, gamma) => tiltRead(beta, gamma),   // test hook: feed a device-orientation reading
  };
  window.dispatchEvent(new CustomEvent('ps1:ready'));
  whenIdle(async () => {
    for (const el of later) if (WARM.includes(el.dataset.model)) { io?.unobserve(el); await make(el); }
    window.PS1.warmed = true;
    window.dispatchEvent(new CustomEvent('ps1:warmed'));
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
