// ipod.js - the screen of the 3D iPod: an iPod menu drawn pixel by pixel into a small canvas.
// ps1.js maps the canvas onto the model's screen and passes the click wheel in (press / scroll).
// The music is the page's own player from main.js (window.PLAYER): one <audio> for the whole site.

export const LCD_W = 104, LCD_H = 86;   // close to the model's screen (1.21 : 1)

/* ---- 5x7 pixel font. First digit = top row (0 caps, 2 x-height); rows split by '|' ---- */
const FONT = {
  A: '0.##.|#..#|#..#|#..#|####|#..#|#..#', B: '0###.|#..#|#..#|###.|#..#|#..#|###.',
  C: '0.##.|#..#|#...|#...|#...|#..#|.##.', D: '0###.|#..#|#..#|#..#|#..#|#..#|###.',
  E: '0####|#...|#...|###.|#...|#...|####', F: '0####|#...|#...|###.|#...|#...|#...',
  G: '0.##.|#..#|#...|#.##|#..#|#..#|.###', H: '0#..#|#..#|#..#|####|#..#|#..#|#..#',
  I: '0###|.#.|.#.|.#.|.#.|.#.|###', J: '0..##|...#|...#|...#|...#|#..#|.##.',
  K: '0#..#|#..#|#.#.|##..|#.#.|#..#|#..#', L: '0#...|#...|#...|#...|#...|#...|####',
  M: '0#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '0#...#|##..#|##..#|#.#.#|#..##|#..##|#...#',
  O: '0.##.|#..#|#..#|#..#|#..#|#..#|.##.', P: '0###.|#..#|#..#|###.|#...|#...|#...',
  Q: '0.##.|#..#|#..#|#..#|#..#|#.#.|.#.#', R: '0###.|#..#|#..#|###.|#.#.|#..#|#..#',
  S: '0.##.|#..#|#...|.##.|...#|#..#|.##.', T: '0#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '0#..#|#..#|#..#|#..#|#..#|#..#|.##.', V: '0#...#|#...#|#...#|#...#|.#.#.|.#.#.|..#..',
  W: '0#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', X: '0#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '0#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '0####|...#|..#.|.#..|#...|#...|####',
  a: '2.##.|...#|.###|#..#|.###', b: '0#...|#...|###.|#..#|#..#|#..#|###.',
  c: '2.##|#..|#..|#..|.##', d: '0...#|...#|.###|#..#|#..#|#..#|.###',
  e: '2.##.|#..#|####|#...|.###', f: '0.##|.#.|###|.#.|.#.|.#.|.#.',
  g: '2.###|#..#|#..#|#..#|.###|...#|.##.', h: '0#...|#...|###.|#..#|#..#|#..#|#..#',
  i: '0#|.|#|#|#|#|#', j: '0..#|...|..#|..#|..#|..#|..#|#.#|.#.',
  k: '0#...|#...|#..#|#.#.|##..|#.#.|#..#', l: '0#.|#.|#.|#.|#.|#.|.#',
  m: '2####.|#.#.#|#.#.#|#.#.#|#.#.#', n: '2###.|#..#|#..#|#..#|#..#',
  o: '2.##.|#..#|#..#|#..#|.##.', p: '2###.|#..#|#..#|#..#|###.|#...|#...',
  q: '2.###|#..#|#..#|#..#|.###|...#|...#', r: '2#.##|##..|#...|#...|#...',
  s: '2.###|#...|.##.|...#|###.', t: '1.#.|###|.#.|.#.|.#.|..#',
  u: '2#..#|#..#|#..#|#..#|.###', v: '2#...#|#...#|.#.#.|.#.#.|..#..',
  w: '2#...#|#...#|#.#.#|#.#.#|.#.#.', x: '2#..#|#..#|.##.|#..#|#..#',
  y: '2#..#|#..#|#..#|#..#|.###|...#|.##.', z: '2####|..#.|.#..|#...|####',
  0: '0.##.|#..#|#..#|#..#|#..#|#..#|.##.', 1: '0.#.|##.|.#.|.#.|.#.|.#.|###',
  2: '0.##.|#..#|...#|..#.|.#..|#...|####', 3: '0###.|...#|...#|.##.|...#|...#|###.',
  4: '0#..#|#..#|#..#|####|...#|...#|...#', 5: '0####|#...|###.|...#|...#|#..#|.##.',
  6: '0.##.|#...|#...|###.|#..#|#..#|.##.', 7: '0####|...#|..#.|..#.|.#..|.#..|.#..',
  8: '0.##.|#..#|#..#|.##.|#..#|#..#|.##.', 9: '0.##.|#..#|#..#|.###|...#|...#|.##.',
  "'": '0#|#', '’': '0#|#', '.': '6#', ',': '6#|#', ':': '2#|.|.|#', '-': '3###',
  '/': '0..#|..#|.#.|.#.|.#.|#..|#..', '(': '0.#|#.|#.|#.|#.|#.|.#', ')': '0#.|.#|.#|.#|.#|.#|#.',
  '!': '0#|#|#|#|#|.|#', '?': '0.##.|#..#|...#|..#.|.#..|....|.#..', '&': '0.#..|#.#.|#.#.|.#..|#.##|#..#|.##.',
};
const GLYPH = {};
for (const k in FONT) {
  const s = FONT[k], rows = s.slice(1).split('|'), top = +s[0];
  const px = [];
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '#') px.push(x, y + top); });
  GLYPH[k] = { w: rows[0].length, px };
}
const SPACE = 3;
const glyph = (ch) => GLYPH[ch] || GLYPH[ch.normalize('NFD')[0]] || null;

function measure(str, bold) {
  let w = 0;
  for (const ch of str) { const gl = glyph(ch); w += (gl ? gl.w : SPACE) + 1 + (bold && gl ? 1 : 0); }
  return Math.max(0, w - 1);
}

/* ---- the player bridge (main.js) ---- */
const $ = (s) => document.querySelector(s);
const player = () => {
  const P = window.PLAYER, a = (P && P.audio) || $('.ipod audio');
  const tracks = (P && P.tracks) || [{ title: ($('.ipod .title')?.textContent || '').trim() }];
  return { a, tracks, i: P ? P.index : 0 };
};
const tap = (cls) => { const b = $('.ipod .' + cls); if (b) b.click(); };
const playIndex = (i) => window.dispatchEvent(new CustomEvent('ps1:play', { detail: { index: i } }));
const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export function createScreen() {
  const W = LCD_W, H = LCD_H, BAR = 12, ROW = 12, ROWS = Math.floor((H - BAR - 1) / ROW);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const cg = c.getContext('2d');
  // screen changes slide like on the real one: the old screen is kept in `old`, the new one is drawn into
  // `buf`, and both are copied onto the screen at whole-pixel offsets (no scaling, so every pixel stays hard)
  const mk = () => { const k = document.createElement('canvas'); k.width = W; k.height = H; const x = k.getContext('2d'); x.imageSmoothingEnabled = false; return x; };
  const oldG = mk(), bufG = mk();
  cg.imageSmoothingEnabled = false;
  let g = cg;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SLIDE = 0.22, BAR_T = 0.09;   // seconds: screen slide, selection bar move
  const out3 = (p) => 1 - Math.pow(1 - p, 3);
  const clockNow = () => performance.now() / 1000;   // same time base as the render loop's t
  let trans = null;   // { dir: 1 = deeper (new screen comes from the right), -1 = back; t0 }
  function slideFrom(dir) {
    if (REDUCED) return;
    oldG.clearRect(0, 0, W, H); oldG.drawImage(c, 0, 0);   // what is on screen now (mid-slide too)
    trans = { dir, t0: clockNow() };
  }

  // menus: a stack like the real one; MENU goes back
  const MENUS = {
    main: { title: 'iPod', items: () => {
      const { a } = player();
      const list = [{ label: 'Music', go: 'music' }, { label: 'Shuffle Songs', run: shuffle }];
      if (a && a.src) list.push({ label: 'Now Playing', go: 'np' });
      if (window.SFX) list.push({ label: 'Sounds: ' + (window.SFX.on ? 'On' : 'Off'), run: () => window.SFX.toggle() });
      return list;
    } },
    music: { title: 'Music', items: () => player().tracks.map((tr, i) => ({ label: tr.title, run: () => { playIndex(i); push('np'); } })) },
  };
  let stack = [{ id: 'main', sel: 0 }];
  let volShownAt = -9, now = 0, wasPlaying = false, wasAnim = false, key = '', selAt = 0, drawnAt = 0;
  const top = () => stack[stack.length - 1];
  function push(id) { if (top().id !== id) { slideFrom(1); stack.push({ id, sel: 0 }); } selAt = now; }
  function shuffle() {
    const { tracks, i } = player();
    let n = Math.floor(Math.random() * tracks.length);
    if (tracks.length > 1 && n === i) n = (n + 1) % tracks.length;
    playIndex(n); push('np');
  }

  /* drawing helpers */
  const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  function text(str, x, y, col, bold) {
    g.fillStyle = col;
    for (const ch of str) {
      const gl = glyph(ch);
      if (!gl) { x += SPACE + 1; continue; }
      for (let k = 0; k < gl.px.length; k += 2) {
        g.fillRect(x + gl.px[k], y + gl.px[k + 1], bold ? 2 : 1, 1);
      }
      x += gl.w + 1 + (bold ? 1 : 0);
    }
    return x;
  }
  // long text slides left and back like on the real thing (waits, scrolls, waits)
  function slide(str, x, y, w, col, bold, since) {
    const tw = measure(str, bold);
    let off = 0;
    if (tw > w) {
      const span = tw - w, t = Math.max(0, now - since - 1.2) * 22, cyc = span + 40;
      const p = t % cyc; off = Math.round(Math.min(span, Math.max(0, p - 0)));
      if (p > span + 20) off = 0;
    }
    g.save(); g.beginPath(); g.rect(x, y - 1, w, 11); g.clip();
    text(str, x - off, y, col, bold); g.restore();
    return off;
  }
  const grad = (y0, h, a, b) => {   // per-row vertical gradient (stays crisp)
    for (let k = 0; k < h; k++) {
      const f = h > 1 ? k / (h - 1) : 0;
      const ch = (i) => Math.round(a[i] + (b[i] - a[i]) * f);
      px(0, y0 + k, W, 1, `rgb(${ch(0)},${ch(1)},${ch(2)})`);
    }
  };
  function titleBar(title, playing, paused) {
    grad(0, BAR, [238, 241, 245], [178, 189, 203]);
    px(0, BAR, W, 1, '#6d7889');
    const tw = measure(title, true);
    text(title, Math.round((W - tw) / 2), 3, '#1c2029', true);
    if (playing) { for (let k = 0; k < 5; k++) px(4, 3 + k, k < 3 ? k + 1 : 5 - k, 1, '#1c2029'); }
    else if (paused) { px(4, 3, 2, 6, '#1c2029'); px(7, 3, 2, 6, '#1c2029'); }
    // battery
    const bx = W - 16;
    px(bx, 3, 12, 1, '#1c2029'); px(bx, 9, 12, 1, '#1c2029'); px(bx, 3, 1, 7, '#1c2029'); px(bx + 11, 3, 1, 7, '#1c2029');
    px(bx + 12, 5, 1, 3, '#1c2029');
    for (let k = 0; k < 5; k++) px(bx + 2, 5 + k, 8, 1, k < 2 ? '#8fe07a' : '#3fae2c');
  }
  function arrow(x, y, col) { for (let k = 0; k < 3; k++) { px(x + k, y + k, 1, 1, col); px(x + k, y + 6 - k, 1, 1, col); } px(x + 3, y + 3, 1, 1, col); }

  function drawMenu(m, st, a) {
    const items = m.items();
    st.sel = Math.min(Math.max(0, st.sel), items.length - 1);
    const first = Math.min(Math.max(0, st.sel - ROWS + 1), Math.max(0, items.length - ROWS));
    px(0, BAR + 1, W, H - BAR - 1, '#ffffff');
    const scroll = items.length > ROWS;
    const right = scroll ? W - 6 : W;
    // the blue bar glides to the new row in a few frames; when the list itself scrolls it jumps, as on the real one
    const ty = BAR + 1 + (st.sel - first) * ROW, hl = st.hl;
    if (!hl || hl.first !== first || REDUCED) st.hl = { y0: ty, y1: ty, t0: now, first };
    else if (hl.y1 !== ty) { hl.y0 = barY(hl); hl.y1 = ty; hl.t0 = now; }
    const by = barY(st.hl);
    for (let k = 0; k < ROW; k++) {
      const f = k / (ROW - 1);
      px(0, by + k, right, 1, `rgb(${Math.round(112 - 70 * f)},${Math.round(166 - 62 * f)},${Math.round(238 - 30 * f)})`);
    }
    // rows twice: black, then white clipped to the bar, so a row the bar half covers is half white
    const rows = (col) => {
      for (let r = 0; r < ROWS && first + r < items.length; r++) {
        const it = items[first + r], y = BAR + 1 + r * ROW, on = first + r === st.sel;
        const sub = !!it.go && it.go !== 'np';
        const w = right - 6 - (sub ? 7 : 0);
        if (on) slide(it.label, 3, y + 2, w, col, false, selAt); else { g.save(); g.beginPath(); g.rect(3, y, w, ROW); g.clip(); text(it.label, 3, y + 2, col); g.restore(); }
        if (sub) arrow(right - 7, y + 2, col);
      }
    };
    rows('#000000');
    g.save(); g.beginPath(); g.rect(0, by, right, ROW); g.clip(); rows('#ffffff'); g.restore();
    if (scroll) {   // the scroll bar on the right, as on the real one
      px(W - 5, BAR + 1, 5, H - BAR - 1, '#dfe3e8'); px(W - 5, BAR + 1, 1, H - BAR - 1, '#8d97a5');
      const th = Math.max(6, Math.round((H - BAR - 3) * ROWS / items.length));
      const ty = BAR + 2 + Math.round((H - BAR - 3 - th) * first / (items.length - ROWS));
      px(W - 4, ty, 4, th, '#3b6fc4');
    }
  }

  function barY(hl) { return Math.round(hl.y0 + (hl.y1 - hl.y0) * out3(Math.min(1, Math.max(0, (now - hl.t0) / BAR_T)))); }
  const barMoving = () => { const st = top(); return !!st.hl && st.hl.y0 !== st.hl.y1 && now - st.hl.t0 < BAR_T; };

  function drawNowPlaying(a) {
    const { tracks, i } = player();
    const tr = tracks[i] || tracks[0] || { title: '' };
    px(0, BAR + 1, W, H - BAR - 1, '#ffffff');
    text((i + 1) + ' of ' + tracks.length, 4, BAR + 4, '#3a3f48');
    slide(tr.title, 4, BAR + 17, W - 8, '#000000', true, selAt);
    slide(tr.artist || 'Unknown Artist', 4, BAR + 29, W - 8, '#3a3f48', false, selAt);
    const bx = 4, bw = W - 8, by = H - 23;
    if (now - volShownAt < 1.6) {   // volume: speaker, bar, louder speaker
      const v = a ? a.volume : 1;
      const spk = (x, loud) => { px(x, by + 1, 2, 3, '#1c2029'); for (let k = 0; k < 3; k++) px(x + 2 + k, by + 1 - k, 1, 3 + k * 2, '#1c2029'); if (loud) { px(x + 6, by + 1, 1, 3, '#1c2029'); px(x + 8, by, 1, 5, '#1c2029'); } };
      spk(bx, false); spk(bx + bw - 9, true);
      const vx = bx + 8, vw = bw - 19;
      px(vx, by, vw, 5, '#6d7889'); px(vx + 1, by + 1, vw - 2, 3, '#e8ebef');
      const fw = Math.round((vw - 2) * v);
      for (let k = 0; k < 3; k++) px(vx + 1, by + 1 + k, fw, 1, ['#8cbcf5', '#4f8fe3', '#2d6bc8'][k]);
      return;
    }
    const d = a && isFinite(a.duration) ? a.duration : 0, t = a ? a.currentTime : 0;
    px(bx, by, bw, 5, '#6d7889'); px(bx + 1, by + 1, bw - 2, 3, '#e8ebef');
    const fw = d ? Math.round((bw - 2) * Math.min(1, t / d)) : 0;
    for (let k = 0; k < 3; k++) px(bx + 1, by + 1 + k, fw, 1, ['#8cbcf5', '#4f8fe3', '#2d6bc8'][k]);
    text(clock(t), bx, by + 8, '#1c2029');
    const rem = '-' + clock(d - t);
    text(rem, bx + bw - measure(rem), by + 8, '#1c2029');
  }

  function drawScreen() {
    const { a } = player();
    const playing = !!a && !a.paused, paused = !!a && a.paused && !!a.src && a.currentTime > 0;
    const st = top();
    g.clearRect(0, 0, W, H);
    if (st.id === 'np') { titleBar('Now Playing', playing, paused); drawNowPlaying(a); }
    else { const m = MENUS[st.id]; titleBar(m.title, playing, paused); drawMenu(m, st, a); }
  }
  function draw() {
    if (trans && now - trans.t0 >= SLIDE) trans = null;
    if (!trans) { drawScreen(); return; }
    // mid-slide: the title bar is the new one; below it the old list leaves and the new one comes in
    g = bufG; drawScreen(); g = cg;
    const off = Math.round(W * out3(Math.max(0, now - trans.t0) / SLIDE)), y = BAR + 1, h = H - y;
    cg.clearRect(0, 0, W, H);
    cg.drawImage(bufG.canvas, 0, 0, W, y, 0, 0, W, y);
    if (trans.dir > 0) {
      if (off < W) cg.drawImage(oldG.canvas, off, y, W - off, h, 0, y, W - off, h);
      if (off > 0) cg.drawImage(bufG.canvas, 0, y, off, h, W - off, y, off, h);
    } else {
      if (off < W) cg.drawImage(oldG.canvas, 0, y, W - off, h, off, y, W - off, h);
      if (off > 0) cg.drawImage(bufG.canvas, W - off, y, off, h, 0, y, off, h);
    }
  }
  const animating = () => !!trans || barMoving();

  // what is on screen right now, as a string: redraw only when it changes
  function stateKey() {
    const { a, i } = player();
    const st = top();
    const t = a ? a.currentTime : 0;
    const vol = now - volShownAt < 1.6;
    // marquee steps, only while some text on screen is too long to fit
    let long = false;
    if (st.id === 'np') { const tr = player().tracks[i] || {}; long = measure(tr.title || '', true) > W - 8 || measure(tr.artist || 'Unknown Artist') > W - 8; }
    else { const it = MENUS[st.id].items()[st.sel]; long = !!it && measure(it.label) > W - 13; }
    const scrollT = long ? Math.floor(Math.max(0, now - selAt - 1.2) * 22) : 0;
    return [st.id, st.sel, i, a && a.paused, a && a.src ? 1 : 0, Math.floor(t), a && a.duration, vol ? Math.round((a ? a.volume : 1) * 100) : -1, scrollT].join('|');
  }

  return {
    canvas: c,
    // fresh look when the iPod is picked up: Now Playing if music is on, else the main menu
    wake() {
      const { a } = player();
      stack = [{ id: 'main', sel: stack[0].sel }];
      if (a && !a.paused) push('np');
      trans = null;   // picked up: the screen is simply there, no slide
      selAt = now;
    },
    press(btn) {
      const { a } = player();
      const st = top();
      if (btn === 'menu') { if (stack.length > 1) { slideFrom(-1); stack.pop(); } selAt = now; }
      else if (btn === 'play') tap('play');
      else if (btn === 'next') tap('next');
      else if (btn === 'prev') { if (a && a.currentTime > 3) a.currentTime = 0; else tap('prev'); }
      else if (btn === 'select') {
        if (st.id === 'np') tap('play');
        else {
          const it = MENUS[st.id].items()[st.sel];
          if (it && it.go) push(it.go); else if (it && it.run) it.run();
        }
      }
      key = '';
    },
    scroll(d) {
      const st = top();
      if (st.id === 'np') {
        const { a } = player();
        if (a) a.volume = Math.min(1, Math.max(0, Math.round((a.volume + d * 0.05) * 20) / 20));
        volShownAt = now;
      } else {
        if (window.SFX) window.SFX.play('wheel');
        const n = MENUS[st.id].items().length;
        const s = Math.min(n - 1, Math.max(0, st.sel + d));
        if (s !== st.sel) { st.sel = s; selAt = now; }
      }
      key = '';
    },
    get view() { return top().id; },
    get sel() { return top().sel; },
    // a slide or the bar is moving: ps1.js draws every frame until it stops
    get animating() { return animating(); },
    // t in seconds; returns true when the canvas changed
    update(t, big) {
      now = t;
      const { a } = player();
      const playing = !!a && !a.paused;
      // music starts while the iPod sits in its corner: show what is playing
      if (playing && !wasPlaying && !big && top().id === 'main') push('np');
      wasPlaying = playing;
      const anim = animating();
      if (anim || wasAnim) { wasAnim = anim; key = stateKey(); drawnAt = t; draw(); return true; }   // every frame, plus the last one
      if (!big && key && t - drawnAt < 0.25) return false;   // in the corner a few frames a second is enough
      const k = stateKey();
      if (k === key) return false;
      key = k; drawnAt = t; draw(); return true;
    },
  };
}
