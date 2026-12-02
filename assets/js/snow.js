// Snow mode. The "let it snow" button in the header turns it on and off for the whole site (localStorage
// "snow" = "1" / "0", off by default; a tiny script in each page's <head> sets html.snow before the first paint,
// snow.css does the festive bits under html.snow).
// For other scripts (tree.js): snow mode == html.snow; every change fires window "snowmode" {detail: {on}};
// window.SNOW = { on, set(bool), toggle() }.
//
// The snow itself: one fixed canvas at a third of the window's size, so every flake is a hard 3 px pixel.
// Flakes are little dots, pluses and crosses (the crosses turn: + x + x), printed a bit off-register (a blue
// copy one pixel down-right, like a cheap two-colour print), and they move in steps, 12 times a second, like the
// paper on the rest of the page. They land and pile up on the tops of real things on the page (headings, the
// nav, the game cards, the music note, the iPod...), the piles slump to the sides, grow lumpy up to a cap, and
// trickle off the ends. The mouse knocks a pile off, a fast scroll shakes some off, and the mouse cursor wears a
// tiny hat of snow when it stays still. Odd bits: now and then the whole snowfall holds its breath for a few
// frames, and once in a while it forgets which way is down and plays backwards for a moment.
// Nothing runs while snow mode is off or the tab is hidden. Reduced motion: no falling, thin still caps.
(() => {
  if (window.SNOW) return;
  const root = document.documentElement;
  const KEY = "snow";
  let on = root.classList.contains("snow");

  // ======================= the switch =======================
  function sync() {
    document.querySelectorAll(".snow-btn").forEach((b) => b.setAttribute("aria-pressed", on ? "true" : "false"));
  }
  function set(v, fromOtherTab) {
    v = !!v;
    if (v === on) { sync(); return; }
    on = v;
    root.classList.toggle("snow", on);
    if (!fromOtherTab) { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {} }
    sync();
    on ? sim.start() : sim.stop();
    window.dispatchEvent(new CustomEvent("snowmode", { detail: { on } }));
  }
  window.SNOW = {
    get on() { return on; },
    set(v) { set(v); },
    toggle() { set(!on); return on; },
  };
  addEventListener("storage", (e) => { if (e.key === KEY) set(e.newValue === "1", true); });

  // ======================= the snow =======================
  const S = 3;                 // css px per snow pixel
  const FPS = 12, STEP = 1000 / FPS;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SNOW = "#fbfdff", SHADE = "#d3e0f2", INK = "rgba(31, 79, 163, .5)", LIME = "#c9ef4b";

  // what snow settles on: [selector, how to measure, extra]
  //   text: the tops of the text's own lines (extra = how far down the line box the letters start)
  //   box:  the element's box     rel: a part of the box ([left, right, top] as fractions)
  const TARGETS = [
    ["header.top .name, header.top nav a, .snow-btn .snow-t", "text", 0.24],
    [".hero .headline .l1", "text", 0.22],
    [".hero .headline .l2", "text", 0.4],
    [".hero .headline .l3, .hero .dream, .hero .hero-note", "box"],
    [".work > h2, #board-h, #loves-h, main h1, main h2", "text", 0.25],
    [".work h3.xb, .board-hint, .dsc-label, .dsc.live .dsc-cap, .dsc-note:not([hidden])", "box"],
    [".board-head .kicker, .loves-head .kicker, .fav-say, .fav-label", "text", 0.28],
    [".fclip a", "box"],
    [".end-text .big, .end-text .end-mail a, .end-text .ny", "text", 0.26],
    ["aside.ipod", "box"],
    [".ipod3d.ps1-live:not(.ipod-big)", "rel", [0.28, 0.72, 0.255]],
  ];

  const SHAPES = [
    [[0, 0]],                                                   // dot
    [[0, 0], [1, 0]],                                           // two dots
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],                 // +
    [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]],               // x
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]],  // big star
  ];
  const SWAY = [0, 0, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0];

  const sim = (() => {
    let cv = null, ctx = null, W = 0, H = 0, raf = 0, last = 0, running = false;
    let frame = 0, wind = 0, nextWind = 0, holdLeft = 0, nextHold = 0, rewLeft = 0, nextRew = 0;
    let flakes = [], N = 0, els = [], ledges = [], piles = new Map();
    let pts = [], ptr = null, hat = null, sdy = 0, lastY = 0, needDraw = false;
    const range = document.createRange();
    const rnd = (a, b) => a + Math.random() * (b - a);

    function size() {
      W = Math.ceil(innerWidth / S); H = Math.ceil(innerHeight / S);
      cv.width = W; cv.height = H;
      cv.style.width = W * S + "px"; cv.style.height = H * S + "px";
      ctx.imageSmoothingEnabled = false;
      N = Math.round(Math.min(innerWidth < 700 ? 70 : 220, (W * H) / 650));
    }
    function query() {
      els = [];
      for (const [sel, kind, extra, max] of TARGETS) for (const el of document.querySelectorAll(sel)) els.push([el, kind, extra, max]);
    }

    // a pile: column heights over the top edge, each column with its own cap (lumpy)
    function pileFor(el, i, w, max) {
      let list = piles.get(el);
      if (!list) { list = []; piles.set(el, list); }
      let p = list[i];
      if (p && p.w === w) return p;
      const cap = new Uint8Array(w), h = new Uint8Array(w);
      const top = Math.max(1, Math.min(max || 7, Math.round(w / 9)));
      let ph = Math.random() * 6, ph2 = Math.random() * 6;
      for (let c = 0; c < w; c++) cap[c] = Math.max(1, Math.round(top - 1 + Math.sin(c / 4.3 + ph) * 0.9 + Math.sin(c / 1.7 + ph2) * 0.6));
      if (p) { const o = Math.floor((w - p.w) / 2); for (let c = 0; c < p.w; c++) if (c + o >= 0 && c + o < w) h[c + o] = Math.min(p.h[c], cap[c + o]); }
      else if (still) for (let c = 0; c < w; c++) h[c] = Math.min(c + 1, w - c, 1 + (Math.sin(c / 3 + ph) > 0.3 ? 1 : 0));
      p = { w, h, cap };
      list[i] = p;
      return p;
    }
    function ledge(el, i, x0, x1, y, max) {
      const a = Math.round(x0 / S), w = Math.round(x1 / S) - a;
      if (w < 2) return;
      ledges.push({ p: pileFor(el, i, w, max), x0: a, y: Math.round(y / S), w });
    }
    function measure() {
      ledges = [];
      const vh = innerHeight, vw = innerWidth;
      for (const [el, kind, extra, max] of els) {
        const r = el.getBoundingClientRect();
        if (r.width < 6 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
        if (kind === "box") ledge(el, 0, r.left, r.right, r.top + (extra || 0), max);
        else if (kind === "rel") ledge(el, 0, r.left + r.width * extra[0], r.left + r.width * extra[1], r.top + r.height * extra[2]);
        else {
          let i = 0;
          const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = tw.nextNode(); n; n = tw.nextNode()) {
            if (!n.data.trim()) continue;
            range.selectNodeContents(n);
            for (const q of range.getClientRects()) {
              if (q.width < 6 || q.top > vh || q.bottom < 0) { i++; continue; }
              // small type gets a thin cap, the big headline a deep one
              ledge(el, i++, q.left, q.right, q.top + q.height * extra, Math.max(2, Math.min(7, Math.round(q.height / S * 0.3))));
            }
          }
        }
      }
      if (hat && ptr) ledges.push({ p: hat, x0: ptr.x - 1, y: ptr.y, w: 3, hat: true });
    }

    function flake(f, y, extra) {
      const r = Math.random();
      f.k = r < 0.48 ? 0 : r < 0.64 ? 1 : r < 0.96 ? 2 : 4;
      f.x = Math.floor(rnd(-10, W + 10)); f.y = y;
      f.vt = f.k === 0 ? 1 + (Math.random() < 0.3) : f.k === 4 ? 2 + (Math.random() < 0.5) : 1 + (Math.random() < 0.6);
      f.vy = f.vt; f.vx = 0;
      f.ph = Math.floor(rnd(0, 12)); f.sw = Math.random() < 0.5 ? 1 : -1; f.spin = 2 + Math.floor(rnd(0, 3));
      f.lime = Math.random() < 1 / 90; f.extra = !!extra;
      return f;
    }
    // a bit of a pile turned back into a falling flake
    function loose(x, y, vy, vx) {
      if (flakes.length > N + 260) return;
      const f = flake({}, y, true);
      f.k = Math.random() < 0.7 ? 0 : 1; f.x = x; f.vy = vy; f.vx = vx; f.vt = 1 + (Math.random() < 0.5); f.lime = false;
      flakes.push(f);
    }

    // a flake lands on column i: it slumps to a lower neighbour, may slide off an end, or the column is full
    function land(l, i) {
      const h = l.p.h, w = l.w;
      let c = i;
      for (let k = 0; k < 6; k++) {
        const hc = h[c], L = c > 0 ? h[c - 1] : -1, R = c < w - 1 ? h[c + 1] : -1;
        const lo = Math.min(L, R), slack = Math.random() < 0.3 ? 2 : 1;
        if (lo >= hc - slack) break;
        c += L === R ? (Math.random() < 0.5 ? -1 : 1) : L < R ? -1 : 1;
        if (c < 0 || c >= w) return c < 0 ? -1 : w;      // slid off that end
      }
      if (h[c] >= l.p.cap[c]) return c;                  // full: it keeps falling past
      h[c]++;
      return null;
    }

    function knock() {
      if (!pts.length) return;
      let spawned = 0;
      for (let j = 0; j < pts.length; j++) {
        const pt = pts[j], prev = pts[j - 1] || pt, dir = Math.sign(pt.x - prev.x);
        for (const l of ledges) {
          if (l.hat || pt.x < l.x0 - 3 || pt.x > l.x0 + l.w + 3 || pt.y < l.y - 10 || pt.y > l.y + 2) continue;
          for (let c = pt.x - 3; c <= pt.x + 3; c++) {
            const i = c - l.x0;
            if (i < 0 || i >= l.w) continue;
            const hh = l.p.h[i];
            if (!hh || pt.y < l.y - hh - 3) continue;
            l.p.h[i] = 0;
            for (let u = 0; u < Math.min(hh, 3) && spawned < 90; u++, spawned++)
              loose(c, l.y - hh + u, -1 - Math.floor(rnd(0, 3)), dir * (1 + Math.floor(rnd(0, 2))) || (Math.random() < 0.5 ? 1 : -1));
          }
        }
      }
      // the cursor's hat falls off when it moves
      if (hat && pts.length > 1) {
        const a = pts[0], b = pts[pts.length - 1];
        if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 1) {
          for (let c = 0; c < 3; c++) for (let u = 0; u < hat.h[c]; u++) loose(a.x - 1 + c, a.y - 1 - u, -1, Math.sign(b.x - a.x));
          hat.h.fill(0);
        }
      }
      pts = pts.slice(-1);
    }
    function shake() {
      const v = sdy; sdy = 0;
      if (v < 160) return;
      const p = Math.min(0.35, (v - 160) / 1800);
      let budget = 50;
      for (const l of ledges) {
        if (l.hat) continue;
        for (let i = 0; i < l.w && budget > 0; i++) {
          if (l.p.h[i] && Math.random() < p) { l.p.h[i]--; budget--; loose(l.x0 + i, l.y - l.p.h[i] - 1, -Math.floor(rnd(0, 2)), 0); }
        }
      }
    }

    function step() {
      frame++;
      if (frame % 24 === 1) query();
      measure();
      knock();
      shake();
      // the weather: gusts, held breaths, and now and then a few frames backwards
      if (frame >= nextWind) { wind = [-1, 0, 0, 1][Math.floor(rnd(0, 4))]; nextWind = frame + Math.floor(rnd(60, 140)); }
      if (frame >= nextHold) { holdLeft = 3 + Math.floor(rnd(0, 3)); nextHold = frame + Math.floor(rnd(110, 200)); }
      if (frame >= nextRew) { rewLeft = 9 + Math.floor(rnd(0, 4)); nextRew = frame + Math.floor(rnd(420, 840)); }
      if (holdLeft > 0) { holdLeft--; return; }
      const back = rewLeft > 0;
      if (back) rewLeft--;
      // the hat grows by itself when the mouse stands still (flakes rarely hit a 3 px target)
      if (hat && ptr && frame % 9 === 0 && Math.random() < 0.5) { const c = Math.floor(rnd(0, 3)); if (hat.h[c] < hat.cap[c]) hat.h[c]++; }
      const out = [];
      for (const f of flakes) {
        const oy = f.y;
        if (back) { f.y -= Math.max(1, f.vy); f.x -= SWAY[f.ph % 12] * f.sw; f.ph = (f.ph + 11) % 12; out.push(f); continue; }
        if (f.vy < f.vt && frame % 2 === 0) f.vy++;
        f.y += f.vy;
        f.ph++;
        f.x += SWAY[f.ph % 12] * f.sw + f.vx + (wind && frame % 2 === 0 ? wind : 0);
        if (f.vx && frame % 3 === 0) f.vx -= Math.sign(f.vx);
        let hit = null, hs = 1e9;
        if (f.vy > 0) for (const l of ledges) {
          const i = f.x - l.x0;
          if (i < 0 || i >= l.w) continue;
          const s = l.y - l.p.h[i];
          if (oy < s && f.y >= s && s < hs) { hit = l; hs = s; }
        }
        if (hit) {
          let r = land(hit, f.x - hit.x0);
          if (r === null && (f.k >= 2) && Math.random() < 0.6) land(hit, f.x - hit.x0);   // the big ones count double
          if (r === null) { if (!f.extra) out.push(flake(f, -Math.floor(rnd(1, 30)))); continue; }
          // slid off an end or the column is full: it carries on falling from there
          f.x = hit.x0 + r; f.y = hs; f.vy = 1;
        }
        if (f.y > H + 3 || f.x < -14 || f.x > W + 14) { if (!f.extra) out.push(flake(f, -Math.floor(rnd(1, 30)))); continue; }
        if (f.y < -60) { if (!f.extra) out.push(flake(f, -Math.floor(rnd(1, 30)))); continue; }
        out.push(f);
      }
      flakes = out;
      let main = 0;
      for (const f of flakes) if (!f.extra) main++;
      for (; main < N; main++) flakes.push(flake({}, -Math.floor(rnd(1, 40))));
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      // piles: the blue misprint first, then the snow, then a cold line where it sits
      for (let pass = 0; pass < 3; pass++) {
        ctx.fillStyle = pass === 0 ? INK : pass === 1 ? SNOW : SHADE;
        for (const l of ledges) {
          const h = l.p.h;
          for (let i = 0; i < l.w; i++) {
            const n = h[i];
            if (!n) continue;
            const x = l.x0 + i;
            if (pass === 0) { if (n > 1) ctx.fillRect(x + 1, l.y - n + 1, 1, n - 1); }   // the misprint stays off the letters
            else if (pass === 1) ctx.fillRect(x, l.y - n, 1, n);
            else if (n > 1) ctx.fillRect(x, l.y - 1, 1, 1);
          }
        }
      }
      for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass === 0 ? INK : SNOW;
        for (const f of flakes) {
          if (f.y < -3) continue;
          let k = f.k;
          if (k === 2 && Math.floor((frame + f.ph) / f.spin) % 2) k = 3;   // the crosses turn
          if (pass === 1 && f.lime) ctx.fillStyle = LIME;
          const o = pass === 0 ? 1 : 0;
          for (const d of SHAPES[k]) ctx.fillRect(f.x + d[0] + o, f.y + d[1] + o, 1, 1);
          if (pass === 1 && f.lime) ctx.fillStyle = SNOW;
        }
      }
    }

    const paused = () => document.hidden || root.classList.contains("cv-open") || root.classList.contains("ipod-open");
    function loop(now) {
      raf = requestAnimationFrame(loop);
      if (paused()) return;
      if (now - last >= STEP - 4) {
        last = now;
        step(); draw(); needDraw = false;
      } else if (needDraw) { measure(); draw(); needDraw = false; }
    }
    // reduced motion: nothing moves, the caps are just redrawn where things are
    function redraw() { raf = 0; if (!running) return; if (frame++ % 24 === 0) query(); measure(); draw(); }
    const later = () => { if (!raf) raf = requestAnimationFrame(redraw); };

    function onScroll() { sdy += Math.abs(scrollY - lastY); lastY = scrollY; needDraw = true; if (still) later(); }
    function onResize() { size(); needDraw = true; if (still) later(); }
    function onMove(e) {
      if (e.pointerType === "touch") return;
      const p = { x: Math.floor(e.clientX / S), y: Math.floor(e.clientY / S) };
      ptr = p; pts.push(p); if (pts.length > 24) pts.splice(0, pts.length - 24);
    }
    function onLeave() { ptr = null; if (hat) hat.h.fill(0); }
    function onVis() { if (!document.hidden) last = performance.now(); }

    function start() {
      if (running) return;
      running = true;
      const top = document.querySelector("header.top");
      if (top && !top.querySelector(".snow-lights")) {
        const s = document.createElement("span"); s.className = "snow-lights"; s.setAttribute("aria-hidden", "true"); top.append(s);
      }
      // more garlands over the bands further down (snow.css places them)
      for (const [sel, k] of [[".work-bg", "g-work"], [".fav-games", "g-games"], ["#winter", "g-winter"], ["footer.end", "g-end"]]) {
        const host = document.querySelector(sel);
        if (!host || host.querySelector(":scope > .snow-garland")) continue;
        const g = document.createElement("span"); g.className = "snow-garland " + k; g.setAttribute("aria-hidden", "true"); host.append(g);
      }
      cv = document.createElement("canvas");
      cv.className = "snow-cv"; cv.setAttribute("aria-hidden", "true");
      document.body.append(cv);
      ctx = cv.getContext("2d");
      size(); query();
      lastY = scrollY; sdy = 0; frame = 0; flakes = []; pts = []; ptr = null;
      addEventListener("scroll", onScroll, { passive: true });
      addEventListener("resize", onResize);
      if (still) { later(); return; }
      hat = matchMedia("(any-pointer: fine)").matches ? { w: 3, h: new Uint8Array(3), cap: Uint8Array.from([1, 2, 1]) } : null;
      nextWind = 20; nextHold = Math.floor(rnd(100, 160)); nextRew = Math.floor(rnd(240, 420));
      // the first snow starts above the window, so it begins at the top and comes down
      for (let i = 0; i < N; i++) flakes.push(flake({}, -Math.floor(rnd(1, H * 0.9))));
      addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      document.addEventListener("visibilitychange", onVis);
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
    function stop() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(raf); raf = 0;
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onResize);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
      if (cv) cv.remove();
      cv = ctx = null; flakes = []; ledges = []; els = []; piles = new Map(); pts = []; hat = null;
    }
    return { start, stop };
  })();

  // ======================= wire up =======================
  function init() {
    document.querySelectorAll(".snow-btn").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault();                       // cursor.js sees this and stays quiet; the snow has its own sound
      set(!on);
      if (window.SFX && window.SFX.on) window.SFX.play(on ? "snow" : "melt");
    }));
    sync();
    if (on) sim.start();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
