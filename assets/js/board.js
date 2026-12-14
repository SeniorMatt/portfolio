// board.js - the detective board on the main page (index.html #board).
// A real 3D cork board: "PSX-Style Cork Board, Notes, Polaroids & Pins" by Icevanilla (CC BY 4.0),
// assets/3d/models/corkboard_icevanilla.glb. Only the kit's own pieces are used: the board, polaroids,
// post-its, pins, clips and tape, moved, turned, scaled and cloned. Nothing is modelled here.
//  - three big pinned polaroids carry my pictures and jump down the page to About me, How I learned and the Linux world teaser;
//  - a few small notes and photos (Almaty, languages, Level 4, my Playdate, my guitar);
//  - a red thread between the pins, drawn as pixels into the same small canvas as the 3D.
// PS1 look like the shelf: rendered at a third of the CSS size (3 px blocks; 2 px on phones), copied into a 2D canvas
// that the page shows with image-rendering: pixelated. Stop motion at 12 frames a second, and only while
// the board is on screen. prefers-reduced-motion: a still board. No WebGL: the <img> and the plain links stay.
// Hover: the photo lifts and swings on its pin (damped springs, smooth, 60 fps: the owner found 12 fps laggy), its threads twitch.
// Click: the photo is torn off toward the camera for TEAR_MS, then the page goes.
// Test hook: window.BOARD.hover("about" | "learn" | "linux" | null), window.BOARD.tear(id).
import * as THREE from './vendor/three.module.min.js';
import { gltfLoader } from './gltf.js';   // GLTFLoader + the meshopt decoder

let PX = 1, ANISO = 1; const FPS = 60, DEG = Math.PI / 180;
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASSETS = new URL('../', import.meta.url);
const A = (p) => new URL(p, ASSETS).href;
const INK = '#1d2a66';               // ballpoint blue for the handwriting
const THREAD = '#d42a2f', THREAD_SH = 'rgba(70, 8, 10, .62)';

// ---------------------------------------------------------------- what is pinned
// src: the kit piece (P1/P2/P3 = square / tall / wide polaroid; N[L|M|S] = post-it; suffix p = with a pin,
// t = with tape, c = with a paper clip). pic: picture painter; cap: written on the polaroid; note: post-it text.
const PIECES = {
  about:    { src: 'P1p', pic: 'me', cap: 'about me', href: '#about-me' },
  learn:    { src: 'P2p', pic: 'learn', cap: 'how I learned', href: '#learning' },
  linux:    { src: 'P3p', pic: 'merged', cap: 'linux world', href: '#linux' },
  almaty:   { src: 'NLp', note: ['Almaty', 'since 2022'] },
  langs:    { src: 'NMc', note: ['RU EN DE', 'DE: learning'] },
  level:    { src: 'NSp', note: ['Level 4:', 'Godot + C#'] },
  playdate: { src: 'P1t', pic: 'playdate', cap: 'my Playdate', pin: true },
  guitar:   { src: 'P2t', pic: 'guitar', cap: 'my guitar' },
};
const BIG = ['about', 'learn', 'linux'];
// x, y: centre on the cork in metres (the board is 1.38 x 0.87 m); r: turn in degrees; s: scale.
const WIDE = {
  tilt: { x: 4, y: -7, z: -0.6 },
  at: {
    about:    { x: -0.395, y: 0.035, r: -5, s: 3.05 },
    learn:    { x: 0.015, y: 0.075, r: 3, s: 2.95 },
    linux:    { x: 0.405, y: -0.03, r: -3, s: 3.05 },
    almaty:   { x: -0.565, y: 0.295, r: 5, s: 2.3 },
    langs:    { x: -0.575, y: -0.285, r: -7, s: 2.2 },
    level:    { x: 0.56, y: 0.29, r: -4, s: 2.3 },
    playdate: { x: -0.155, y: -0.255, r: 7, s: 1.75 },
    guitar:   { x: 0.165, y: -0.27, r: -5, s: 1.6 },
  },
  threads: [['about', 'learn'], ['learn', 'linux'], ['about', 'almaty'], ['about', 'playdate'], ['learn', 'level']],
};
// phones: the board hangs the other way up (portrait) and the camera comes closer; most small notes drop out
const TALL = {
  tilt: { x: 4, y: -4, z: -0.4 },
  at: {
    about:   { x: -0.14, y: 0.43, r: -4, s: 4.3 },
    learn:   { x: 0.2, y: -0.02, r: 3, s: 3.95 },
    linux:   { x: -0.01, y: -0.45, r: -3, s: 4.5 },
    almaty:  { x: 0.275, y: 0.53, r: 6, s: 2.4 },
    level:   { x: -0.25, y: -0.075, r: -5, s: 2.4 },
  },
  threads: [['about', 'learn'], ['learn', 'linux'], ['about', 'almaty'], ['learn', 'level']],
};

// ---------------------------------------------------------------- pictures (drawn into canvases)
const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = A(src); });
function cover(g, im, w, h, fx = 0.5, fy = 0.5, zoom = 1) {
  const s = Math.max(w / im.width, h / im.height) * zoom, sw = w / s, sh = h / s;
  g.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, 0, 0, w, h);
}
const PAINT = {
  me: (g, w, h, I) => cover(g, I.me, w, h, 0.42, 0.75, 1.18),
  playdate: (g, w, h, I) => cover(g, I.playdate, w, h, 0.5, 0.6, 1.1),
  tux: (g, w, h, I) => { g.imageSmoothingEnabled = false; g.fillStyle = '#f4ecd2'; g.fillRect(0, 0, w, h); cover(g, I.tux, w, h); },
  guitar: (g, w, h, I) => {
    g.fillStyle = '#c9ef4b'; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(-24 * DEG);
    const s = (h * 1.12) / I.guitar.height; g.drawImage(I.guitar, -I.guitar.width * s / 2, -I.guitar.height * s / 2, I.guitar.width * s, I.guitar.height * s);
    g.restore();
  },
  // a school exercise book: blue cover, cream label
  learn: (g, w, h) => {
    const u = h / 100;
    g.fillStyle = '#2f4d6e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#243d58'; g.fillRect(0, 0, 7 * u, h);
    g.fillStyle = '#f4ead8'; g.fillRect(16 * u, 18 * u, w - 28 * u, 46 * u);
    g.fillStyle = '#a8281a'; g.fillRect(16 * u, 18 * u, w - 28 * u, 3 * u);
    g.fillStyle = '#1d2a66'; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.font = `700 ${11 * u}px "Board Px", monospace`; g.fillText('How I', 16 * u + (w - 28 * u) / 2, 34 * u);
    g.fillText('learned', 16 * u + (w - 28 * u) / 2, 48 * u);
    g.font = `${6.5 * u}px "Board Px", monospace`; g.fillText('2022-2025', 16 * u + (w - 28 * u) / 2, 60 * u);
    g.textAlign = 'left';
  },
  // a tiny Notepad window: the patches.log from linux.html, with the KDE logo and "merged"
  merged: (g, w, h, I) => {
    const u = h / 100;
    g.fillStyle = '#c0c0c0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#000080'; g.fillRect(3 * u, 3 * u, w - 6 * u, 17 * u);
    g.fillStyle = '#fff'; g.font = `700 ${12 * u}px "Board W95", sans-serif`; g.textBaseline = 'middle';
    g.fillText('patches.log - Notepad', 7 * u, 12 * u);
    g.fillStyle = '#fff'; g.fillRect(3 * u, 23 * u, w - 6 * u, h - 26 * u);
    g.imageSmoothingEnabled = false; g.drawImage(I.kde, 9 * u, 32 * u, 58 * u, 58 * u);
    const x = 76 * u;
    g.fillStyle = '#c9ef4b'; g.fillRect(x, 33 * u, w - x - 8 * u, 31 * u);
    g.fillStyle = '#16213f'; g.font = `700 ${23 * u}px "Board Px", monospace`; g.fillText('MERGED', x + 7 * u, 50 * u);
    g.font = `${13 * u}px "Board W95", sans-serif`; g.fillText('KDE plasma-desktop', x + 2 * u, 80 * u);
  },
};
// a post-it: pale yellow paper, two lines in pen
function paintNote(g, s, lines, seed) {
  g.fillStyle = '#f2e48f'; g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(160, 130, 40, .12)'; g.fillRect(0, 0, s, s * 0.16);           // the sticky strip
  for (let i = 0; i < 140; i++) {                                                     // paper fibres
    const x = (Math.sin(i * 91.7 + seed) * 0.5 + 0.5) * s, y = (Math.sin(i * 37.3 + seed * 3) * 0.5 + 0.5) * s;
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.18)' : 'rgba(120,95,20,.08)'; g.fillRect(x, y, 3, 2);
  }
  g.save(); g.translate(s / 2, s / 2); g.rotate((seed % 2 ? -3 : 2.5) * DEG);
  g.fillStyle = INK; g.strokeStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const fit = (t, px) => { g.font = `italic ${px}px Instrument, serif`; const w = g.measureText(t).width; return w > s * 0.86 ? px * s * 0.86 / w : px; };
  const p1 = fit(lines[0], s * 0.3), p2 = fit(lines[1], s * 0.2);
  g.font = `italic ${p1}px Instrument, serif`; g.lineWidth = p1 * 0.05; g.strokeText(lines[0], 0, -s * 0.1); g.fillText(lines[0], 0, -s * 0.1);
  g.font = `italic ${p2}px Instrument, serif`; g.lineWidth = p2 * 0.05; g.strokeText(lines[1], 0, s * 0.2); g.fillText(lines[1], 0, s * 0.2);
  g.restore();
}
function tex(cv, flipY = true) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = flipY;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = ANISO;                     // the board is tilted: keep writing sharp at an angle
  return t;
}
// planar UVs for a flat kit mesh (its paper lies in the local x/z plane; local +z is "up" on the board)
function planarUV(mesh) {
  const geo = mesh.geometry = mesh.geometry.clone();
  geo.computeBoundingBox();
  const b = geo.boundingBox, p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - b.min.x) / (b.max.x - b.min.x);
    uv[i * 2 + 1] = (p.getZ(i) - b.min.z) / (b.max.z - b.min.z);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return { w: b.max.x - b.min.x, h: b.max.z - b.min.z };
}
// the kit's UVs as an affine map of the local position: u, v = c0 + c1 x + c2 z (least squares)
function uvFit(geo) {
  const p = geo.attributes.position, t = geo.attributes.uv;
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bu = [0, 0, 0], bv = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    const r = [1, p.getX(i), p.getZ(i)];
    for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) M[a][b] += r[a] * r[b]; bu[a] += r[a] * t.getX(i); bv[a] += r[a] * t.getY(i); }
  }
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  const solve = (b) => [0, 1, 2].map((k) => det(M.map((row, i) => row.map((v, j) => (j === k ? b[i] : v)))) / D);
  return { u: solve(bu), v: solve(bv) };
}
// write on the white strip under the picture, straight into a copy of the frame texture
function caption(frame, pic, text, atlas) {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.drawImage(atlas, 0, 0, S, S);
  const f = uvFit(frame.geometry);
  frame.geometry.computeBoundingBox(); pic.geometry.computeBoundingBox();
  const fb = frame.geometry.boundingBox, pb = pic.geometry.boundingBox;
  // local x -> right, local -z -> down; drawing units are millimetres
  const k = S / 1000;
  g.setTransform(f.u[1] * k, f.v[1] * k, -f.u[2] * k, -f.v[2] * k, f.u[0] * S, f.v[0] * S);
  const cx = (fb.min.x + fb.max.x) / 2 * 1000, cy = -(fb.min.z + pb.min.z) / 2 * 1000;
  const chin = (pb.min.z - fb.min.z) * 1000, wide = (fb.max.x - fb.min.x) * 1000;
  let px = chin * 0.7;
  g.font = `italic ${px}px Instrument, serif`;
  const w = g.measureText(text).width; if (w > wide * 0.9) { px *= wide * 0.9 / w; g.font = `italic ${px}px Instrument, serif`; }
  g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = px * 0.06; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeText(text, cx, cy + px * 0.04); g.fillText(text, cx, cy + px * 0.04);
  return tex(cv, false);
}

// ---------------------------------------------------------------- the thread: 1 px, pixel-perfect, sagging
function threadPoints(a, b, sag, sway) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const cx = (a.x + b.x) / 2 + sway, cy = (a.y + b.y) / 2 + sag * 2;       // quadratic: the middle drops by `sag`
  const n = Math.ceil(len * 2) + 2, pts = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, q = 1 - s;
    const x = Math.round(q * q * a.x + 2 * q * s * cx + s * s * b.x), y = Math.round(q * q * a.y + 2 * q * s * cy + s * s * b.y);
    const l = pts[pts.length - 1];
    if (l && l[0] === x && l[1] === y) continue;
    // drop the corner pixel of an "L" so the line stays one pixel thin
    const l2 = pts[pts.length - 2];
    if (l2 && Math.abs(l2[0] - x) === 1 && Math.abs(l2[1] - y) === 1) pts.pop();
    pts.push([x, y]);
  }
  return pts;
}

// ---------------------------------------------------------------- the board
async function start(host) {
  const wrap = host.closest('.board-wrap') || host.parentElement;
  const links = {};
  wrap.querySelectorAll('a[data-pin]').forEach((a) => (links[a.dataset.pin] = a));

  // WebGL first: without it the picture and the plain links stay
  const glc = document.createElement('canvas');
  let renderer;
  try {
    const ctx = glc.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true }) || glc.getContext('webgl', { alpha: true, antialias: false });
    if (!ctx) return;
    renderer = new THREE.WebGLRenderer({ canvas: glc, context: ctx, alpha: true, antialias: false });
  } catch (e) { return; }
  renderer.setPixelRatio(1);
  ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  // fonts for the canvases (the page's Instrument italic; Win95 and Silkscreen only for the tiny Notepad)
  const fonts = [
    new FontFace('Board W95', `url(${A('fonts/ms_sans_serif.woff2')})`),
    new FontFace('Board W95', `url(${A('fonts/ms_sans_serif_bold.woff2')})`, { weight: '700' }),
    new FontFace('Board Px', `url(${A('fonts/silkscreen-bold.woff2')})`, { weight: '700' }),
  ];
  const fontsReady = Promise.all([
    ...fonts.map((f) => f.load().then((ff) => document.fonts.add(ff)).catch(() => {})),
    document.fonts.load('italic 40px Instrument').catch(() => {}),
  ]);
  const [gltf, I] = await Promise.all([
    gltfLoader().loadAsync(A('3d/models/corkboard_icevanilla.glb')),
    Promise.all([['me', 'img/me-drawing.webp'], ['playdate', 'img/playdate.webp'], ['guitar', 'img/guitar.webp'], ['tux', 'img/icons/tux.png'], ['kde', 'img/icons/kde.png']]
      .map(([k, s]) => load(s).then((im) => [k, im]))).then(Object.fromEntries),
    fontsReady,
  ]);
  const kit = gltf.scene;
  kit.traverse((o) => { const m = o.isMesh && o.material; if (m && m.map) { m.map.anisotropy = ANISO; m.map.needsUpdate = true; } });

  // one kit piece in a wrapper whose origin is the middle of its paper, lying on z = 0
  const used = new Set();
  function piece(src) {
    let node = kit.getObjectByName(src);
    if (!node) throw new Error('board: no ' + src);
    if (used.has(node)) node = node.clone(true); else used.add(node);
    const w = new THREE.Group(), parts = {};
    node.position.set(0, 0, 0); node.rotation.set(-Math.PI / 2, 0, 0); node.scale.setScalar(1);
    w.add(node);
    node.traverse((o) => { if (o.isMesh) parts[o.name.split('_').pop()] = o; });
    const main = parts.frame || parts.note || parts.cork || parts.pin;
    w.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(main), c = box.getCenter(new THREE.Vector3());
    node.position.set(-c.x, -c.y, -box.max.z);
    return { w, node, parts, size: box.getSize(new THREE.Vector3()), box };
  }

  const scene = new THREE.Scene();
  const board = new THREE.Group(); scene.add(board);
  const cork = piece('Board');
  cork.node.position.z += 0.0192;            // the frame stands 19 mm proud of the cork; the cork is z = 0
  board.add(cork.w);
  const half = { x: cork.size.x / 2, y: cork.size.y / 2 };

  const pinHead = (mesh) => {               // the pin's head: the end of the pin that points out of the board
    mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox;
    return { mesh, at: new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2) };
  };
  const P = {};
  let layer = 0;
  for (const [id, d] of Object.entries(PIECES)) {
    const p = piece(d.src);
    p.id = id; p.z = 0.004 + (layer++) * 0.0016;
    if (d.pic) {
      const pic = p.parts.pic, frame = p.parts.frame;
      const { w, h } = planarUV(pic);
      const S = 512, cv = document.createElement('canvas');
      cv.width = Math.round(w > h ? S : S * w / h); cv.height = Math.round(w > h ? S * h / w : S);
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
      PAINT[d.pic](g, cv.width, cv.height, I);
      pic.material = new THREE.MeshBasicMaterial({ map: tex(cv) });
      if (d.cap) frame.material = new THREE.MeshBasicMaterial({ map: caption(frame, pic, d.cap, frame.material.map.image) });
    }
    if (d.note) {
      const note = p.parts.note; planarUV(note);
      const cv = document.createElement('canvas'); cv.width = cv.height = 384;
      paintNote(cv.getContext('2d'), 384, d.note, layer);
      note.material = new THREE.MeshBasicMaterial({ map: tex(cv) });
    }
    if (p.parts.pin) {
      p.parts.pin.scale.setScalar(BIG.includes(id) ? 0.95 : 1.15);   // pins a bit chunky, so they read at 3 px a pixel
      p.pin = pinHead(p.parts.pin);
    } else if (d.pin) {                                                // a clone of the kit's loose pin
      const q = piece('Pin');
      q.node.position.z += q.box.max.z - q.box.min.z - 0.012;
      q.w.position.set(0, p.size.y / 2 - 0.012, 0.001);
      q.w.scale.setScalar(1.25);
      p.w.add(q.w); p.pin = pinHead(q.parts.pin);
    }
    // what it hangs from when it swings: its pin, or the top edge (tape, clip)
    p.w.updateMatrixWorld(true);
    p.pivot = p.pin ? p.pin.at.clone().applyMatrix4(p.pin.mesh.matrixWorld) : new THREE.Vector3(0, p.size.y * 0.42, 0);
    p.pivot.z = 0;
    board.add(p.w);
    P[id] = p;
  }

  // ---------------------------------------------------------------- canvases, camera, layout
  const cam = new THREE.PerspectiveCamera(28, 1, 0.3, 12);
  const out = document.createElement('canvas');           // what the page shows
  out.className = 'board-canvas'; out.setAttribute('aria-hidden', 'true');
  const g2 = out.getContext('2d');
  const base = document.createElement('canvas'), gb = base.getContext('2d');   // the 3D frame + its shadow
  const shade = document.createElement('canvas'), gs = shade.getContext('2d');
  host.append(out);
  let W = 0, H = 0, L = WIDE, cssW = 0, cssH = 0;

  function layout() {
    cssW = host.clientWidth; cssH = host.clientHeight;
    if (!cssW || !cssH) return false;
    PX = 1;                                // owner: photos and writing must be sharp, so draw at full size (edges stay hard, no AA)
    W = Math.max(8, Math.round(cssW / PX)); H = Math.max(8, Math.round(cssH / PX));
    for (const c of [out, base, shade, glc]) { c.width = W; c.height = H; }
    out.style.width = W * PX + 'px'; out.style.height = H * PX + 'px';
    out.style.left = Math.round((cssW - W * PX) / 2) + 'px'; out.style.top = Math.round((cssH - H * PX) / 2) + 'px';
    renderer.setSize(W, H, false);
    L = cssW / cssH < 1 ? TALL : WIDE;
    const tall = L === TALL;
    cork.w.rotation.z = tall ? Math.PI / 2 : 0;
    for (const [id, p] of Object.entries(P)) {
      const at = L.at[id];
      p.w.visible = !!at; p.at = at;
      if (at) { p.w.position.set(at.x, at.y, p.z); p.w.rotation.z = at.r * DEG; p.w.scale.setScalar(at.s); }
    }
    // the camera backs off until the whole board (and a margin for the tilt) fits
    cam.aspect = W / H;
    const hx = (tall ? half.y : half.x) * 1.07, hy = (tall ? half.x : half.y) * 1.08, t = Math.tan(cam.fov * DEG / 2);
    cam.position.set(0, 0, Math.max(hy / t, hx / (t * cam.aspect)) + 0.03);
    cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    dirty = true;
    return true;
  }

  // ---------------------------------------------------------------- state
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  // motion of every piece: th/w = swing on its pin (rad, rad/s), k/kv = lift off the cork (0..1),
  // tear = 0..1 while it is being torn off (-1: on the board). Springs, stepped once per 1/60 s frame.
  const M = {};
  for (const id of Object.keys(P)) M[id] = { th: 0, w: 0, k: 0, kv: 0, tear: -1, t0: 0, dir: 1 };
  const TW = Array.from({ length: 8 }, () => ({ o: 0, v: 0 }));   // the threads' twitch (part of their length)
  const TEAR_MS = 320;
  let hover = null, dirty = true, sig = '', visible = false, raf = 0, last = 0;

  const spring = (x, v, to, om, z, dt) => { v += (-om * om * (x - to) - 2 * z * om * v) * dt; return [x + v * dt, v]; };
  function physics() {
    const SUB = 2, dt = 1 / FPS / SUB;
    let moving = false;
    for (const [id, m] of Object.entries(M)) {
      if (!P[id].at) continue;
      const big = BIG.includes(id), om = 2 * Math.PI * (big ? 1.25 : 1.7), to = hover === id || m.tear >= 0 ? 1 : 0;
      for (let i = 0; i < SUB; i++) {
        [m.th, m.w] = spring(m.th, m.w, 0, om, big ? 0.1 : 0.14, dt);
        [m.k, m.kv] = spring(m.k, m.kv, to, 2 * Math.PI * 2.1, 0.55, dt);
      }
      if (Math.abs(m.th) < 0.0015 && Math.abs(m.w) < 0.012) m.th = m.w = 0; else moving = true;
      if (Math.abs(m.k - to) < 0.004 && Math.abs(m.kv) < 0.02) { m.k = to; m.kv = 0; } else moving = true;
      if (m.tear >= 0) moving = true;
    }
    for (const t of TW) {
      for (let i = 0; i < SUB; i++) [t.o, t.v] = spring(t.o, t.v, 0, 2 * Math.PI * 2.6, 0.12, dt);
      if (Math.abs(t.o) < 0.0008 && Math.abs(t.v) < 0.01) t.o = t.v = 0; else moving = true;
    }
    return moving;
  }
  // a push: the photo swings, its threads jerk, the pieces at their other ends feel a little of it
  function nudge(id, dir, f) {
    if (STILL || !M[id]) return;
    M[id].w += dir * f * (BIG.includes(id) ? 1.6 : 1.8);
    L.threads.forEach(([a, b], i) => {
      if (a !== id && b !== id) return;
      TW[i].v += (i % 2 ? -1 : 1) * 1.0 * f;
      const o = a === id ? b : a;
      if (M[o]) M[o].w -= dir * f * 0.22;
    });
  }

  const c = new THREE.Vector2();
  function apply() {
    board.rotation.set((L.tilt.x + tilt.x) * DEG, (L.tilt.y + tilt.y) * DEG, L.tilt.z * DEG);
    for (const [id, p] of Object.entries(P)) {
      const at = p.at, m = M[id];
      if (!at) continue;
      const k = m.k,   // the lift spring overshoots below 0 when let go: never sink the photo into the cork (it flashed)
        big = BIG.includes(id);
      const r0 = at.r * DEG;
      let rz = (big ? r0 * (1 - 0.6 * Math.min(1, Math.max(0, k))) : r0) + m.th;
      let s = at.s * (1 + (big ? 0.05 : 0.03) * k), z = p.z + Math.max(0, k) * (big ? 0.06 : 0.02), rx = 0, dy = 0;
      if (m.tear >= 0) {   // torn off: it jumps at the camera, turning, and tips over its top edge
        const e = 1 - (1 - m.tear) ** 3;
        z += e * 0.34; rz += m.dir * e * 0.32; rx = -e * 0.42; s *= 1 + 0.12 * e; dy = -e * 0.03;
      }
      // turn and grow around the pin, so the pin stays where it is pushed in
      c.set(p.pivot.x, p.pivot.y);
      const ax = Math.cos(r0) * c.x - Math.sin(r0) * c.y, ay = Math.sin(r0) * c.x + Math.cos(r0) * c.y;
      const bx = Math.cos(rz) * c.x - Math.sin(rz) * c.y, by = Math.sin(rz) * c.x + Math.cos(rz) * c.y;
      p.w.position.set(at.x + ax * at.s - bx * s, at.y + ay * at.s - by * s + dy, z);
      p.w.rotation.set(rx, 0, rz);
      p.w.scale.setScalar(s);
    }
  }
  const v = new THREE.Vector3();
  const toPx = (obj, local) => {           // a local point of obj -> pixel of the small canvas
    v.copy(local).applyMatrix4(obj.matrixWorld).project(cam);
    return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
  };
  function render3d() {
    renderer.render(scene, cam);
    gb.clearRect(0, 0, W, H);
    // a hard pixel shadow down and to the right, like the windows on the page
    gs.clearRect(0, 0, W, H); gs.globalCompositeOperation = 'source-over'; gs.drawImage(glc, 0, 0);
    gs.globalCompositeOperation = 'source-in'; gs.fillStyle = 'rgba(22, 33, 63, .32)'; gs.fillRect(0, 0, W, H);
    gb.drawImage(shade, 3, 4);
    gb.drawImage(glc, 0, 0);
    placeLinks();
  }
  function placeLinks() {
    for (const id of BIG) {
      const a = links[id], p = P[id];
      if (!a || !p.at) continue;
      const fr = p.parts.frame, b = fr.geometry.boundingBox || (fr.geometry.computeBoundingBox(), fr.geometry.boundingBox);
      const y = (b.min.y + b.max.y) / 2;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z]]) {
        const q = toPx(fr, new THREE.Vector3(x, y, z));
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
      const ox = parseFloat(out.style.left) || 0, oy = parseFloat(out.style.top) || 0;
      a.style.left = Math.round(ox + x0 * PX) + 'px'; a.style.top = Math.round(oy + y0 * PX) + 'px';
      a.style.width = Math.round((x1 - x0) * PX) + 'px'; a.style.height = Math.round((y1 - y0) * PX) + 'px';
    }
  }
  function drawThreads(t) {
    for (let i = 0; i < L.threads.length; i++) {
      const [ia, ib] = L.threads[i], pa = P[ia], pb = P[ib];
      if (!pa.at || !pb.at) continue;
      const end = (p) => (p.pin ? toPx(p.pin.mesh, p.pin.at) : toPx(p.parts.frame || p.parts.note, new THREE.Vector3()));
      const a = end(pa), b = end(pb);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ph = i * 1.9;
      const tw = TW[i] ? TW[i].o : 0;     // a twitch when a photo at either end is touched or torn
      const sag = len * (0.05 * (1 + (STILL ? 0 : 0.22 * Math.sin(t * 2.4 + ph))) + tw);
      const sway = STILL ? 0 : len * (0.012 * Math.sin(t * 1.7 + ph * 1.3) + tw * 0.5);
      const pts = threadPoints(a, b, sag, sway);
      g2.fillStyle = THREAD_SH; for (const [x, y] of pts) g2.fillRect(x + 2, y + 2, 2, 2);
      g2.fillStyle = THREAD; for (const [x, y] of pts) g2.fillRect(x, y, 2, 2);
      for (const [p, q] of [[pa, a], [pb, b]]) if (!p.pin) { g2.fillStyle = THREAD; g2.fillRect(Math.round(q.x) - 2, Math.round(q.y) - 2, 4, 4); }
    }
  }
  function frame(now) {
    // everything moves on whole 1/60 s frames
    const t = STILL ? 0 : Math.floor(now / (1000 / FPS)) / FPS;
    let moving = false;
    if (!STILL) {
      const e = (c, to) => { const d = to - c; return Math.abs(d) < 0.02 ? to : c + d * 0.4; };
      tilt.x = e(tilt.x, tilt.tx); tilt.y = e(tilt.y, tilt.ty);
      moving = tilt.x !== tilt.tx || tilt.y !== tilt.ty;
      for (const m of Object.values(M)) if (m.tear >= 0) m.tear = Math.min(1, (now - m.t0) / TEAR_MS);
      if (physics()) moving = true;
    } else for (const id of BIG) M[id].k = hover === id ? 1 : 0;
    apply();
    scene.updateMatrixWorld(true);
    const ms = Object.values(M).map((m) => m.th.toFixed(4) + ' ' + m.k.toFixed(4) + ' ' + m.tear.toFixed(3)).join();
    const s = [tilt.x, tilt.y, ms, W, H, L === TALL].join();
    if (dirty || s !== sig) { sig = s; dirty = false; render3d(); }
    g2.clearRect(0, 0, W, H);
    g2.drawImage(base, 0, 0);
    drawThreads(t);
    return moving;
  }
  function tick(now) {
    raf = 0;
    if (!visible) return;
    if (now - last >= 1000 / FPS - 2) { last = now; frame(now); }
    if (!STILL) raf = requestAnimationFrame(tick);   // the thread sways the whole time it is on screen
  }
  const kick = () => { if (visible && !raf) raf = requestAnimationFrame(tick); };
  const redraw = () => { dirty = true; if (STILL) { if (visible) frame(0); } else kick(); };

  // ---------------------------------------------------------------- go live
  if (!layout()) await new Promise((r) => requestAnimationFrame(r)), layout();
  frame(performance.now());
  wrap.classList.add('live');
  new ResizeObserver(() => { if (layout()) redraw(); }).observe(host);
  new IntersectionObserver((es) => {
    visible = es[es.length - 1].isIntersecting;
    if (visible) { last = 0; redraw(); kick(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(host);

  // hover / focus lifts a picture off the cork and sets it swinging on its pin
  let mdx = 0;                                       // which way the mouse was going: the push goes that way
  addEventListener('pointermove', (e) => { if (e.movementX) mdx = e.movementX; }, { passive: true });
  const touched = {};                                // no new push when the moving photo slips out from under the mouse and back
  const setHover = (id) => {
    id = id || null;
    if (id === hover) return;
    const was = hover, now = performance.now(), dir = mdx < 0 ? -1 : 1;
    hover = id;
    for (const [k, a] of Object.entries(links)) a.classList.toggle('on', k === hover);
    if (id && now - (touched[id] || 0) > 450) nudge(id, dir, 1);
    if (was) { nudge(was, -dir, 0.45); touched[was] = now; }
    redraw();
  };
  // a click tears the photo off the board before the page goes. Plain left clicks and taps only;
  // middle clicks, modifier clicks and new tabs are left to the browser. The page always goes, 3D or not.
  const tear = (id) => {
    const m = M[id];
    if (STILL || !m || m.tear >= 0) return;
    m.tear = 0; m.t0 = performance.now(); m.dir = (mdx < 0 ? -1 : 1);
    m.w += m.dir * 1.4;
    nudge(id, m.dir, 1.6);
    redraw();
  };
  for (const [id, a] of Object.entries(links)) {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setHover(id); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && hover === id) setHover(null); });
    a.addEventListener('focus', () => setHover(id));
    a.addEventListener('blur', () => { if (hover === id) setHover(null); });
    a.addEventListener('click', (e) => {
      if (a.getAttribute('href').charAt(0) === '#') return;   // same page: the browser just scrolls down to it
      if (STILL || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
      const href = a.href;
      e.preventDefault();                            // cursor.js sees this and stays out (no second sound, no 140 ms timer)
      setTimeout(() => { location.href = href; }, TEAR_MS + 40);
      try { if (window.SFX && window.SFX.on) window.SFX.play('page'); tear(id); } catch (err) { /* the page still goes */ }
    });
  }
  // back from the next page (bfcache): the photo is pinned up again
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    for (const m of Object.values(M)) { m.tear = -1; m.th = m.w = m.kv = 0; m.k = 0; }
    setHover(null); redraw();
  });

  if (!STILL) {
    // the board turns a little toward the mouse ...
    addEventListener('pointermove', (e) => {
      if (!visible || e.pointerType !== 'mouse') return;
      const r = host.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
      const ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
      tilt.ty = nx * 6; tilt.tx = ny * 4; kick();
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { tilt.tx = tilt.ty = 0; kick(); });
    // ... or with the phone (relative to how it was held at first, at most 8 degrees)
    if (matchMedia('(hover: none)').matches && 'DeviceOrientationEvent' in window) {
      let b0 = null, g0 = null;
      const clamp8 = (d) => Math.max(-8, Math.min(8, d));
      const onTurn = (e) => {
        if (e.beta == null || e.gamma == null) return;
        if (b0 === null) { b0 = e.beta; g0 = e.gamma; }
        tilt.tx = clamp8(e.beta - b0) * 0.6; tilt.ty = clamp8(e.gamma - g0); kick();
      };
      const DOE = window.DeviceOrientationEvent;
      if (typeof DOE.requestPermission === 'function') {
        // iOS asks once, inside a tap; any first tap on the page will do, and a "no" changes nothing
        const ask = () => { removeEventListener('pointerdown', ask, true); DOE.requestPermission().then((s) => { if (s === 'granted') addEventListener('deviceorientation', onTurn); }).catch(() => {}); };
        addEventListener('pointerdown', ask, true);
      } else addEventListener('deviceorientation', onTurn);
    }
  }

  window.BOARD = { hover: setHover, tear, pieces: P, motion: M, redraw };
  const q = new URLSearchParams(location.search).get('board-hover');
  if (q) setHover(q);
  window.dispatchEvent(new CustomEvent('board:ready'));
}

// load when the board comes near the screen, or earlier in the background: once the hero models and the
// shelves are in (ps1.js 'ps1:warmed'; 6 s after the page's load event at the latest) and the browser is idle
const host = document.querySelector('.board3d');
if (host) {
  let started = false;
  const go = () => { if (started) return; started = true; start(host).catch((e) => console.warn('board: no 3D', e && (e.message || e))); };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '900px 0px' });
    io.observe(host);
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 2000 }) : setTimeout(go, 200));
    if (window.PS1?.warmed) idle();
    else {
      addEventListener('ps1:warmed', idle, { once: true });
      const late = () => setTimeout(idle, 6000);
      if (document.readyState === 'complete') late(); else addEventListener('load', late, { once: true });
    }
  } else go();
}
