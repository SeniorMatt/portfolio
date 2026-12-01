// discs.js - my music: a spinning rack of CD jewel cases in "Things I love" (index.html .fav-music).
// The case is a downloaded model, "CD + Jewel Case" by bloobloo (CC BY 4.0, Sketchfab), packed into
// assets/3d/models/cd_jewel_case.glb (the open lid shut on its own hinge, the CD put into its tray; nothing
// modelled). Every album gets its own copy of the case with the album's cover (assets/img/discs/<slug>.webp)
// on the paper insert. The cases stand in a ring that turns like the CD carousel in a music shop.
//  - drag / swipe / shift+wheel / the arrow buttons / arrow keys spin it; it coasts and stops on a case;
//  - hover lifts a case a little; a click pulls it out of the rack, the lid opens, the disc slides out
//    and spins, and a liner note says the artist, the album and the songs I liked (YouTube Music links);
//  - Esc, the close button or a click anywhere else puts it back.
// Look: like the board, rendered small (2 CSS px per pixel on big screens) and scaled up with hard edges,
// with the hard pixel shadow of the windows on the page. Motion is smooth (every frame); the rack drifts
// slowly while nobody touches it. Only drawn while on screen. prefers-reduced-motion: no drift, no glides.
// Without WebGL: a plain list of the covers, which opens the same liner notes.
// Test hook: window.DISCS.open(i) / .close() / .spin(i).
import * as THREE from './vendor/three.module.min.js';
import { gltfLoader } from './gltf.js';

const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASSETS = new URL('../', import.meta.url);
const A = (p) => new URL(p, ASSETS).href;
const YTM = (id) => 'https://music.youtube.com/watch?v=' + id;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- the albums (from my YouTube likes)
// [slug, artist, album, year, [[song, YouTube id | null], ...]]. Roughly in the order I listen to them.
const ALBUMS = [
  ['daft-punk', 'Daft Punk', 'Discovery', 2001, [['Digital Love', 'Smi8vAbm_8o'], ['One More Time', 'fa5IWHDbftI']]],
  ['busty-and-the-bass', 'Busty and The Bass', 'Uncommon Good', 2017, [['Dance with Someone!!!!', '5zQIcE5zbKw'], ['Memories And Melodies', 'pS40IIcIObE']]],
  ['ugly-duckling', 'Ugly Duckling', 'Journey to Anywhere', 2000, [['I Did It Like This', 'xUChi0sHDNg']]],
  ['toby-fox', 'Toby Fox', 'DELTARUNE Chapter 2 OST', 2021, [['My Castle Town', 'Bl-YMD6yePc']]],
  ['the-beatles', 'The Beatles', 'Abbey Road', 1969, [['Come Together', 'oolpPmuK2I8'], ['Oh! Darling', '9BznFjbcBVs']]],
  ['joey-valence-brae', 'Joey Valence & Brae', 'PUNK TACTICS', 2022, [['PUNK TACTICS', 'jkDh_AoOBHE'], ['HOOLIGANG', 'nPJJhbYpMcY']]],
  ['laufey', 'Laufey', 'Bewitched', 2023, [['From The Start', 'h8DeZSB2o-c'], ['Promise', 'xlfT2DasD0g']]],
  ['gorillaz', 'Gorillaz', 'Plastic Beach', 2010, [['On Melancholy Hill', 'p00v9ZFhWJM'], ['Rhinestone Eyes', 'q1bTAcMAQDc']]],
  ['nujabes', 'Nujabes', 'Modal Soul', 2005, [['Feather', '0_M2JX-Olv8']]],
  ['c418', 'C418', 'Minecraft – Volume Alpha', 2011, [['Sweden', null], ['Subwoofer Lullaby', null]]],
  ['cory-wong', 'Cory Wong', 'Motivational Music for the Syncopated Soul', 2019, [['Lunchtime', 'chrEIa0ZrEA'], ['Cosmic Sans', 'rd4ng8X1xiY']]],
  ['seb-lowe', 'Seb Lowe', null, null, []],
  ['mark-sparling', 'Mark Sparling', 'A Short Hike OST', 2019, [['See You at the Top', 'fyWN6RjJrLo'], ['Beach Buds', '__NobC-7vfs']]],
  ['masayoshi-takanaka', 'Masayoshi Takanaka', 'Brasilian Skies', 1978, [['Brasilian Skies', 'k0ynTKJZirg'], ['Beleza Pura', '_znPZ7BeEFs']]],
  ['blackalicious', 'Blackalicious', 'A2G', 1999, [['Alphabet Aerobics', 'zlynqOgBAUw'], ['A to G', 'jLK2KOCOTd0']]],
  ['fearless-flyers', 'The Fearless Flyers', 'The Fearless Flyers IV', 2024, [['Blue Angels', 'tmRhOBUbvR8']]],
  ['jack-stauber', 'Jack Stauber', 'Pop Food', 2017, [['Buttercup', 'e2qG5uwDCW4'], ['Two Time', 'HZik4fKw3G0']]],
  ['mild-high-club', 'Mild High Club', 'Skiptracing', 2016, [['Tesselation', 'OeNID491JiQ']]],
  ['release', 'Release', 'Hecho en México', 2015, [['El Puente', 'kui68mEgfTk']]],
  ['bilderbuch', 'Bilderbuch', 'Magic Life', 2017, [['Bungalow', 'b_xAj5Msl58']]],
  ['rikas', 'Rikas', 'Last Train to London', 2025, [['Last Train to London', 'ZFAvPMrUYXs']]],
  ['jamiroquai', 'Jamiroquai', 'Travelling Without Moving', 1996, [['Cosmic Girl', 'VZkRAp9XMIg']]],
  ['louie-zong', 'Louie Zong', 'Hello, World', 2018, [['Hello, World', '5GtWIwTeS-4']]],
  ['souls-of-mischief', 'Souls of Mischief', "93 'til Infinity", 1993, [["93 'Til Infinity", '4Z0TeaTzo_U']]],
  ['mf-doom', 'MF DOOM', 'MM..FOOD', 2004, [['Rapp Snitch Knishes', 'gQtKJbptcns']]],
  ['fkj', 'FKJ', 'Ylang Ylang', 2019, [['Ylang Ylang', null]]],
  ['snails-house', "Snail's House", 'Lumi', 2023, [['Snowy Morning', null]]],
  ['capsule', 'capsule', 'L.D.K. Lounge Designers Killer', 2005, [['Tic Tac', null]]],
].map(([slug, artist, album, year, songs], i) => ({ i, slug, artist, album, year, songs, cover: album ? A(`img/discs/${slug}.webp`) : null }));
const N = ALBUMS.length;
const pad = (n) => String(n).padStart(2, '0');

// ---------------------------------------------------------------- the rack's shape
const STEP = (Math.PI * 2) / N;           // angle between two cases
const RADIUS = (1.3 * N) / (Math.PI * 2); // a case is 1.11 wide (height 1): 1.3 between their middles
// camera per stage shape: wide (desktop) and tall (phones). open: where a pulled-out case goes, in NDC + distance
const WIDE = { fov: 24, cam: [0, 1.25, 5.6], look: [0, 0.18, -0.6], open: { x: -0.3, y: -0.02, d: 3.6, turn: 16 } };
const TALL = { fov: 34, cam: [0, 0.95, 4.6], look: [0, 0.12, -0.6], open: { x: -0.22, y: 0.4, d: 3.7, turn: 10 } };

// ---------------------------------------------------------------- page bits
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sfx = (k) => { try { if (window.SFX && window.SFX.on) window.SFX.play(k); } catch (e) { /* no sound, no harm */ } };

function build(host) {
  host.hidden = false;
  host.classList.add('dsc');
  host.innerHTML = '';
  const label = el('h3', 'dsc-label', `music on repeat <small>&middot; ${N}</small>`);
  label.id = 'dsc-h';
  const stage = el('div', 'dsc-stage');
  stage.setAttribute('role', 'group'); stage.setAttribute('aria-labelledby', 'dsc-h');
  const still = el('img', 'dsc-still');
  still.alt = ''; still.loading = 'lazy'; still.decoding = 'async';
  const tall = matchMedia('(max-width: 700px)').matches;
  still.src = A(tall ? 'img/discs/still-tall.webp' : 'img/discs/still.webp');
  still.width = tall ? 390 : 720; still.height = tall ? 430 : 235;
  still.onerror = () => still.remove();
  stage.append(still);
  const prev = el('button', 'dsc-btn prev', '&lsaquo;'); prev.type = 'button'; prev.setAttribute('aria-label', 'Previous album');
  const next = el('button', 'dsc-btn next', '&rsaquo;'); next.type = 'button'; next.setAttribute('aria-label', 'Next album');
  const cap = el('p', 'dsc-cap'); cap.setAttribute('aria-hidden', 'true');
  const hint = el('p', 'dsc-hint', '<span class="m">drag or click a case</span><span class="t">swipe, tap a case</span>');
  hint.setAttribute('aria-hidden', 'true');
  // the list: every album as a button. With the 3D it is for keyboards and screen readers (out of sight);
  // without it, it is the whole thing: a wall of covers
  const list = el('ol', 'dsc-list');
  list.setAttribute('aria-label', 'Albums');
  for (const a of ALBUMS) {
    const li = el('li');
    const b = el('button', 'dsc-item');
    b.type = 'button'; b.dataset.i = a.i;
    b.innerHTML = (a.cover ? `<img src="${a.cover}" alt="" width="128" height="128" loading="lazy" decoding="async">` : '<span class="dsc-cdr" aria-hidden="true"></span>') +
      `<span class="dsc-item-t">${esc(a.artist)}${a.album ? `<span class="dsc-sr"> &mdash; ${esc(a.album)}</span>` : ''}</span>`;
    li.append(b); list.append(li);
  }
  // the liner note of the album that is out
  const note = el('div', 'dsc-note');
  note.hidden = true; note.setAttribute('role', 'dialog'); note.setAttribute('aria-modal', 'false'); note.tabIndex = -1;
  stage.append(prev, next, cap, note);
  host.append(label, stage, hint, list);
  return { host, stage, still, prev, next, cap, hint, list, note };
}

// the liner note: the big cover, the artist, the album and the songs (each one a YouTube Music link)
function fillNote(note, a) {
  const songs = a.songs.map(([t, id], k) => `<li><span class="n">${k + 1}.</span> ${id ? `<a href="${YTM(id)}" target="_blank" rel="noopener">${esc(t)}<span class="dsc-sr"> (YouTube Music, new tab)</span></a>` : `<span>${esc(t)}</span>`}</li>`).join('');
  note.setAttribute('aria-label', a.album ? `${a.artist}, ${a.album}` : a.artist);
  note.innerHTML =
    '<span class="tape" aria-hidden="true"></span>' +
    `<button class="dsc-x" type="button" aria-label="Close">close <b aria-hidden="true">&times;</b></button>` +
    `<p class="dsc-no">No. ${pad(a.i + 1)} / ${N}</p>` +
    (a.cover ? `<img class="dsc-cover" src="${a.cover}" alt="${esc(a.album)} cover" width="256" height="256">` : '') +
    `<h4 class="dsc-artist">${esc(a.artist)}</h4>` +
    (a.album ? `<p class="dsc-album"><i>${esc(a.album)}</i> &middot; ${a.year}</p>` : '<p class="dsc-album">a burned CD with just the name on it</p>') +
    (songs ? `<ol class="dsc-songs">${songs}</ol>` : '') +
    (a.songs.some((s) => s[1]) ? '<p class="dsc-ym">the songs open on YouTube Music &nearr;</p>' : '');
}

// a CD-R with the name in marker, for the one without a cover
function cdrCanvas(name) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(40, 60, 120, .18)'; g.lineWidth = 2;   // the ruled lines of a blank insert
  for (let y = 150; y < S - 20; y += 22) { g.beginPath(); g.moveTo(22, y); g.lineTo(S - 22, y); g.stroke(); }
  g.save(); g.translate(S / 2, 104); g.rotate(-5 * DEG);
  g.fillStyle = '#141a3a'; g.strokeStyle = '#141a3a'; g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 62px Instrument, serif'; g.lineWidth = 3.5;
  g.strokeText(name, 0, 0); g.fillText(name, 0, 0);
  g.restore();
  g.fillStyle = '#c9ef4b'; g.fillRect(40, 140, 120, 9);              // a stroke of highlighter
  return cv;
}

// ---------------------------------------------------------------- the 3D
async function start(ui) {
  const { stage, note, cap, prev, next, list } = ui;
  const glc = document.createElement('canvas');
  let renderer;
  try {
    const ctx = glc.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true }) || glc.getContext('webgl', { alpha: true, antialias: false });
    if (!ctx) throw new Error('no WebGL');
    renderer = new THREE.WebGLRenderer({ canvas: glc, context: ctx, alpha: true, antialias: false });
  } catch (e) { return false; }
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const ANISO = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const texLoader = new THREE.TextureLoader();
  const loadTex = (url) => new Promise((res) => texLoader.load(url, res, undefined, () => res(null)));
  const [gltf, covers] = await Promise.all([
    gltfLoader().loadAsync(A('3d/models/cd_jewel_case.glb')),
    Promise.all(ALBUMS.map((a) => (a.cover ? loadTex(a.cover) : document.fonts.load('italic 62px Instrument').catch(() => {}).then(() => new THREE.CanvasTexture(cdrCanvas(a.artist)))))),
  ]);
  const proto = gltf.scene.getObjectByName('case');
  if (!proto) throw new Error('discs: no case in the model');

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xefe8d3, 7.5, 17);          // the far side of the rack fades into the paper
  scene.add(new THREE.HemisphereLight(0xfff8ea, 0x8a8070, 1.5));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(-3, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfeeff, 1.0); rim.position.set(4, 2, -5); scene.add(rim);
  const rack = new THREE.Group(); scene.add(rack);

  // one copy of the case per album; only the cover material is its own
  const cases = ALBUMS.map((a, i) => {
    const root = proto.clone(true);
    const wrap = new THREE.Group(); wrap.add(root); wrap.userData.i = i;
    const parts = {};
    root.traverse((o) => {
      if (o.name) parts[o.name] = o;
      if (o.isMesh) { o.userData.i = i; o.material = o.material.clone(); }
    });
    const t = covers[i];
    if (t) {
      t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = ANISO;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
      parts.cover.material.map = t; parts.cover.material.needsUpdate = true;
    }
    if (parts.lidplastic) { parts.lidplastic.material.opacity = 0.32; parts.lidplastic.renderOrder = 2; }
    rack.add(wrap);
    return {
      a, wrap, lid: parts.lid, disc: parts.disc,
      lid0: parts.lid.quaternion.clone(), disc0: parts.disc.quaternion.clone(), discP: parts.disc.position.clone(),
      lift: 0, liftT: 0, out: 0, outT: 0, spin: 0,
    };
  });

  // ---------------------------------------------------------------- canvas, camera, layout
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  const out = el('canvas', 'dsc-canvas'); out.setAttribute('aria-hidden', 'true');
  const g2 = out.getContext('2d');
  const shade = document.createElement('canvas'), gs = shade.getContext('2d');
  stage.prepend(out);
  let W = 0, H = 0, PX = 2, L = WIDE;
  function layout() {
    const cw = stage.clientWidth, ch = stage.clientHeight;
    if (!cw || !ch) return false;
    PX = cw >= 700 ? 2 : 1;                            // phones: 1 CSS px a pixel (3 real ones), or the covers go to mush
    W = Math.max(8, Math.round(cw / PX)); H = Math.max(8, Math.round(ch / PX));
    for (const c of [out, glc, shade]) { c.width = W; c.height = H; }
    renderer.setSize(W, H, false);
    L = cw / ch < 1.25 ? TALL : WIDE;
    cam.fov = L.fov; cam.aspect = W / H;
    cam.position.set(...L.cam); cam.lookAt(...L.look); cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    dirty = true;
    return true;
  }

  // ---------------------------------------------------------------- state
  let ang = 0, vel = 0, snapTo = null;      // the rack's turn (rad), its coasting speed (rad/s), a case to stop on
  let openI = -1, hoverI = -1, dirty = true, visible = false, raf = 0, last = 0;
  let touchedAt = -1e9, over = false;       // the drift waits while the mouse is on it and for a while after a touch
  const front = () => (((Math.round(-ang / STEP)) % N) + N) % N;
  // the nearest rack angle that puts case i in front
  const angFor = (i) => { const base = -i * STEP; return base + Math.round((ang - base) / (Math.PI * 2)) * Math.PI * 2; };
  let lastFront = 0, lastTick = 0;

  const ease = (cur, to, rate, dt) => (STILL ? to : cur + (to - cur) * (1 - Math.exp(-rate * dt)));
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _p = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

  function step(dt, now) {
    let moving = false;
    // the rack: dragged, coasting, stopping on a case, or drifting
    if (drag) { /* the pointer moves it */ }
    else if (snapTo !== null) {
      const d = snapTo - ang;
      if (STILL || Math.abs(d) < 1e-4) { ang = snapTo; snapTo = null; vel = 0; }
      else { ang += d * (1 - Math.exp(-9 * dt)); moving = true; }
    } else if (Math.abs(vel) > 0.02) {
      ang += vel * dt; vel *= Math.exp(-2.6 * dt); moving = true;
      if (Math.abs(vel) < 0.35) { snapTo = angFor(front()); vel = 0; }
    } else if (!STILL && openI < 0 && !over && now - touchedAt > 6000 && document.hasFocus()) {
      ang -= 0.055 * dt; moving = true;       // drifts to the next case every few seconds
    }
    if (openI >= 0) moving = true;            // the disc spins while it is out
    const f = front();
    if (f !== lastFront) {
      lastFront = f;
      if (now - touchedAt < 6000 && now - lastTick > 55) { lastTick = now; sfx('wheel'); }
      if (hoverI < 0) caption();
    }
    // every case: lift on hover, out when open
    for (const c of cases) {
      c.liftT = c.a.i === hoverI && c.a.i !== openI ? 1 : 0;
      c.outT = c.a.i === openI ? 1 : 0;
      const l0 = c.lift, o0 = c.out;
      c.lift = ease(c.lift, c.liftT, 14, dt); c.out = ease(c.out, c.outT, c.outT ? 5.5 : 7, dt);
      if (Math.abs(c.lift - c.liftT) < 1e-3) c.lift = c.liftT;
      if (Math.abs(c.out - c.outT) < 1e-3) c.out = c.outT;
      if (c.lift !== l0 || c.out !== o0) moving = true;
      if (c.out > 0 && !STILL) c.spin += dt * 2.4 * Math.min(1, c.out * 1.5);
    }
    return moving;
  }

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function pose() {
    for (const c of cases) {
      const phi = c.a.i * STEP + ang;
      const k = c.lift;
      // on the rack: standing on the ring, facing out
      _p.set(Math.sin(phi) * RADIUS, 0.09 * k, Math.cos(phi) * RADIUS - RADIUS);
      _p.addScaledVector(_v.set(Math.sin(phi), 0, Math.cos(phi)), 0.18 * k);
      _q.setFromAxisAngle(Y, phi);
      _q2.setFromAxisAngle(X, -0.12 * k); _q.multiply(_q2);
      const o = c.out;
      if (o > 0) {
        // pulled out: up out of the rack first, then to its place in front of the camera, turning to it
        const e = smooth(0, 1, o);
        const ot = L.open;
        const tgt = new THREE.Vector3(ot.x, ot.y, 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(ot.d).add(cam.position);
        const up = Math.sin(Math.PI * Math.min(1, o * 1.4)) * 0.35 * (1 - e);
        _p.lerp(tgt, e); _p.y += up;
        _q2.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(Y, ot.turn * DEG));
        _q.slerp(_q2, e);
      }
      c.wrap.position.copy(_p); c.wrap.quaternion.copy(_q);
      // the lid opens on its hinge, the CD slides out of the tray to the right and spins
      const lidA = smooth(0.35, 0.85, o) * 58 * DEG;
      c.lid.quaternion.copy(c.lid0).multiply(_q2.setFromAxisAngle(X, lidA));
      const s = smooth(0.55, 1, o);
      c.disc.position.copy(c.discP); c.disc.position.z -= s * 1.05; c.disc.position.x += s * 0.06;
      c.disc.quaternion.copy(c.disc0).multiply(_q2.setFromAxisAngle(Y, -c.spin));
    }
  }

  function render() {
    pose();
    renderer.render(scene, cam);
    // a hard pixel shadow down and to the right, like the windows and the board
    gs.globalCompositeOperation = 'copy'; gs.drawImage(glc, 0, 0);
    gs.globalCompositeOperation = 'source-in'; gs.fillStyle = 'rgba(22, 33, 63, .3)'; gs.fillRect(0, 0, W, H);
    g2.clearRect(0, 0, W, H);
    const o = PX === 2 ? 2 : 3;
    g2.drawImage(shade, o, o + 1);
    g2.drawImage(glc, 0, 0);
  }

  function frame(now) {
    raf = 0;
    if (!visible) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    const moving = step(dt, now);
    if (moving || dirty) { dirty = false; render(); }
    if (!STILL || moving) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) { last = 0; raf = requestAnimationFrame(frame); } };

  // ---------------------------------------------------------------- what is under the pointer
  const ray = new THREE.Raycaster();
  function pick(e) {
    const r = out.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const h = ray.intersectObject(rack, true).find((x) => x.object.visible);
    if (!h) return -1;
    const i = h.object.userData.i;
    // the far side of the ring is only scenery: only the front half can be picked
    const phi = i * STEP + ang;
    return i === openI || Math.cos(phi) > 0.2 ? i : -1;
  }
  function caption(i = hoverI >= 0 ? hoverI : openI >= 0 ? openI : front()) {
    const a = ALBUMS[i];
    cap.innerHTML = `<b>${esc(a.artist)}</b>${a.album ? ` <i>${esc(a.album)}</i>` : ''}`;
  }

  // ---------------------------------------------------------------- open / close
  let opener = null;
  function open(i, how) {
    i = ((i % N) + N) % N;
    if (openI === i) return;
    touchedAt = performance.now();
    openI = i; hoverI = -1; vel = 0; snapTo = angFor(i);
    lastFront = i;
    fillNote(note, ALBUMS[i]);
    note.hidden = false;
    stage.classList.add('dsc-open');
    note.classList.remove('in'); void note.offsetWidth; note.classList.add('in');
    caption(i);
    sfx('open');
    if (how === 'key') { opener = document.activeElement; note.focus({ preventScroll: true }); }
    dirty = true; kick();
  }
  function close(how) {
    if (openI < 0) return;
    openI = -1; touchedAt = performance.now();
    note.hidden = true; note.classList.remove('in');
    stage.classList.remove('dsc-open');
    caption();
    sfx('close');
    if (how === 'key' && opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
    dirty = true; kick();
  }
  function spinBy(d) {
    touchedAt = performance.now();
    if (openI >= 0) close();
    vel = 0; snapTo = angFor(front()) - d * STEP;
    kick();
  }
  function spinTo(i) { touchedAt = performance.now(); vel = 0; snapTo = angFor(i); kick(); }

  note.addEventListener('click', (e) => {
    const x = e.target.closest('.dsc-x');
    if (x) { e.preventDefault(); close(e.detail === 0 ? 'key' : 'mouse'); }
  });
  prev.addEventListener('click', (e) => { e.preventDefault(); sfx('wheel'); spinBy(-1); });
  next.addEventListener('click', (e) => { e.preventDefault(); sfx('wheel'); spinBy(1); });
  // the list: focus turns the rack to the album, a press opens it
  list.addEventListener('focusin', (e) => { const b = e.target.closest('.dsc-item'); if (b && openI < 0) { spinTo(+b.dataset.i); } });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('.dsc-item'); if (!b) return;
    e.preventDefault(); open(+b.dataset.i, 'key');
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openI >= 0) { close(stage.contains(document.activeElement) ? 'key' : 'mouse'); }
  });
  stage.tabIndex = 0;
  stage.setAttribute('aria-label', 'A turning rack of my CDs. Left and right arrows turn it, Enter opens the one in front.');
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); sfx('wheel'); spinBy(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); sfx('wheel'); spinBy(1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(front(), 'key'); }
  });
  // a click anywhere outside the open case and its note puts it back
  document.addEventListener('pointerdown', (e) => {
    if (openI < 0) return;
    if (note.contains(e.target) || e.target === out || ui.list.contains(e.target)) return;
    close('mouse');
  });

  // ---------------------------------------------------------------- drag, swipe, wheel, hover
  let drag = null;
  out.style.touchAction = 'pan-y';
  out.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, lt: performance.now(), v: 0, on: false, touch: e.pointerType !== 'mouse', hit: pick(e) };
    touchedAt = performance.now();
  });
  out.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      const tx = e.clientX - drag.x, ty = e.clientY - drag.y;
      if (!drag.on && Math.hypot(tx, ty) > (drag.touch ? 9 : 5) && (!drag.touch || Math.abs(tx) > Math.abs(ty) * 1.2)) {
        drag.on = true; out.style.cursor = 'grabbing'; snapTo = null; vel = 0;
        try { out.setPointerCapture(e.pointerId); } catch (_) {}
        if (openI >= 0) close();
        hoverI = -1;
      }
      if (drag.on) {
        const now = performance.now(), dx = e.clientX - drag.lx;
        const per = STEP / Math.max(60, out.clientWidth * (L === WIDE ? 0.11 : 0.3));   // one case per this many px
        ang += dx * per;
        const dtm = Math.max(1, now - drag.lt);
        drag.v = drag.v * 0.6 + ((dx * per) / (dtm / 1000)) * 0.4;
        drag.lx = e.clientX; drag.lt = now; touchedAt = now;
        dirty = true; kick();
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const i = pick(e);
    if (i !== hoverI) { hoverI = i === openI ? -1 : i; caption(); dirty = true; kick(); }
    out.style.cursor = i >= 0 && i !== openI ? 'pointer' : 'grab';
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; out.style.cursor = '';
    if (d.on) {
      const fresh = performance.now() - d.lt < 80;
      vel = STILL || !fresh ? 0 : Math.max(-9, Math.min(9, d.v));
      if (Math.abs(vel) < 0.35) { vel = 0; snapTo = angFor(front()); }
      kick();
      return;
    }
    if (e.type !== 'pointerup') return;
    const i = d.hit >= 0 ? d.hit : pick(e);
    if (i >= 0 && i !== openI) open(i);
    else if (openI >= 0) close();
  };
  out.addEventListener('pointerup', end);
  out.addEventListener('pointercancel', end);
  stage.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') over = true; });
  stage.addEventListener('pointerleave', () => { over = false; if (hoverI >= 0) { hoverI = -1; caption(); dirty = true; kick(); } });
  let lastWheel = 0;
  out.addEventListener('wheel', (e) => {
    if (!(e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) return;   // plain wheel: the page scrolls
    e.preventDefault();
    const now = performance.now(); if (now - lastWheel < 120) return; lastWheel = now;
    sfx('wheel');
    spinBy((e.deltaX || e.deltaY) > 0 ? 1 : -1);
  }, { passive: false });

  // ---------------------------------------------------------------- go live
  if (!layout()) { await new Promise((r) => requestAnimationFrame(r)); layout(); }
  visible = true;
  render(); caption();
  ui.host.classList.add('live');
  new ResizeObserver(() => { if (layout()) { dirty = true; if (STILL) render(); kick(); } }).observe(stage);
  new IntersectionObserver((es) => {
    visible = es[es.length - 1].isIntersecting;
    if (visible) { dirty = true; kick(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(stage);
  kick();
  window.DISCS = { open: (i) => open(i), close: () => close(), spin: spinTo, albums: ALBUMS, get front() { return front(); } };
  window.dispatchEvent(new CustomEvent('discs:ready'));
  return true;
}

// without WebGL: the list of covers is the whole thing, and opens the same liner notes
function plain(ui) {
  ui.host.classList.add('flat');
  ui.list.addEventListener('click', (e) => {
    const b = e.target.closest('.dsc-item'); if (!b) return;
    e.preventDefault();
    fillNote(ui.note, ALBUMS[+b.dataset.i]); ui.note.hidden = false; ui.note.focus({ preventScroll: true });
    sfx('open');
  });
  ui.note.addEventListener('click', (e) => { if (e.target.closest('.dsc-x')) { e.preventDefault(); ui.note.hidden = true; sfx('close'); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ui.note.hidden) { ui.note.hidden = true; sfx('close'); } });
}

// ---------------------------------------------------------------- mount: when the section comes near the screen,
// or earlier in the background, once the board is in (board.js 'board:ready') and the browser is idle
const host = document.querySelector('.fav-music');
if (host) {
  const ui = build(host);
  let started = false;
  const go = () => {
    if (started) return; started = true;
    start(ui).then((ok) => { if (!ok) plain(ui); }).catch((e) => { console.warn('discs: no 3D', e && (e.message || e)); plain(ui); });
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '700px 0px' });
    io.observe(host);
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 300));
    if (window.BOARD) idle();
    else {
      addEventListener('board:ready', idle, { once: true });
      const late = () => setTimeout(idle, 9000);
      if (document.readyState === 'complete') late(); else addEventListener('load', late, { once: true });
    }
  } else go();
}
