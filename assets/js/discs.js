// discs.js - my music: a turning CD tower of jewel cases in "My taste" (index.html .fav-music).
// The case is a downloaded model, "CD + Jewel Case" by bloobloo (CC BY 4.0, Sketchfab), packed into
// assets/3d/models/cd_jewel_case.glb (the open lid shut on its own hinge, the CD put into its tray; nothing
// modelled). Every album gets a copy of the case with its cover on the paper insert. The cases stand on the
// boards of a round shop rack that turns like the CD carousel in a music shop: a ring of bookcases, every one a
// copy of "PSX Style Wooden Bookshelf" by profileFromHere (CC BY 4.0, Sketchfab; assets/3d/models/psx_bookshelf.glb,
// packed by tools/build_bookshelf_glb.py: only its texture shrunk to 128 px, nothing modelled), stretched to hold
// three columns of cases on its three middle boards; its painted books show above, below and in the free spots.
//  - drag / swipe / shift+wheel / arrow keys spin it (up and down pick the shelf); it coasts and stops;
//  - hover lifts a case a little; a click pulls it out of the rack, the lid opens, the disc slides out
//    and spins, and a liner note says the artist, the album and the songs I like;
//  - every song can be played right there: YouTube's player runs unseen in the background (owner's wish),
//    the note shows a progress bar (youtube-nocookie.com; nothing from YouTube loads before a case is opened).
//    The page's iPod music pauses when a song starts, and a song pauses when the iPod starts;
//  - Esc, the close button or a click anywhere else puts it back (and stops the song).
// Speed: the rack cases are instanced (one draw call per part of the model for all of them, ~10 in all) and
// their covers come from one picture (assets/img/discs/atlas.webp, 128 px each); only the case that is
// out is a full copy, with the 256 px cover. The bookcases are one more InstancedMesh (one draw call, 76
// triangles each, nearest-filtered texture), never picked: the mouse only finds cases.
// Look: like the board, rendered small (2 CSS px per pixel on big screens) and scaled up with hard edges,
// with the hard pixel shadow of the windows on the page. Motion is smooth (every frame); the rack drifts
// slowly while nobody touches it. Only drawn while on screen. prefers-reduced-motion: no drift, no glides.
// Without WebGL: a plain wall of the covers, which opens the same liner notes.
// Test hook: window.DISCS.open(i) / .close() / .spin(i).
import * as THREE from './vendor/three.module.min.js';
import { gltfLoader } from './gltf.js';
import { ALBUMS as LIST, ATLAS } from './discs-data.js';

const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASSETS = new URL('../', import.meta.url);
const A = (p) => new URL(p, ASSETS).href;
const YTM = (id) => 'https://music.youtube.com/watch?v=' + id;
const DEG = Math.PI / 180;

// [slug, artist, album, year, [[song, YouTube id | null, 0 if YouTube keeps it off other sites, "from" another album], ...]]
const ALBUMS = LIST.map(([slug, artist, album, year, songs], i) => ({
  i, slug, artist, album, year,
  songs: songs.map(([t, id, emb, from]) => ({ t, id: id || null, play: !!id && emb !== 0, from: from || null })),
  cover: album ? A(`img/discs/${slug}.webp`) : null,
  tile: album ? ATLAS.slugs.indexOf(slug) : -1,
}));
const N = ALBUMS.length;
const SONGS = ALBUMS.reduce((n, a) => n + a.songs.length, 0);
const pad = (n) => String(n).padStart(2, '0');

// ---------------------------------------------------------------- the rack's shape
const TIERS = 3;                            // three shelves of cases, one on another
const PER = 3;                              // columns of cases on one bookcase
const COLS = Math.ceil(N / TIERS / PER) * PER;  // (the last bookcase may have a free column: books show there)
const UNITS = COLS / PER;                   // bookcases in the ring
const STEP = (Math.PI * 2) / COLS;          // angle between two columns
// the bookcase model (psx_bookshelf.glb, its own units): front +x, up +y, centred; 10.12 wide, 11.84 tall; the
// painted back board (the books) at x 0.613, the boards' front edge at 0.863; the tops of the three middle boards.
// The two outer shelves (top and bottom) keep only their painted books.
const BK = { w: 10.124, inner: 9.678, back: 0.613, front: 0.863, boards: [1.374, -0.823, -3.072] };
const SY = 0.54, SX = 0.54, SZ = (PER * 1.3) / BK.w;   // a case is 1.11 wide (height 1): 1.3 of the front each
const RADIUS = (PER * 1.3) / (2 * Math.tan(Math.PI / UNITS)); // from the middle to the bookcases' fronts
const PITCH = (BK.inner * SZ) / PER;        // between the middles of two cases on one board
const TIER_Y = BK.boards.map((b) => b * SY); // album i: column i / 3, shelf i % 3 (top first); its bottom on the board
const colOf = (i) => Math.floor(i / TIERS), tierOf = (i) => i % TIERS;
// camera per stage shape: wide (desktop) and tall (phones). open: where a pulled-out case goes, in NDC + distance
const WIDE = { fov: 30, cam: [0, 1.8, 12.6], look: [0, -0.05, -0.6], open: { x: -0.3, y: -0.02, d: 4.4, turn: 16 } };
const TALL = { fov: 40, cam: [0, 1.6, 10.0], look: [0, -0.1, -0.6], open: { x: 0, y: 0.05, d: 4.2, turn: 8 } };

// ---------------------------------------------------------------- page bits
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sfx = (k) => { try { if (window.SFX && window.SFX.on) window.SFX.play(k); } catch (e) { /* no sound, no harm */ } };

function build(host) {
  host.hidden = false;
  host.classList.add('dsc');
  host.innerHTML = '';
  const label = el('h3', 'dsc-label', `music on repeat <small>&middot; ${N} discs, ${SONGS} songs</small>`);
  label.id = 'dsc-h';
  const stage = el('div', 'dsc-stage');
  stage.setAttribute('role', 'group'); stage.setAttribute('aria-labelledby', 'dsc-h');
  const still = el('img', 'dsc-still');
  still.alt = ''; still.loading = 'lazy'; still.decoding = 'async';
  const tall = matchMedia('(max-width: 700px)').matches;
  still.src = A(tall ? 'img/discs/still-tall.webp' : 'img/discs/still.webp');
  still.width = tall ? 390 : 720; still.height = tall ? 440 : 310;
  still.onerror = () => still.remove();
  stage.append(still);
  const cap = el('p', 'dsc-cap'); cap.setAttribute('aria-hidden', 'true');
  const hint = el('p', 'dsc-hint', '<span class="m">drag to turn it, click a case to take it out</span><span class="t">swipe to turn it, tap a case to take it out</span>');
  hint.setAttribute('aria-hidden', 'true');
  // the list: every album as a button. With the 3D it is for keyboards and screen readers (out of sight);
  // without it, it is the whole thing: a wall of covers (their pictures are only put in then)
  const list = el('ol', 'dsc-list');
  list.setAttribute('aria-label', 'Albums');
  for (const a of ALBUMS) {
    const li = el('li');
    const b = el('button', 'dsc-item');
    b.type = 'button'; b.dataset.i = a.i;
    b.innerHTML = `<span class="dsc-item-t">${esc(a.artist)}${a.album ? `<span class="dsc-sr"> &mdash; ${esc(a.album)}</span>` : ''}</span>`;
    li.append(b); list.append(li);
  }
  // the liner note of the album that is out
  const note = el('div', 'dsc-note');
  note.hidden = true; note.setAttribute('role', 'dialog'); note.setAttribute('aria-modal', 'false'); note.tabIndex = -1;
  stage.append(cap, note);
  host.append(label, stage, hint, list);
  return { host, stage, still, cap, hint, list, note };
}

// ---------------------------------------------------------------- the liner note
// the big cover, the artist, the album, the little screen (empty until something plays) and the songs:
// each one a play button and a YouTube Music link
const PLAY_SVG = '<i class="dsc-ico" aria-hidden="true"></i>';
function fillNote(note, a) {
  const songs = a.songs.map((s, k) => {
    const yt = s.id ? `<a class="dsc-yt" href="${YTM(s.id)}" target="_blank" rel="noopener" aria-label="${esc(s.t)} on YouTube Music (new tab)">&nearr;&#xFE0E;</a>` : '';
    const btn = s.play ? `<button class="dsc-play" type="button" data-k="${k}" aria-label="Play ${esc(s.t)}">${PLAY_SVG}</button>` : '<span class="dsc-play off" aria-hidden="true"></span>';
    return `<li data-k="${k}">${btn}<span class="dsc-t"><span class="n">${k + 1}.</span> ${esc(s.t)}${s.from ? `<small> from <i>${esc(s.from)}</i></small>` : ''}</span>${yt}</li>`;
  }).join('');
  note.setAttribute('aria-label', a.album ? `${a.artist}, ${a.album}` : a.artist);
  note.innerHTML =
    '<span class="tape" aria-hidden="true"></span>' +
    `<button class="dsc-x" type="button" aria-label="Close">close <b aria-hidden="true">&times;</b></button>` +
    `<p class="dsc-no">No. ${pad(a.i + 1)} / ${N}</p>` +
    (a.cover ? `<img class="dsc-cover" src="${a.cover}" alt="${esc(a.album)} cover" width="256" height="256">` : '') +
    `<h4 class="dsc-artist">${esc(a.artist)}</h4>` +
    (a.album ? `<p class="dsc-album"><i>${esc(a.album)}</i>${a.year ? ` &middot; ${a.year}` : ''}</p>` : '<p class="dsc-album">a burned CD with just the name on it</p>') +
    (a.songs.some((s) => s.play) ?
      '<div class="dsc-screen" hidden><div class="dsc-tv"><div class="dsc-yt-slot"></div></div>' +
      '<div class="dsc-ctl"><button class="dsc-prev" type="button" aria-label="Previous song"><i aria-hidden="true"></i></button>' +
      '<button class="dsc-pp" type="button" aria-label="Pause"><i class="dsc-ico" aria-hidden="true"></i></button>' +
      '<button class="dsc-next" type="button" aria-label="Next song"><i aria-hidden="true"></i></button>' +
      '<p class="dsc-now" aria-live="polite"></p></div>' +
      '<p class="dsc-pos" aria-hidden="true"><span class="dsc-bar"><i></i></span><span class="dsc-time">0:00</span></p></div>' : '') +
    (songs ? `<ol class="dsc-songs">${songs}</ol>` : '') +
    (a.songs.some((s) => s.id) ? '<p class="dsc-ym">&#9656; plays it here &middot; &nearr;&#xFE0E; opens it on YouTube Music</p>' : '');
}

// ---------------------------------------------------------------- the player: YouTube's own, in the note
// The IFrame API is only fetched on the first press of a play button. One song at a time on the whole page.
const YT_HOST = 'https://www.youtube-nocookie.com';
let ytApi = null;
function loadYT() {
  if (!ytApi) ytApi = new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res(window.YT);
    const before = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (before) try { before(); } catch (e) {} res(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
    s.onerror = () => { ytApi = null; rej(new Error('no YouTube')); };
    document.head.append(s);
  });
  return ytApi;
}
const pageAudio = () => (window.PLAYER && window.PLAYER.audio) || document.querySelector('.ipod audio');

function makePlayer(note) {
  let a = null, yt = null, k = -1, playing = false, ready = false, want = -1, stuckT = 0, hooked = null, errs = 0;
  const q = (s) => note.querySelector(s);
  const playable = () => a.songs.map((s, i) => (s.play ? i : -1)).filter((i) => i >= 0);
  function ui() {
    if (!a) return;
    for (const li of note.querySelectorAll('.dsc-songs li')) {
      const kk = +li.dataset.k, on = kk === k, b = li.querySelector('button.dsc-play');
      li.classList.toggle('on', on); li.classList.toggle('playing', on && playing);
      if (b) b.setAttribute('aria-label', `${on && playing ? 'Pause' : 'Play'} ${a.songs[kk].t}`);
    }
    const pp = q('.dsc-pp');
    if (pp) { pp.setAttribute('aria-label', playing ? 'Pause' : 'Play'); pp.classList.toggle('playing', playing); }
    const now = q('.dsc-now');
    if (now && k >= 0) now.innerHTML = `<span>${playing ? 'now playing' : 'paused'}</span> ${esc(a.songs[k].t)}`;
  }
  // the page's iPod music: hush it when a song starts; if the visitor starts it again, the song gives way
  const onPageAudio = () => { if (playing && yt) { try { yt.pauseVideo(); } catch (e) {} } };
  function hookAudio() {
    const au = pageAudio();
    if (au && hooked !== au) { if (hooked) hooked.removeEventListener('play', onPageAudio); au.addEventListener('play', onPageAudio); hooked = au; }
    return au;
  }
  function hush() { const au = hookAudio(); if (au && !au.paused) au.pause(); }

  function go(kk) {
    if (!a || !a.songs[kk] || !a.songs[kk].play) return;
    k = kk; want = kk; playing = false;
    const scr = q('.dsc-screen');
    if (scr && scr.hidden) { scr.hidden = false; note.classList.add('tv'); }
    ui();
    const now = q('.dsc-now'); if (now) now.innerHTML = `<span>loading</span> ${esc(a.songs[kk].t)}`;
    hush();
    if (yt && ready) { yt.loadVideoById(a.songs[kk].id); armStuck(); return; }
    if (yt) return;   // still starting: onReady plays `want`
    const slot = q('.dsc-yt-slot');
    const mine = a;
    loadYT().then((YT) => {
      if (a !== mine || !slot.isConnected) return;
      const div = el('div'); slot.append(div);
      yt = new YT.Player(div, {
        host: YT_HOST, videoId: a.songs[want].id, width: '100%', height: '100%',
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, origin: location.origin },
        events: {
          onReady: () => { ready = true; try { yt.getIframe().title = `${a.artist}: ${a.songs[want].t} (YouTube player)`; } catch (e) {} if (a.songs[want].id !== currentId()) yt.loadVideoById(a.songs[want].id); else yt.playVideo(); armStuck(); },
          onStateChange: (e) => {
            const S = window.YT.PlayerState;
            if (e.data === S.PLAYING) { playing = true; errs = 0; clearTimeout(stuckT); note.classList.remove('stuck'); hush(); sync(); pos(); }
            else if (e.data === S.PAUSED) { playing = false; }
            else if (e.data === S.ENDED) { playing = false; step(1, true); }
            ui();
          },
          onError: () => {   // removed, or its owner keeps it off other sites: the link still works; go on
            const li = note.querySelector(`.dsc-songs li[data-k="${k}"]`);
            if (li) { li.classList.add('gone'); const b = li.querySelector('button.dsc-play'); if (b) b.replaceWith(Object.assign(el('span', 'dsc-play off'), { ariaHidden: 'true' })); }
            if (a && a.songs[k]) a.songs[k].play = false;
            playing = false; ui();
            if (++errs < 3) setTimeout(() => step(1, true), 600);   // not on and on: YouTube may be down for this visitor
            else { const now = q('.dsc-now'); if (now) now.textContent = "YouTube won't play here right now. The \u2197\uFE0E links still work."; }
          },
        },
      });
    }).catch(() => {
      const now = q('.dsc-now'); if (now) now.textContent = "YouTube didn't load. The links still work.";
    });
  }
  const currentId = () => { try { const u = yt.getVideoUrl(); return (u.match(/[?&]v=([\w-]{11})/) || [])[1]; } catch (e) { return null; } };
  // phones sometimes refuse to start a player the page made; then the visitor taps YouTube's own button
  function armStuck() { clearTimeout(stuckT); stuckT = setTimeout(() => { if (!playing) { note.classList.add('stuck'); const now = q('.dsc-now'); if (now && k >= 0) now.innerHTML = `<span>press &#9656; again</span> ${esc(a.songs[k].t)}`; } }, 4000); }
  const mmss = (t) => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  let posT = 0;
  function pos() {
    clearInterval(posT);
    const tick = () => {
      if (!yt || !ready) return;
      let c = 0, d = 0; try { c = yt.getCurrentTime(); d = yt.getDuration(); } catch (e) {}
      const bar = q('.dsc-bar i'), tm = q('.dsc-time');
      if (bar) bar.style.width = (d ? Math.min(100, (c / d) * 100) : 0) + '%';
      if (tm) tm.textContent = mmss(c) + (d ? ' / ' + mmss(d) : '');
    };
    tick(); posT = setInterval(tick, 500);
  }
  function sync() { window.dispatchEvent(new CustomEvent('discs:play', { detail: { album: a.slug, song: a.songs[k].t } })); }
  function step(d, auto) {
    if (!a) return;
    const p = playable(); if (!p.length) return;
    const at = p.indexOf(k);
    const nx = at < 0 ? p[0] : p[at + d];
    if (nx == null) { if (auto) { playing = false; ui(); } else go(d > 0 ? p[0] : p[p.length - 1]); return; }
    go(nx);
  }
  function toggle(kk = k) {
    if (kk < 0) return;
    if (kk !== k || !yt || !ready) return go(kk);
    if (playing) { try { yt.pauseVideo(); } catch (e) {} } else { hush(); try { yt.playVideo(); } catch (e) {} }
  }
  function stop() {
    clearTimeout(stuckT); clearInterval(posT);
    if (yt) { try { yt.stopVideo(); } catch (e) {} try { yt.destroy(); } catch (e) {} }
    yt = null; ready = false; playing = false; k = -1; want = -1; errs = 0;
    note.classList.remove('tv', 'stuck');
  }
  note.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !a) return;
    if (b.classList.contains('dsc-play')) { e.preventDefault(); toggle(+b.dataset.k); }
    else if (b.classList.contains('dsc-pp')) { e.preventDefault(); toggle(); }
    else if (b.classList.contains('dsc-next')) { e.preventDefault(); step(1); }
    else if (b.classList.contains('dsc-prev')) { e.preventDefault(); step(-1); }
  });
  return {
    show(album) { stop(); a = album; fillNote(note, album); if (album.songs.some((s) => s.play)) loadYT().catch(() => {}); },
    stop() { stop(); a = null; },
  };
}

// a CD-R with the name in marker, for the one without a cover
function cdrCanvas(name, S = 256) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.scale(S / 256, S / 256);
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(40, 60, 120, .18)'; g.lineWidth = 2;   // the ruled lines of a blank insert
  for (let y = 150; y < 256 - 20; y += 22) { g.beginPath(); g.moveTo(22, y); g.lineTo(256 - 22, y); g.stroke(); }
  g.save(); g.translate(128, 104); g.rotate(-5 * DEG);
  g.fillStyle = '#141a3a'; g.strokeStyle = '#141a3a'; g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 62px Instrument, serif'; g.lineWidth = 3.5;
  g.strokeText(name, 0, 0); g.fillText(name, 0, 0);
  g.restore();
  g.fillStyle = '#c9ef4b'; g.fillRect(40, 140, 120, 9);              // a stroke of highlighter
  return cv;
}

// ---------------------------------------------------------------- the 3D
async function start(ui) {
  const { stage, note, cap, list } = ui;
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

  const loadImg = (url) => new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  const [gltf, atlasImg, , shelfGltf] = await Promise.all([
    gltfLoader().loadAsync(A('3d/models/cd_jewel_case.glb')),
    loadImg(A('img/discs/atlas.webp')),
    document.fonts.load('italic 62px Instrument').catch(() => {}),
    gltfLoader().loadAsync(A('3d/models/psx_bookshelf.glb')).catch(() => null),
  ]);
  const proto = gltf.scene.getObjectByName('case');
  if (!proto) throw new Error('discs: no case in the model');

  // the covers: one picture of all of them (128 px each), the burned CD drawn into a free square
  const T = ATLAS.tile, AC = ATLAS.cols, AR = Math.ceil((ATLAS.slugs.length + ALBUMS.filter((a) => a.tile < 0).length) / AC);
  const atlas = document.createElement('canvas'); atlas.width = AC * T; atlas.height = AR * T;
  const ag = atlas.getContext('2d');
  ag.fillStyle = '#f4f1e8'; ag.fillRect(0, 0, atlas.width, atlas.height);
  if (atlasImg) ag.drawImage(atlasImg, 0, 0);
  let free = ATLAS.slugs.length;
  for (const a of ALBUMS) if (a.tile < 0) { a.tile = free++; ag.drawImage(cdrCanvas(a.artist, T), (a.tile % AC) * T, Math.floor(a.tile / AC) * T); }
  const atlasTex = new THREE.CanvasTexture(atlas);
  atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.flipY = false; atlasTex.anisotropy = ANISO;
  atlasTex.minFilter = THREE.LinearMipmapLinearFilter; atlasTex.magFilter = THREE.LinearFilter;
  // where album i's cover is in it: uv * zw + xy (half a pixel in from the edges)
  const tileUV = (t) => [((t % AC) * T + 1) / atlas.width, (Math.floor(t / AC) * T + 1) / atlas.height, (T - 2) / atlas.width, (T - 2) / atlas.height];

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4effd, 14, 14 + RADIUS * 1.1);   // the sides of the rack fade into the aqua band (set in layout)
  scene.add(new THREE.HemisphereLight(0xfff8ea, 0x8a8070, 1.5));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(-3, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfeeff, 1.0); rim.position.set(4, 2, -5); scene.add(rim);
  const rack = new THREE.Group(); scene.add(rack);

  // the rack: every part of the case is one InstancedMesh with a copy per album
  const holder = new THREE.Group(); const tmpl = proto.clone(true); holder.add(tmpl); holder.updateMatrixWorld(true);
  const parts = [];
  tmpl.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'cd' || o.name === 'cdlabel') return;    // shut in behind the insert: not worth drawing
    let geo = o.geometry, mat = o.material.clone();
    if (o.name === 'cover') {
      geo = geo.clone();
      const tiles = new Float32Array(N * 4);
      ALBUMS.forEach((a, i) => tiles.set(tileUV(a.tile), i * 4));
      geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tiles, 4));
      mat.map = atlasTex;
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec4 aTile;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = vMapUv * aTile.zw + aTile.xy;\n#endif');
      };
      mat.customProgramCacheKey = () => 'dsc-atlas';
    }
    if (o.name === 'lidplastic') { mat.opacity = 0.32; mat.depthWrite = false; }
    const im = new THREE.InstancedMesh(geo, mat, N);
    im.frustumCulled = false;
    if (o.name === 'lidplastic') im.renderOrder = 2;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rack.add(im);
    parts.push({ im, rel: o.matrixWorld.clone() });
  });
  // picking: one invisible box per case (12 triangles each), never drawn
  const bb = new THREE.Box3().setFromObject(tmpl);
  const boxGeo = new THREE.BoxGeometry(...bb.getSize(new THREE.Vector3()).toArray());
  boxGeo.translate(...bb.getCenter(new THREE.Vector3()).toArray());
  const picker = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial(), N);
  picker.frustumCulled = false;
  // where a case stands: its bottom on the board, its back against the painted back board
  const seat = -bb.min.y + 0.004, deep = RADIUS - (BK.front - BK.back) * SX - bb.min.z + 0.01;

  // the bookcases: one InstancedMesh (one draw call), a copy for every three columns. Scenery only: never picked
  let shelves = null, shelfRel = null;
  const shelfMesh = shelfGltf && (() => { let m = null; shelfGltf.scene.traverse((o) => { if (o.isMesh && !m) m = o; }); return m; })();
  if (shelfMesh) {
    shelfGltf.scene.updateMatrixWorld(true);
    shelfRel = shelfMesh.matrixWorld.clone();
    const mat = shelfMesh.material;
    if (mat.map) { mat.map.magFilter = mat.map.minFilter = THREE.NearestFilter; mat.map.generateMipmaps = false; mat.map.anisotropy = 1; }
    mat.metalness = 0; mat.roughness = 1;
    shelves = new THREE.InstancedMesh(shelfMesh.geometry, mat, UNITS);
    shelves.frustumCulled = false;
    shelves.raycast = () => {};
    rack.add(shelves);
  }
  const _s = new THREE.Vector3(SX, SY, SZ);

  const cases = ALBUMS.map((a) => ({ a, lift: 0, liftT: 0, out: 0, outT: 0, spin: 0, hero: null, m: new THREE.Matrix4() }));

  // the case that is out (and the one going back) is a full copy of the model, with the big cover
  const heroes = [];
  const covers = new Map();
  const texLoader = new THREE.TextureLoader();
  function bigCover(a, h) {
    if (!a.cover) return;
    const set = (t) => { if (h.i === a.i && t) { h.coverMat.map = t; h.coverMat.needsUpdate = true; } };
    if (covers.has(a.i)) return set(covers.get(a.i));
    texLoader.load(a.cover, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = ANISO;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      covers.set(a.i, t); set(t);
    });
  }
  function hero(c) {
    let h = heroes.find((x) => x.i < 0);
    if (!h) {
      const root = proto.clone(true);
      const wrap = new THREE.Group(); wrap.add(root);
      const p = {};
      root.traverse((o) => { if (o.name) p[o.name] = o; if (o.isMesh) o.material = o.material.clone(); });
      if (p.lidplastic) { p.lidplastic.material.opacity = 0.32; p.lidplastic.renderOrder = 2; }
      const t = atlasTex.clone();
      h = { i: -1, wrap, lid: p.lid, disc: p.disc, coverMat: p.cover.material, atlasT: t,
        lid0: p.lid.quaternion.clone(), disc0: p.disc.quaternion.clone(), discP: p.disc.position.clone() };
      heroes.push(h);
    }
    h.i = c.a.i;
    const [x, y, w, hh] = tileUV(c.a.tile);
    h.atlasT.offset.set(x, y); h.atlasT.repeat.set(w, hh);
    h.coverMat.map = h.atlasT; h.coverMat.needsUpdate = true;
    bigCover(c.a, h);
    scene.add(h.wrap);
    c.hero = h;
    return h;
  }
  function unhero(c) { const h = c.hero; if (!h) return; h.i = -1; scene.remove(h.wrap); c.hero = null; c.spin = 0; }

  // ---------------------------------------------------------------- canvas, camera, layout
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  const out = el('canvas', 'dsc-canvas'); out.setAttribute('aria-hidden', 'true');
  const g2 = out.getContext('2d');
  const shade = document.createElement('canvas'), gs = shade.getContext('2d');
  stage.prepend(out);
  let W = 0, H = 0, PX = 2, L = WIDE;
  function layout() {
    const cw = out.clientWidth, ch = out.clientHeight;
    if (!cw || !ch) return false;
    const pw = cw >= 700 ? 2 : 1;                      // phones: 1 CSS px a pixel (3 real ones), or the covers go to mush
    const w = Math.max(8, Math.round(cw / pw)), h = Math.max(8, Math.round(ch / pw));
    if (w === W && h === H && pw === PX) return true;
    PX = pw; W = w; H = h;
    for (const c of [out, glc, shade]) { c.width = W; c.height = H; }
    renderer.setSize(W, H, false);
    L = cw / ch < 1.25 ? TALL : WIDE;
    cam.fov = L.fov; cam.aspect = W / H;
    cam.position.set(...L.cam); cam.lookAt(...L.look); cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const far = cam.position.distanceTo(_p.set(0, 0, 0)) + 1;   // fog starts just behind the front of the ring
    scene.fog.near = far; scene.fog.far = far + RADIUS * 1.1;
    dirty = true;
    return true;
  }

  // ---------------------------------------------------------------- state
  let ang = 0, vel = 0, snapTo = null;      // the rack's turn (rad), its coasting speed (rad/s), a column to stop on
  let openI = -1, hoverI = -1, dirty = true, visible = false, raf = 0, last = 0;
  let tier = 0, keyed = false;              // the shelf the keys are on; keyed: the arrow keys lift the one picked
  let touchedAt = -1e9, over = false;       // the drift waits while the mouse is on it and for a while after a touch
  const front = () => (((Math.round(-ang / STEP)) % COLS) + COLS) % COLS;
  const frontI = () => Math.min(N - 1, front() * TIERS + tier);
  // the nearest rack angle that puts album i's column in front
  const angFor = (i) => { const base = -colOf(i) * STEP; return base + Math.round((ang - base) / (Math.PI * 2)) * Math.PI * 2; };
  let lastFront = 0, lastTick = 0;

  const ease = (cur, to, rate, dt) => (STILL ? to : cur + (to - cur) * (1 - Math.exp(-rate * dt)));
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _p = new THREE.Vector3();
  const _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

  function step(dt, now) {
    let moving = false;
    // the rack: dragged, coasting, stopping on a column, or drifting
    if (drag) { /* the pointer moves it */ }
    else if (snapTo !== null) {
      const d = snapTo - ang;
      if (STILL || Math.abs(d) < 1e-4) { ang = snapTo; snapTo = null; vel = 0; }
      else { ang += d * (1 - Math.exp(-9 * dt)); moving = true; }
    } else if (Math.abs(vel) > 0.02) {
      ang += vel * dt; vel *= Math.exp(-2.6 * dt); moving = true;
      if (Math.abs(vel) < 0.25) { snapTo = -Math.round(-ang / STEP) * STEP; vel = 0; }
    } else if (!STILL && openI < 0 && !over && now - touchedAt > 6000 && document.hasFocus()) {
      ang -= 0.04 * dt; moving = true;        // drifts to the next column every few seconds
    }
    const f = front();
    if (f !== lastFront) {
      lastFront = f;
      if (now - touchedAt < 6000 && now - lastTick > 55) { lastTick = now; sfx('wheel'); }
      if (hoverI < 0) caption();
    }
    // every case: lift on hover, out when open
    const lifted = hoverI >= 0 ? hoverI : keyed && openI < 0 ? frontI() : -1;
    for (const c of cases) {
      c.liftT = c.a.i === lifted && c.a.i !== openI ? 1 : 0;
      c.outT = c.a.i === openI ? 1 : 0;
      const l0 = c.lift, o0 = c.out;
      c.lift = ease(c.lift, c.liftT, 14, dt); c.out = ease(c.out, c.outT, c.outT ? 5.5 : 7, dt);
      if (Math.abs(c.lift - c.liftT) < 1e-3) c.lift = c.liftT;
      if (Math.abs(c.out - c.outT) < 1e-3) c.out = c.outT;
      if (c.lift !== l0 || c.out !== o0) moving = true;
      if (c.out > 0) { if (!c.hero) hero(c); moving = true; if (!STILL) c.spin += dt * 2.4 * Math.min(1, c.out * 1.5); }
      else if (c.hero) unhero(c);
    }
    return moving;
  }

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const tgt = new THREE.Vector3();
  function pose() {
    const ot = L.open;
    tgt.set(ot.x, ot.y, 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(ot.d).add(cam.position);
    for (const c of cases) {
      const i = c.a.i;
      const col = colOf(i), u = Math.floor(col / PER);
      const phi = (u * PER + (PER - 1) / 2) * STEP + ang;     // the way its bookcase faces
      const t = (col - u * PER - (PER - 1) / 2) * PITCH;       // left or right on the board
      const k = c.lift;
      // on the rack: standing on its board of the bookcase, facing out
      const sn = Math.sin(phi), cs = Math.cos(phi);
      _p.set(sn * deep + cs * t, TIER_Y[tierOf(i)] + seat + 0.09 * k, cs * deep - sn * t - RADIUS);
      _p.addScaledVector(_v.set(sn, 0, cs), 0.18 * k);
      _q.setFromAxisAngle(Y, phi);
      _q2.setFromAxisAngle(X, -0.12 * k); _q.multiply(_q2);
      const o = c.out;
      if (o > 0 && c.hero) {
        // pulled out: up out of the rack first, then to its place in front of the camera, turning to it
        const h = c.hero;
        const e = smooth(0, 1, o);
        const up = Math.sin(Math.PI * Math.min(1, o * 1.4)) * 0.35 * (1 - e);
        _p.lerp(tgt, e); _p.y += up;
        _q2.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(Y, ot.turn * DEG));
        _q.slerp(_q2, e);
        h.wrap.position.copy(_p); h.wrap.quaternion.copy(_q);
        // the lid opens on its hinge, the CD slides out of the tray to the right and spins
        const lidA = smooth(0.35, 0.85, o) * 58 * DEG;
        h.lid.quaternion.copy(h.lid0).multiply(_q2.setFromAxisAngle(X, lidA));
        const s = smooth(0.55, 1, o);
        h.disc.position.copy(h.discP); h.disc.position.z -= s * 1.05; h.disc.position.x += s * 0.06;
        h.disc.quaternion.copy(h.disc0).multiply(_q2.setFromAxisAngle(Y, -c.spin));
        c.m.copy(ZERO);
      } else {
        c.m.compose(_p, _q, _one);
      }
      picker.setMatrixAt(i, c.m);
      for (const pt of parts) pt.im.setMatrixAt(i, o > 0 ? ZERO : _m.multiplyMatrices(c.m, pt.rel));
    }
    for (const pt of parts) pt.im.instanceMatrix.needsUpdate = true;
    picker.instanceMatrix.needsUpdate = true;
    if (shelves) {
      const r = RADIUS - BK.front * SX;
      for (let u = 0; u < UNITS; u++) {
        const th = (u * PER + (PER - 1) / 2) * STEP + ang;
        _p.set(Math.sin(th) * r, 0, Math.cos(th) * r - RADIUS);
        _q.setFromAxisAngle(Y, th - Math.PI / 2);              // the model's front (+x) out
        shelves.setMatrixAt(u, _m.compose(_p, _q, _s).multiply(shelfRel));
      }
      shelves.instanceMatrix.needsUpdate = true;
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
  const _ndc = new THREE.Vector2();
  function pick(e) {
    const r = out.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(_ndc, cam);
    if (openI >= 0 && cases[openI].hero && ray.intersectObject(cases[openI].hero.wrap, true).length) return openI;
    picker.computeBoundingSphere();
    const h = ray.intersectObject(picker, false)[0];
    if (!h) return -1;
    const i = h.instanceId;
    // the far side of the ring is only scenery: only the front can be picked
    return Math.cos(colOf(i) * STEP + ang) > 0.6 ? i : -1;
  }
  function caption(i = hoverI >= 0 ? hoverI : openI >= 0 ? openI : frontI()) {
    const a = ALBUMS[i];
    cap.innerHTML = `<b>${esc(a.artist)}</b>${a.album ? ` <i>${esc(a.album)}</i>` : ''}`;
  }

  // ---------------------------------------------------------------- open / close
  const player = makePlayer(note);
  let opener = null;
  function open(i, how) {
    i = ((i % N) + N) % N;
    if (openI === i) return;
    touchedAt = performance.now();
    openI = i; hoverI = -1; vel = 0; snapTo = angFor(i); tier = tierOf(i);
    lastFront = colOf(i);
    player.show(ALBUMS[i]);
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
    player.stop();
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
    vel = 0; snapTo = -(Math.round(-ang / STEP) + d) * STEP;
    kick();
  }
  function spinTo(i) { touchedAt = performance.now(); vel = 0; snapTo = angFor(i); tier = tierOf(i); kick(); }

  note.addEventListener('click', (e) => {
    const x = e.target.closest('.dsc-x');
    if (x) { e.preventDefault(); close(e.detail === 0 ? 'key' : 'mouse'); }
  });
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
  stage.setAttribute('aria-label', `A turning tower of my CDs, ${N} albums on three shelves. Left and right arrows turn it, up and down pick the shelf, Enter opens the one in front.`);
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); keyed = true; sfx('wheel'); spinBy(k === 'ArrowLeft' ? -1 : 1); }
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
      const t = Math.max(0, Math.min(TIERS - 1, keyed ? tier + (k === 'ArrowUp' ? -1 : 1) : tier));
      if (t !== tier || !keyed) { e.preventDefault(); tier = t; keyed = true; touchedAt = performance.now(); sfx('wheel'); caption(); dirty = true; kick(); }
    }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); open(frontI(), 'key'); }
  });
  stage.addEventListener('blur', () => { if (keyed) { keyed = false; dirty = true; kick(); } });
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
    touchedAt = performance.now(); keyed = false;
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
        const per = STEP / Math.max(50, out.clientWidth * (L === WIDE ? 0.085 : 0.25));   // one column per this many px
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
      vel = STILL || !fresh ? 0 : Math.max(-6, Math.min(6, d.v));
      if (Math.abs(vel) < 0.25) { vel = 0; snapTo = -Math.round(-ang / STEP) * STEP; }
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
    const now = performance.now(); if (now - lastWheel < 90) return; lastWheel = now;
    sfx('wheel');
    spinBy((e.deltaX || e.deltaY) > 0 ? 1 : -1);
  }, { passive: false });

  // ---------------------------------------------------------------- go live
  if (!layout()) { await new Promise((r) => requestAnimationFrame(r)); layout(); }
  visible = true;
  render(); caption();
  ui.host.classList.add('live');
  new ResizeObserver(() => { if (layout()) { dirty = true; if (STILL) render(); kick(); } }).observe(out);
  new IntersectionObserver((es) => {
    visible = es[es.length - 1].isIntersecting;
    if (visible) { dirty = true; kick(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(out);
  kick();
  window.DISCS = { open: (i) => open(i), close: () => close(), spin: spinTo, albums: ALBUMS, get front() { return frontI(); } };
  window.dispatchEvent(new CustomEvent('discs:ready'));
  return true;
}

// without WebGL: the list of covers is the whole thing, and opens the same liner notes
function plain(ui) {
  ui.host.classList.add('flat');
  for (const b of ui.list.querySelectorAll('.dsc-item')) {
    const a = ALBUMS[+b.dataset.i];
    b.insertAdjacentHTML('afterbegin', a.cover ? `<img src="${a.cover}" alt="" width="128" height="128" loading="lazy" decoding="async">` : '<span class="dsc-cdr" aria-hidden="true"></span>');
  }
  const player = makePlayer(ui.note);
  let opener = null;
  const shut = () => { player.stop(); ui.note.hidden = true; sfx('close'); if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; };
  ui.list.addEventListener('click', (e) => {
    const b = e.target.closest('.dsc-item'); if (!b) return;
    e.preventDefault(); opener = b;
    player.show(ALBUMS[+b.dataset.i]); ui.note.hidden = false; ui.note.focus({ preventScroll: true });
    sfx('open');
  });
  ui.note.addEventListener('click', (e) => { if (e.target.closest('.dsc-x')) { e.preventDefault(); shut(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ui.note.hidden) shut(); });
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
