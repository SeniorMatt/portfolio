// cartridges.js - my favourite games in "My taste": 49 game cartridges standing on the hill (index.html .fav-wall).
// One canvas, one InstancedMesh of one cartridge (assets/3d/models/cartridge.glb, see cartridge-CREDIT.md); the
// label of each is that game's cover, cut from one picture (assets/img/fav/cart-atlas.webp, tools/build_cart_atlas.py)
// and drawn inside the label field by the shader. Rendered small and scaled up pixelated, like the discs.
// Hover or keyboard focus pulls a cartridge out and shows its name; a click opens the game's page.
// Without WebGL the old wall (the list of links) stays as it is; with it the list stays for keyboards and
// screen readers (class fav-3d hides it visually only).
import * as THREE from './vendor/three.module.min.js';
import { gltfLoader } from './gltf.js';

let stage, cv;
const wall = document.querySelector('.fav-wall');
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (wall) init().catch((e) => { console.warn('cartridges: no 3D', e && (e.message || e)); undo(); });

function undo() { if (stage) { stage.remove(); stage = null; } if (wall) wall.classList.remove('fav-3d'); document.documentElement.classList.remove('carts-on'); }

async function init() {
  const links = [...wall.querySelectorAll('.fclip > a')];
  const N = links.length;
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;

  // take over from the path layout of loves.js
  stage = document.createElement('div'); stage.className = 'fav-stage';
  cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  const tag = document.createElement('div'); tag.className = 'fav-tag'; tag.hidden = true;
  wall.before(stage); stage.append(cv, tag, wall);
  wall.classList.remove('trail'); wall.style.height = '';
  wall.querySelectorAll('.fclip').forEach((c) => c.removeAttribute('style'));
  wall.classList.add('fav-3d');

  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a8c8, 1.9));
  const sun = new THREE.DirectionalLight(0xfff4e8, 1.6); sun.position.set(-2, 4, 6); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  const group = new THREE.Group(); scene.add(group);

  const loadTex = (url) => new Promise((ok, no) => new THREE.TextureLoader().load(url, ok, undefined, no));
  const [gltf, atlas] = await Promise.all([gltfLoader().loadAsync('assets/3d/models/cartridge.glb'), loadTex('assets/img/fav/cart-atlas.webp')]);
  let src; gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
  if (!src) throw new Error('no mesh');
  const geo = src.geometry.clone();
  const tile = new Float32Array(N); for (let i = 0; i < N; i++) tile[i] = i;
  geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 1));
  atlas.magFilter = atlas.minFilter = THREE.NearestFilter; atlas.generateMipmaps = false; atlas.colorSpace = THREE.SRGBColorSpace;
  const base = src.material.map; if (base) { base.magFilter = THREE.NearestFilter; base.minFilter = THREE.NearestFilter; base.generateMipmaps = false; }
  const mat = new THREE.MeshLambertMaterial({ map: base || null, color: 0xffffff });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlas = { value: atlas };
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute float aTile; varying float vTile; varying vec3 vObj; varying vec3 vObjN;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vTile = aTile; vObj = position; vObjN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform sampler2D uAtlas; varying float vTile; varying vec3 vObj; varying vec3 vObjN;\nvoid main() {')
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (vObjN.z > 0.9 && abs(vObj.x) < 0.335 && vObj.y > -0.374 && vObj.y < 0.218) {
        vec2 q = vec2((vObj.x + 0.335) / 0.67, (vObj.y + 0.374) / 0.592);
        float col = mod(vTile, 7.0), row = floor(vTile / 7.0);
        vec2 uv = vec2((col + clamp(q.x, 0.004, 0.996)) / 7.0, (6.0 - row + clamp(q.y, 0.004, 0.996)) / 7.0);
        diffuseColor = vec4(texture2D(uAtlas, uv).rgb, 1.0);
      }`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  group.add(mesh);

  // layout: a block of cartridges leaning back like the hill
  const PHONE = matchMedia('(max-width: 700px)');
  let COLS = 10, ROWS = 5;
  const DX = 1.02, DY = 1.18, TILT = 0.5;
  const px = new Float32Array(N), py = new Float32Array(N), jit = new Float32Array(N);
  const near = new Float32Array(N), cur = new Float32Array(N), t0 = new Float32Array(N);   // lift target / now, entrance start
  const vel = new Float32Array(N), pend = new Float32Array(N), due = new Float64Array(N), imp = new Float32Array(N);    // spring speed; wave: next target + when it arrives
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  function layout() {
    COLS = PHONE.matches ? 5 : 10; ROWS = Math.ceil(N / COLS);
    for (let i = 0; i < N; i++) {
      const c = i % COLS, r = Math.floor(i / COLS);
      px[i] = (c - (COLS - 1) / 2) * DX + rnd() * 0.06; py[i] = ((ROWS - 1) / 2 - r) * DY; jit[i] = rnd() * 0.06;
    }
    group.rotation.x = PHONE.matches ? -0.22 : -TILT;
  }
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(1, 1, 1), tmpE = new THREE.Euler();
  const intro = (i, now) => { if (STILL || !started) return 1; const k = Math.min(1, Math.max(0, (now - t0[i]) / 520)); return 1 - Math.pow(1 - k, 3); };
  let started = false, t00 = 0;
  function place(now) {
    let busy = false;
    for (let i = 0; i < N; i++) {
      const e = intro(i, now); if (e < 1) busy = true;
      const L = cur[i], up = Math.max(0, L), flat = Math.max(0, 1 - Math.abs(L) * 1.5);
      tmpP.set(px[i], py[i] + (1 - e) * -1.6 + L * 0.3, L * 1.8);   // rises toward you
      tmpQ.setFromEuler(tmpE.set(up * TILT * 0.75, 0, jit[i] * flat));   // and turns its label to face you
      tmpS.setScalar((0.001 + 0.999 * e) * (1 + up * 0.3 + up * up * 0.55));
      tmpM.compose(tmpP, tmpQ, tmpS); mesh.setMatrixAt(i, tmpM);
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.boundingSphere = null;
    return busy;
  }
  function frame() {   // fit the whole block into the view
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return false;
    const PXs = PHONE.matches ? 1 : w >= 1000 ? 2 : 1.5;
    renderer.setSize(Math.round(w / PXs), Math.round(h / PXs), false);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cam.aspect = w / h; cam.updateProjectionMatrix();
    group.updateMatrixWorld(true);
    const hw = (COLS * DX) / 2 + 0.2, hh = (ROWS * DY) / 2 + 0.2;
    const pts = [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]].map(([x, y]) => new THREE.Vector3(x, y, 0.2).applyMatrix4(group.matrixWorld));
    let lo = 4, hi = 200;
    for (let n = 0; n < 24; n++) {
      const d = (lo + hi) / 2; cam.position.set(0, 0.6, d); cam.lookAt(0, 0.6, 0); cam.updateMatrixWorld(true);
      const ok = pts.every((p) => { const q = p.clone().project(cam); return Math.abs(q.x) <= 0.96 && Math.abs(q.y) <= 0.96; });
      if (ok) hi = d; else lo = d;
    }
    cam.position.set(0, 0.6, hi); cam.lookAt(0, 0.6, 0); cam.updateMatrixWorld(true);
    return true;
  }

  // the loop runs only while something moves and the field is on screen
  let on = false, visible = true, raf = 0, last = 0;
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(tick); };
  function tick(now) {
    raf = 0;
    let busy = false;
    const dt = Math.min(3, Math.max(0.25, last ? (now - last) / 16.67 : 1)); last = now;
    for (let i = 0; i < N; i++) {
      if (due[i]) { if (now >= due[i]) { near[i] = pend[i]; if (!STILL) vel[i] += imp[i]; imp[i] = 0; due[i] = 0; } busy = true; }
      if (STILL) { cur[i] = near[i]; vel[i] = 0; continue; }
      // a soft spring: overshoots a little, then settles
      for (let k = 0; k < 2; k++) { const a = (near[i] - cur[i]) * 0.085 - vel[i] * 0.24; vel[i] += a * dt / 2; cur[i] += vel[i] * dt / 2; }
      if (Math.abs(near[i] - cur[i]) > 0.002 || Math.abs(vel[i]) > 0.002) busy = true; else { cur[i] = near[i]; vel[i] = 0; }
    }
    if (!busy) last = 0;
    if (place(now)) busy = true;
    renderer.render(scene, cam);
    positionTag();
    if (busy) raf = requestAnimationFrame(tick);
  }

  // hover / focus
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let hov = -1, tapped = -1;
  function setHover(i) {
    if (i === hov) return;
    const o = i >= 0 ? i : hov, now = performance.now();
    hov = i;
    if (o >= 0) {   // a wave: the hovered one jumps up, its neighbours follow a moment later, ring by ring
      const oc = o % COLS, or = Math.floor(o / COLS);
      for (let j = 0; j < N; j++) {
        const dc = (j % COLS) - oc, dr = (Math.floor(j / COLS) - or) * 1.15, d = Math.sqrt(dc * dc + dr * dr);
        pend[j] = i < 0 ? 0 : j === i ? 1 : 0.6 * Math.exp(-(d * d) / 4);
        // plus a ripple: every cart gets a kick when the ring reaches it, bobs up and settles back
        imp[j] = i < 0 || j === i ? 0 : 0.3 * Math.exp(-d / 6);
        due[j] = now + d * 55 + 0.01;
      }
    }
    const a = i >= 0 ? links[i] : null;
    tag.hidden = !a; if (a) tag.textContent = a.querySelector('img')?.alt || a.querySelector('.tag')?.textContent || '';
    cv.style.cursor = a ? 'pointer' : '';
    kick();
  }
  function positionTag() {
    if (hov < 0) return;
    tmpP.set(px[hov], py[hov] - 0.78 - cur[hov] * 0.5, cur[hov] * 1.8).applyMatrix4(group.matrixWorld).project(cam);
    tag.style.left = ((tmpP.x * 0.5 + 0.5) * stage.clientWidth) + 'px';
    tag.style.top = ((-tmpP.y * 0.5 + 0.5) * stage.clientHeight) + 'px';
  }
  function pick(e) {
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    // keep the lifted one while the cursor is still on it, otherwise read the cell under the cursor from the flat
    // grid (not from the moving carts, which made the hover flicker on and off as they rose)
    if (hov >= 0 && ray.intersectObject(mesh, false).some((h) => h.instanceId === hov)) return hov;
    const lr = ray.ray.clone().applyMatrix4(tmpM.copy(group.matrixWorld).invert());
    if (Math.abs(lr.direction.z) < 1e-6) return -1;
    const t = -lr.origin.z / lr.direction.z; if (t < 0) return -1;
    const x = lr.origin.x + lr.direction.x * t, y = lr.origin.y + lr.direction.y * t;
    const c = Math.round(x / DX + (COLS - 1) / 2), rw = Math.round((ROWS - 1) / 2 - y / DY), j = rw * COLS + c;
    if (c < 0 || c >= COLS || rw < 0 || j >= N) return -1;
    return Math.abs(x - px[j]) < DX * 0.5 && Math.abs(y - py[j]) < DY * 0.55 ? j : -1;
  }
  cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') setHover(pick(e)); });
  cv.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') setHover(-1); });
  cv.addEventListener('click', (e) => {
    const i = pick(e);
    if (i < 0) { setHover(-1); tapped = -1; return; }
    if (e.pointerType === 'touch' || matchMedia('(hover: none)').matches) {
      if (tapped !== i) { tapped = i; setHover(i); return; }   // first tap pulls it out, the second opens it
    }
    window.open(links[i].href, '_blank', 'noopener');
  });
  links.forEach((a, i) => { a.addEventListener('focus', () => setHover(i)); a.addEventListener('blur', () => setHover(-1)); });

  layout(); document.documentElement.classList.add('carts-on');
  const refit = () => { if (frame()) { place(performance.now()); renderer.render(scene, cam); kick(); } };
  new ResizeObserver(refit).observe(stage);
  PHONE.addEventListener?.('change', () => { layout(); refit(); });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); undo(); });

  // rise out of the grass when first seen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => {
      const v = es.some((e) => e.isIntersecting);
      visible = v;
      if (v && !started) {
        started = true; const now = performance.now();
        for (let i = 0; i < N; i++) t0[i] = now + 120 + i * 22;   // the far ones first
      }
      if (v) kick();
    }, { threshold: 0.12 }).observe(stage);
  } else started = false;
  // first picture (before it scrolls into view the carts wait below the grass)
  started = false; for (let i = 0; i < N; i++) t0[i] = 0;
  refit(); place(performance.now()); renderer.render(scene, cam);
}
