// tree.js - a little Christmas tree that only grows in snow mode (index.html #winter).
// The tree is a downloaded model, "Christmas tree" by CHL (Sketchfab, CC BY 4.0), packed into
// assets/3d/models/christmas_tree.glb by tools/build_tree_glb.py (its loose parts cut apart and named; nothing
// modelled). Its painted texture is only 64 px and shown with hard texels, like a PS1 prop.
//  - drag / swipe / arrow keys spin it; it coasts and slows down, and turns slowly by itself while nobody touches it;
//  - every ornament (the baubles, candy canes and the little presents under it) is a bell: a click rings the NEXT note of "Jingle Bells"
//    (the chorus, public domain), so clicking around plays the tune. The bauble lights up, the light runs over
//    the rest of the tree, and the tree rocks a little, as if poked. Enter / Space ring the next note too;
//  - the words of the chorus stand next to it and fill in with the highlighter as the tune goes.
// The notes are made on the spot with Web Audio (a soft bell: a few sine partials that die away), and only
// when the site's sounds are on (window.SFX, the iPod menu).
// Snow mode (another script) puts class "snow" on <html> and sends a "snowmode" event. The section is hidden
// and nothing is loaded until it is on; three.js and the model are fetched the first time it turns on, and the
// drawing stops whenever it is off or off screen.
// Look: like the CD tower and the board, rendered small (3 CSS px a pixel, 2 on phones) and scaled up with hard
// edges, with the page's hard pixel shadow. Motion is smooth (every frame). prefers-reduced-motion: no turning by
// itself, no coasting, no bounce; it can still be dragged. Without WebGL: a still picture, which rings too.
// Test hook: window.TREE.ring(i) / .spin(rad) / .note.

const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASSETS = new URL('../', import.meta.url);
const A = (p) => new URL(p, ASSETS).href;
const root = document.documentElement;
const sec = document.getElementById('winter');

// ---------------------------------------------------------------- the tune: the chorus of "Jingle Bells"
// (James Lord Pierpont, 1857; public domain). One letter per syllable; all notes sit in one octave, C5 to G5.
const LINES = [
  ['EEEEEEEGCDE', 'Jin- gle bells, jin- gle bells, jin- gle all the way!'],
  ['FFFFFEEEEEDDEDG', 'Oh what fun it is to ride in a one- horse o- pen sleigh, hey!'],
  ['EEEEEEEGCDE', 'Jin- gle bells, jin- gle bells, jin- gle all the way!'],
  ['FFFFFEEEEGGFDC', 'Oh what fun it is to ride in a one- horse o- pen sleigh.'],
];
const HZ = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 };
const NOTES = [];   // { hz, line, word: the syllable's index in its line }
LINES.forEach(([notes, words], l) => {
  const syl = words.split(' ');
  if (syl.length !== notes.length) console.warn('tree: line', l, 'has', syl.length, 'syllables for', notes.length, 'notes');
  [...notes].forEach((n, k) => NOTES.push({ hz: HZ[n], line: l, word: k }));
});

// ---------------------------------------------------------------- the sound: a small soft bell
let ac = null, bus = null;
const soundOn = () => !window.SFX || window.SFX.on;
function audio() {
  if (!soundOn()) return null;
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      bus = ac.createGain(); bus.gain.value = 0.9;
      const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 5200;   // no glassy tops
      bus.connect(soft).connect(ac.destination);
      // a little room, like the rest of the site's sounds: one short echo that dies fast
      const d = ac.createDelay(0.5), fb = ac.createGain(), lp = ac.createBiquadFilter(), wet = ac.createGain();
      d.delayTime.value = 0.11; fb.gain.value = 0.3; lp.type = 'lowpass'; lp.frequency.value = 2400; wet.gain.value = 0.25;
      bus.connect(wet).connect(d).connect(lp).connect(fb).connect(d); lp.connect(soft);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch (e) { return null; }
}
// partials of a small bell / a celesta: [times the pitch, loudness, seconds to die away]. The 2.0 and 3.0 make
// it sound like a note on a piano-ish bell rather than a beep; the 4.2 adds the "ting" and goes first.
const PARTS = [[1, 0.5, 1.9], [2, 0.16, 1.1], [3, 0.06, 0.55], [4.2, 0.04, 0.22], [0.5, 0.07, 1.3]];
function bell(hz, at = 0, vol = 1) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + 0.005 + at;
  for (const [r, g, d] of PARTS) {
    const o = a.createOscillator(), e = a.createGain();
    o.type = 'sine'; o.frequency.value = hz * r;
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g * 0.55 * vol, t + 0.006);   // a soft hammer: 6 ms to the top
    e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(e).connect(bus); o.start(t); o.stop(t + d + 0.05);
  }
}

// ---------------------------------------------------------------- the words next to the tree
const songEl = sec && sec.querySelector('.tr-song');
function buildSong() {
  if (!songEl) return [];
  songEl.innerHTML = '';
  const spans = [];
  LINES.forEach(([, words]) => {
    const li = document.createElement('li');
    words.split(' ').forEach((w, k, all) => {
      const s = document.createElement('span');
      s.textContent = w; spans.push(s); li.append(s);
      if (!w.endsWith('-') && k < all.length - 1) li.append(' ');   // a hyphen joins the syllables of one word
    });
    songEl.append(li);
  });
  return spans;
}
const sylls = buildSong();
let noteI = 0;   // the next note to ring
function showSong() {
  sylls.forEach((s, i) => { s.classList.toggle('sung', i < noteI); s.classList.toggle('now', i === noteI - 1); });
}

// ---------------------------------------------------------------- build the stage
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
function build() {
  const stage = sec.querySelector('.tr-stage');
  stage.tabIndex = 0;
  stage.setAttribute('role', 'application');
  stage.setAttribute('aria-roledescription', 'Christmas tree');
  stage.setAttribute('aria-label', 'A little Christmas tree. Left and right arrows turn it; Enter or Space rings the next note of Jingle Bells.');
  const still = el('img', 'tr-still');
  still.alt = ''; still.decoding = 'async'; still.width = 400; still.height = 480;
  still.src = A('img/tree-still.webp');
  still.onerror = () => still.remove();
  stage.append(still);
  return { stage, still };
}

// ---------------------------------------------------------------- the 3D
async function start(ui) {
  const [THREE, { gltfLoader }] = await Promise.all([import('./vendor/three.module.min.js'), import('./gltf.js')]);
  const { stage } = ui;
  const glc = document.createElement('canvas');
  let renderer;
  try {
    const ctx = glc.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true }) || glc.getContext('webgl', { alpha: true, antialias: false });
    if (!ctx) throw new Error('no WebGL');
    renderer = new THREE.WebGLRenderer({ canvas: glc, context: ctx, alpha: true, antialias: false });
  } catch (e) { return null; }
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const gltf = await gltfLoader().loadAsync(A('3d/models/christmas_tree.glb'));
  const model = gltf.scene.getObjectByName('tree') || gltf.scene;

  // the same lights as the 3D shelves (ps1.js, pixel mode)
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0xb9cf9a, 1.7));
  const key = new THREE.DirectionalLight(0xfff3dc, 2.1); key.position.set(-3, 5, 6); scene.add(key);
  const fill = new THREE.DirectionalLight(0xa8ccff, 0.8); fill.position.set(5, 1, 4); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xdfeeff, 1.4); rim.position.set(2, 3, -6); scene.add(rim);

  // base: sits at the foot of the tree, so a poke rocks it on its foot, not around its middle.
  // spinner: turns about the trunk (build_tree_glb.mjs put the trunk's axis at x = z = 0).
  const base = new THREE.Group(); base.position.y = -0.5; scene.add(base);
  const spinner = new THREE.Group(); base.add(spinner);
  model.position.y += 0.5; spinner.add(model);
  scene.updateMatrixWorld(true);

  // the ornaments: every bauble, cane and present gets its own material (so it can light up on its own) and a
  // pivot at its middle (so it can swell a little when rung; its mesh is placed relative to the whole tree)
  const orns = [];
  const meshes = [];
  const _b = new THREE.Box3(), _c = new THREE.Vector3();
  model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  // matte, with the 64 px texture shown texel by texel
  const tex = meshes[0].material.map;
  if (tex) { tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true; }
  const matte = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0x141414 });
  for (const o of meshes) o.material = matte;
  let reach = 0;                                   // how far it sticks out from the trunk (the presents), to fit the camera
  for (const o of meshes) {
    const a = o.geometry.attributes.position;
    for (let k = 0; k < a.count; k++) reach = Math.max(reach, Math.hypot(a.getX(k), a.getZ(k)));
  }
  for (const part of [...model.children]) {
    const name = part.name;
    if (!/^(bauble|cane|gift)/.test(name)) continue;
    _b.setFromObject(part).getCenter(_c);
    const pivot = new THREE.Group(); spinner.worldToLocal(pivot.position.copy(_c));
    spinner.add(pivot); pivot.attach(part);
    const own = [];
    part.traverse((m) => {
      if (!m.isMesh) return;
      m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
      for (const x of [].concat(m.material)) {
        x.emissive = new THREE.Color(0xffffff); x.emissiveMap = tex;   // lit up = its own colours, brighter
        x.emissiveIntensity = 0;
        own.push(x);
      }
      m.userData.orn = orns.length;
    });
    orns.push({ part, pivot, mats: own, glow: 0, pop: 0, popV: 0, wave: -1, waveAmp: 0 });
  }

  // ---------------------------------------------------------------- canvas, camera, layout
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  const out = el('canvas', 'tr-canvas'); out.setAttribute('aria-hidden', 'true');
  const g2 = out.getContext('2d');
  const shade = document.createElement('canvas'), gs = shade.getContext('2d');
  stage.prepend(out);
  let W = 0, H = 0, PX = 3, dirty = true;
  function layout() {
    const cw = out.clientWidth, ch = out.clientHeight;
    if (!cw || !ch) return false;
    const pw = ch >= 400 ? 3 : 2;                 // small stages (phones) get finer pixels, or the baubles turn to mush
    const w = Math.max(8, Math.round(cw / pw)), h = Math.max(8, Math.round(ch / pw));
    if (w === W && h === H && pw === PX) return true;
    PX = pw; W = w; H = h;
    for (const c of [out, glc, shade]) { c.width = W; c.height = H; }
    renderer.setSize(W, H, false);
    // keep the whole tree in view whatever the stage's shape: fit its height, or its width on narrow stages
    cam.aspect = W / H;
    const half = 0.56, halfW = reach + 0.04;               // half the height and half the width to keep in view (+ room to rock)
    const tan = Math.tan((cam.fov / 2) * Math.PI / 180);
    const d = Math.max(half / tan, halfW / (tan * cam.aspect)) + 0.15;
    cam.position.set(0, 0.1, d); cam.lookAt(0, -0.02, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    dirty = true;
    return true;
  }

  // ---------------------------------------------------------------- motion
  let ang = 0.6, vel = 0, wob = 0, wobV = 0, touchedAt = -1e9, visible = false, on = true, raf = 0, last = 0, hoverI = -1;
  const IDLE = 0.32;                               // rad/s: a full turn in about 20 s
  let blinkAt = 0;
  function step(dt, now) {
    let moving = false;
    // like a garland: now and then one ornament blinks by itself
    if (!STILL && orns.length && now > blinkAt) {
      blinkAt = now + 260 + Math.random() * 520;
      const o = orns[(Math.random() * orns.length) | 0];
      o.glow = Math.max(o.glow, 0.55);
    }
    if (!drag) {
      // coasting slows down toward the slow idle turn (or to a stop, right after a touch and with reduced motion)
      const want = !STILL && now - touchedAt > 2500 ? IDLE : 0;
      vel += (want - vel) * (1 - Math.exp(-(Math.abs(vel) > IDLE * 1.5 ? 1.8 : 0.9) * dt));
      if (STILL || Math.abs(vel) < 1e-3 && want === 0) vel = 0;
      if (vel) { ang += vel * dt; moving = true; }
    }
    // the poke: a damped spring that rocks the tree on its foot
    if (wob || wobV) {
      const acc = -140 * wob - 9 * wobV;
      wobV += acc * dt; wob += wobV * dt;
      if (Math.abs(wob) < 1e-4 && Math.abs(wobV) < 1e-3) { wob = 0; wobV = 0; }
      moving = true;
    }
    // the ornaments: the light of a note fades, the light that runs over the tree arrives, the rung one swells back
    for (let i = 0; i < orns.length; i++) {
      const o = orns[i];
      if (o.wave >= 0 && now >= o.wave) { o.glow = Math.max(o.glow, o.waveAmp); o.wave = -1; }
      if (o.wave >= 0) moving = true;
      const floor = i === hoverI ? 0.28 : 0;
      if (o.glow > floor) { o.glow = Math.max(floor, o.glow * Math.exp(-3.2 * dt) - 0.02 * dt); moving = true; } else o.glow = floor;
      if (o.pop || o.popV) {
        o.popV += (-260 * o.pop - 14 * o.popV) * dt; o.pop += o.popV * dt;
        if (Math.abs(o.pop) < 1e-4 && Math.abs(o.popV) < 1e-3) { o.pop = 0; o.popV = 0; }
        moving = true;
      }
    }
    return moving;
  }
  function pose() {
    spinner.rotation.y = ang;
    base.rotation.z = wob;
    for (const o of orns) {
      o.pivot.scale.setScalar(1 + o.pop);
      for (const m of o.mats) m.emissiveIntensity = o.glow * 0.9;
    }
  }
  function render() {
    pose();
    renderer.render(scene, cam);
    // a hard pixel shadow down and to the right, like the windows, the board and the CD tower
    gs.globalCompositeOperation = 'copy'; gs.drawImage(glc, 0, 0);
    gs.globalCompositeOperation = 'source-in'; gs.fillStyle = 'rgba(22, 33, 63, .3)'; gs.fillRect(0, 0, W, H);
    g2.clearRect(0, 0, W, H);
    g2.drawImage(shade, 2, 3);
    g2.drawImage(glc, 0, 0);
  }
  function frame(now) {
    raf = 0;
    if (!visible || !on) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    const moving = step(dt, now);
    if (moving || dirty) { dirty = false; render(); }
    if (!STILL || moving || drag) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && on && !raf) { last = 0; raf = requestAnimationFrame(frame); } };

  // ---------------------------------------------------------------- ringing
  const _p = new THREE.Vector3(), _q = new THREE.Vector3();
  function ring(i) {
    if (i < 0 || i >= orns.length) i = frontOrn();
    const o = orns[i];
    const n = NOTES[noteI];
    bell(n.hz);
    noteI++;
    showSong();
    // the rung one lights up and swells; the light runs over the rest of the tree from it
    o.glow = 1; if (!STILL) o.popV += 6;
    o.pivot.getWorldPosition(_p);
    const now = performance.now();
    orns.forEach((x, k) => {
      if (k === i) return;
      x.pivot.getWorldPosition(_q);
      x.wave = now + _p.distanceTo(_q) * 520; x.waveAmp = 0.3;
    });
    // rock away from the side it was poked on
    if (!STILL) { _p.project(cam); wobV += (_p.x > 0 ? 1 : -1) * 0.55; }
    touchedAt = Math.max(touchedAt, now - 1500);
    // the end of the chorus: the whole tree lights up from the foot to the top, a soft chord, and it starts over
    if (noteI >= NOTES.length) {
      noteI = 0;
      orns.forEach((x) => { x.pivot.getWorldPosition(_q); x.wave = now + 450 + (_q.y + 0.5) * 900; x.waveAmp = 1; });
      bell(HZ.C / 2, 0.45, 0.7); bell(HZ.E / 2, 0.45, 0.6); bell(HZ.G / 2, 0.45, 0.6); bell(HZ.C, 0.9, 0.6);
      setTimeout(showSong, 1800);
      if (sec) sec.classList.add('tr-done'); setTimeout(() => sec && sec.classList.remove('tr-done'), 1800);
    }
    dirty = true; kick();
  }
  // for the keyboard: the ornament nearest the middle of the front, a different one each time
  let lastKey = -1;
  function frontOrn() {
    let best = -1, bs = -1e9;
    orns.forEach((o, k) => {
      if (k === lastKey) return;
      o.pivot.getWorldPosition(_q);
      const s = _q.z * 3 - Math.abs(_q.x) - Math.abs(_q.y - (((noteI * 7) % 9) / 9 - 0.45)) * 0.8;   // wander up and down the tree
      if (s > bs) { bs = s; best = k; }
    });
    lastKey = best;
    return best;
  }

  // ---------------------------------------------------------------- what is under the pointer
  const ray = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  function pick(e, touch) {
    const r = out.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(_ndc, cam);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit && hit.object.userData.orn != null) return hit.object.userData.orn;
    // ornaments are only a few pixels big: a click close to one (on the front of the tree) counts too
    let best = -1, bd = touch ? 30 : 18;
    orns.forEach((o, k) => {
      o.pivot.getWorldPosition(_q);
      if (_q.z < -0.02) return;                      // on the far side
      _q.project(cam);
      const dx = ((_q.x - _ndc.x) / 2) * r.width, dy = ((_q.y - _ndc.y) / 2) * r.height, d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = k; }
    });
    return best;
  }

  // ---------------------------------------------------------------- drag, swipe, keys
  let drag = null;
  out.style.touchAction = 'pan-y';
  out.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, lt: performance.now(), v: 0, on: false, touch: e.pointerType !== 'mouse' };
    touchedAt = performance.now();
  });
  out.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      const tx = e.clientX - drag.x, ty = e.clientY - drag.y;
      if (!drag.on && Math.hypot(tx, ty) > (drag.touch ? 9 : 5) && (!drag.touch || Math.abs(tx) > Math.abs(ty) * 1.2)) {
        drag.on = true; out.style.cursor = 'grabbing'; vel = 0;
        try { out.setPointerCapture(e.pointerId); } catch (_) {}
        hoverI = -1;
      }
      if (drag.on) {
        const now = performance.now(), dx = e.clientX - drag.lx;
        const per = (Math.PI * 2) / Math.max(200, out.clientWidth * 1.4);   // a full turn per one and a half stage widths
        ang += dx * per;
        drag.v = drag.v * 0.6 + ((dx * per) / (Math.max(1, now - drag.lt) / 1000)) * 0.4;
        drag.lx = e.clientX; drag.lt = now; touchedAt = now;
        dirty = true; kick();
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const i = pick(e, false);
    if (i !== hoverI) { hoverI = i; dirty = true; kick(); }
    out.style.cursor = i >= 0 ? 'pointer' : 'grab';
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; out.style.cursor = '';
    touchedAt = performance.now();
    if (d.on) {
      const fresh = performance.now() - d.lt < 80;  // let go while still moving: it coasts
      vel = STILL || !fresh ? 0 : Math.max(-9, Math.min(9, d.v));
      kick();
      return;
    }
    if (e.type !== 'pointerup') return;
    const i = pick(e, d.touch);
    if (i >= 0) ring(i);
  };
  out.addEventListener('pointerup', end);
  out.addEventListener('pointercancel', end);
  stage.addEventListener('pointerleave', () => { if (hoverI >= 0) { hoverI = -1; dirty = true; kick(); } });
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault(); touchedAt = performance.now();
      const s = k === 'ArrowLeft' ? -1 : 1;
      if (STILL) { ang += s * Math.PI / 8; dirty = true; } else vel = s * 3.2;
      kick();
    } else if (k === 'Enter' || k === ' ') { e.preventDefault(); ring(-1); }
  });

  // ---------------------------------------------------------------- go live
  if (!layout()) { await new Promise((r) => requestAnimationFrame(r)); layout(); }
  render();
  sec.classList.add('live');
  new ResizeObserver(() => { if (layout()) { dirty = true; render(); kick(); } }).observe(out);
  new IntersectionObserver((es) => {
    visible = es[es.length - 1].isIntersecting;
    if (visible) { dirty = true; kick(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(out);
  visible = true; kick();
  const ctl = {
    ring, get note() { return noteI; }, spin: (r) => { ang += r; dirty = true; kick(); },
    pause() { on = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } },
    resume() { on = true; dirty = true; kick(); },
  };
  window.TREE = ctl;
  return ctl;
}

// without WebGL: the still picture is the tree, and a click on it (or Enter) rings the next note all the same
function plain(ui) {
  sec.classList.add('flat');
  const ring = () => { bell(NOTES[noteI].hz); noteI = (noteI + 1) % NOTES.length; showSong(); };
  ui.stage.addEventListener('click', ring);
  ui.stage.addEventListener('keydown', (e) => { if (e.target === ui.stage && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ring(); } });
  window.TREE = { ring, get note() { return noteI; }, pause() {}, resume() {} };
  return window.TREE;
}

// ---------------------------------------------------------------- snow mode on / off
let shown = false, started = null;
function sync() {
  const want = root.classList.contains('snow');
  if (want === shown) return;
  shown = want;
  sec.hidden = !want;
  if (want) {
    if (!started) {
      const ui = build();
      started = start(ui).then((c) => c || plain(ui)).catch((e) => { console.warn('tree: no 3D', e && (e.message || e)); return plain(ui); });
    } else started.then((c) => c && c.resume());
  } else if (started) started.then((c) => c && c.pause());
}
if (sec) {
  addEventListener('snowmode', sync);
  // the class is the truth: also catch it if it changes without the event (or was set before this ran)
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
  sync();
}
