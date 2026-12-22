// Motion. Three materials, three ways of moving:
//  - paper (the collage pieces, letters, labels, tape): stop-motion "on twos", 12 frames a second,
//    sampled from a real easing curve, like cut paper moved by hand under a camera;
//  - 3D objects (ThinkPad, owl, game cases): smooth, with weight; their turns are driven exactly
//    (window.PS1 drag.lock) instead of kicked, so they never wobble or unwind;
//  - Windows 95 (desktop.js): instant, stepped, the way the real thing moved.
// Intro (once per tab session): Linux boots on a black screen, the black burns away in pixels,
// the collage is put together, then the ThinkPad falls in, turning from its back to its screen,
// and lands with a thud that shakes the paper. Any click, key, wheel or touch skips it.
// Wide screens: the hero is pinned for a while; the ThinkPad travels from the middle to its place
// on the right and turns exactly once, scrubbed by the scroll (scroll back and it turns back).
// Then: paper leaves at different speeds, "Work" is stamped, the game cases are dealt onto their
// shelves, the footer hill rises and "Thanks for scrolling." is stamped.
// No motion at all with prefers-reduced-motion, and everything is visible without JS.
// ASCII loader: a ring of text characters as big as the screen; a "+++---===" comet runs round it
// (the "=" end leads). window.AsciiRing(host, { label }) -> { set(progress 0..1), stop() }.
// Used by the boot screen while the page loads; other scripts can use it for their own waits.
window.AsciiRing = (host, opt = {}) => {
  const pre = document.createElement("pre");
  pre.className = "ascii-ring"; pre.setAttribute("aria-hidden", "true");
  host.append(pre);
  const probe = document.createElement("span"); probe.textContent = "MMMMMMMMMM"; pre.append(probe);
  const cw = probe.getBoundingClientRect().width / 10 || 9, ch = parseFloat(getComputedStyle(pre).lineHeight) || 18;
  probe.remove();
  const LAP = 1150, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let prog = 0, raf = 0, last = -1, dead = false, geo = "", rowEls = [], rowHtml = [];
  const t0 = performance.now();
  const draw = (now) => {
    if (dead) return;
    const W = host.clientWidth || innerWidth, H = host.clientHeight || innerHeight;
    const cols = Math.floor(W / cw), rows = Math.floor(H / ch);
    const cx = (cols - 1) / 2, cy = (rows - 1) / 2;
    const R = Math.min(W, H) * .4;                        // in pixels, so the ring is round, not squashed by the cell shape
    const steps = Math.max(48, Math.round(2 * Math.PI * R / cw));   // one cell per step round the ring
    const head = still ? 0 : (((now - t0) / LAP) % 1) * steps | 0;
    const key = head * 1000 + Math.round(prog * 100);
    if (key === last) { raf = requestAnimationFrame(draw); return; }
    last = key;
    const grid = Array.from({ length: rows }, () => new Array(cols).fill(" "));
    const cls = Array.from({ length: rows }, () => new Array(cols).fill(0));
    const len = Math.round(steps * .3);                   // the comet is 30 % of the ring: === then --- then +++ then : .
    for (const k of [1, 0, -1]) {                          // a band three characters thick
      const r = R + k * ch * .95;
      for (let j = 0; j < steps * 2; j++) {                // sampled twice per cell so the band has no holes
        const i = j / 2, a = i / steps * 2 * Math.PI - Math.PI / 2;
        const x = Math.round(cx + Math.cos(a) * r / cw), y = Math.round(cy + Math.sin(a) * r / ch);
        if (y < 0 || y >= rows || x < 0 || x >= cols) continue;
        const back = (head - i + steps) % steps, f = back / len;   // 0 at the head .. 1 at the tail end
        if (f < 1) {
          const c = f < .3 ? 3 : f < .6 ? 2 : 1;
          if (c >= cls[y][x]) { grid[y][x] = f < .3 ? "=" : f < .6 ? "-" : f < .88 ? "+" : f < .95 ? ":" : "."; cls[y][x] = c; }
        } else if (!cls[y][x] && k === 0) grid[y][x] = "\u00b7";
      }
    }
    // the label and the percentage in the middle
    const txt = [(opt.label || "loading").toUpperCase(), "[" + String(Math.round(prog * 100)).padStart(3, " ") + "% ]"];
    txt.forEach((t, k) => {
      const y = Math.round(cy) + k - (txt.length > 1 ? 0 : 0), x0 = Math.round(cx - t.length / 2);
      for (let j = 0; j < t.length; j++) if (grid[y] && x0 + j >= 0 && x0 + j < cols) { grid[y][x0 + j] = t[j]; cls[y][x0 + j] = k ? 3 : 4; }
    });
    const esc = (c) => (c === "<" ? "&lt;" : c === "&" ? "&amp;" : c);
    // one element per row, rebuilt only when the grid size changes; a frame rewrites only the rows the
    // comet and the percentage actually changed (same text as one big innerHTML, a fraction of the work)
    if (cols + "x" + rows !== geo) {
      geo = cols + "x" + rows; pre.textContent = ""; rowEls = []; rowHtml = [];
      for (let y = 0; y < rows; y++) {
        const s = document.createElement("span"); pre.append(s); if (y < rows - 1) pre.append("\n");
        rowEls.push(s); rowHtml.push(null);
      }
    }
    grid.forEach((row, y) => {
      let out = "", run = -1;
      for (let x = 0; x < cols; x++) {
        const c = cls[y][x];
        if (c !== run) { if (run > 0) out += "</i>"; if (c > 0) out += '<i class="r' + c + '">'; run = c; }
        out += esc(row[x]);
      }
      out += run > 0 ? "</i>" : "";
      if (out !== rowHtml[y]) { rowHtml[y] = out; rowEls[y].innerHTML = out; }
    });
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  return {
    set(p) { prog = Math.max(prog, Math.min(1, p)); },
    stop() { dead = true; cancelAnimationFrame(raf); pre.remove(); },
  };
};

(() => {
  const root = document.documentElement;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const phone = matchMedia("(pointer: coarse) and (max-width: 1024px)").matches;   // phones: the page as it is, nothing moves with the scroll
  if (!("animate" in root) || !("IntersectionObserver" in window) || !window.CSS || !CSS.supports("translate", "1px")) return;
  if (!phone) root.classList.add("mo");

  const KEY = "mo-intro-seen";
  let seen = false;
  try { seen = !!sessionStorage.getItem(KEY); } catch (e) {}
  const intro = !phone && !seen && !location.hash;
  // hides the hero pieces until the intro takes them over (motion.css; un-hides itself after 3 s anyway)
  if (intro) root.classList.add("mo-pre");
  // the boot screen shows on every load (the collage intro only on the first one): black until it is in place
  const booting = !/[?&]shot\b/.test(location.search);
  if (booting) {
    root.classList.add("mo-loading");
    const off = () => root.classList.remove("mo-loading");
    addEventListener("load", () => setTimeout(off, 120), { once: true }); setTimeout(off, 25000);
  }

  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  ready(init);

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const io3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const out3 = (t) => 1 - Math.pow(1 - t, 3);
  const OUT = "cubic-bezier(.16, 1, .3, 1)";
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  // ---------- stop-motion: paper moves on twos. The animation is paused and its time is set
  // 12 times a second, so the easing curve is kept but drawn in held frames.
  const FPS = 12, paper = new Set();   // owner: paper and text keep the low frame rate on purpose
  let moRaf = 0;
  function stopMo(el, kf, o) {
    if (!el) return null;
    const a = el.animate(kf, { fill: "backwards", ...o });
    a.pause(); a.currentTime = 0;
    const j = { a, t0: performance.now(), end: a.effect.getComputedTiming().endTime };
    j.done = new Promise((r) => (j.res = r));
    paper.add(j);
    if (!moRaf) moRaf = requestAnimationFrame(moTick);
    return j;
  }
  function moTick(now) {
    moRaf = 0;
    for (const j of paper) {
      const q = Math.floor(((now - j.t0) * FPS) / 1000) * (1000 / FPS);
      if (q >= j.end) endMo(j);
      else if (j.a.currentTime !== q) j.a.currentTime = q;
    }
    if (paper.size) moRaf = requestAnimationFrame(moTick);
  }
  function endMo(j) { paper.delete(j); try { j.a.cancel(); } catch (e) {} j.res(); }  // the element's own style is the last frame
  window.stopMo = stopMo;   // other scripts (loves.js) move their paper the same way; not set with reduced motion

  // ---------- 3D models (ps1.js): spin = a push on their drag inertia (they turn back to the front by
  // themselves); lockYaw = hold the model at an exact angle (null lets go, leaving it at `rest`)
  const mount = (type) => window.PS1 && window.PS1.mounts && window.PS1.mounts.find((m) => m.type === type && m.drag);
  function lockYaw(type, v, rest = 0) {
    const m = mount(type);
    if (!m) return false;
    if (v == null) { if (m.drag.lock != null) { m.drag.lock = null; m.drag.yaw = rest; m.drag.idle = 0; } }
    else m.drag.lock = v;
    m.dirty = true; window.PS1.kick && window.PS1.kick();
    return true;
  }
  function spin(type, v) {
    const m = mount(type);
    if (!m) return false;
    m.drag.vyaw = clamp(m.drag.vyaw + v, -26, 26);
    m.drag.idle = 0; m.dirty = true;
    window.PS1.kick && window.PS1.kick();
    return true;
  }
  // ps1.js sizes its canvas from getBoundingClientRect (which includes our scale); after a scale
  // change, poke the mount's layout by a hair so its ResizeObserver re-measures it at the new size.
  function refit(el) {
    if (!el) return;
    el.classList.toggle("mo-refit");
  }

  // ---------- split a line of text into letters (restored to plain text afterwards)
  function split(el) {
    const text = el.textContent;
    el.textContent = "";
    const letters = [];
    for (const word of text.split(/(\s+)/)) {
      if (!word) continue;
      if (/^\s+$/.test(word)) { el.append(" "); continue; }
      const w = document.createElement("span");
      w.className = "mo-word";
      for (const ch of word) {
        const s = document.createElement("span");
        s.className = "mo-ch"; s.textContent = ch;
        w.append(s); letters.push(s);
      }
      el.append(w);
    }
    return { letters, restore: () => { el.textContent = text; } };
  }

    // ----- boot screen: BIOS + systemd lines, then a pixel burn (same look as the Work edge) -----
    function bootScreen() {
      const LINES = [
        "BIOS v1.07",
        "Memory test: @MEM",
        "",
        "Booting Linux...",
        "[  OK  ] Mounted /home/matthew",
        "[  OK  ] Started godot.service",
        "[  OK  ] Started kinoklip.service",
        "[  OK  ] Reached target portfolio.",
      ];
      const STEP = 62, BURN = 560;
      const at = 160;                                             // from "loaded" to the burn
      const el = document.createElement("div"); el.className = "mo-boot"; el.setAttribute("aria-hidden", "true");
      const pre = document.createElement("pre"); el.append(pre);
      const cv = document.createElement("canvas"); el.append(cv);
      document.body.append(el);
      root.classList.remove("mo-loading");
      const timers = []; let raf = 0, dead = false;
      const kill = () => { if (dead) return; dead = true; timers.forEach(clearTimeout); cancelAnimationFrame(raf); el.remove(); root.classList.remove("w-wait"); };   // whoever closes the screen starts the home intro

      const ok = (t) => t.replace("[  OK  ]", '[  <b>OK</b>  ]');
      // first the laptop's own splash, like when the ThinkPad turns on
      const POST = 650;
      const post = document.createElement("div"); post.className = "mo-post";
      post.innerHTML = "<b>Th<span>ı</span>nkPad</b><small>To interrupt normal startup, press Enter</small>";
      el.append(post); timers.push(setTimeout(() => post.remove(), POST));
      LINES.forEach((t, i) => timers.push(setTimeout(() => {
        if (t.includes("@MEM")) {                               // the memory counter runs up
          let k = 0; const row = document.createElement("span"); pre.append(row, "\n");
          const tick = () => { k = Math.min(16384, k + 2731); row.textContent = t.replace("@MEM", k + "K" + (k >= 16384 ? " OK" : "")); if (k < 16384 && !dead) timers.push(setTimeout(tick, 12)); };
          tick();
        } else { const row = document.createElement("span"); row.innerHTML = ok(t); pre.append(row, "\n"); }
      }, POST + i * STEP)));

      // after the lines: the ASCII ring runs round the screen until the page (pictures, fonts) has loaded.
      // At least one lap. It waits for everything (loadall.js), so nothing pops in later.
      let ring = null;
      const ready = new Promise((res) => {
        timers.push(setTimeout(() => {
          if (dead) return res();
          ring = window.AsciiRing(el, { label: "loading" });
          const t0 = performance.now();
          const poll = () => {
            if (dead) return res();
            const all = window.LOADALL, loaded = !!all && all.done;   // every picture, page and model of the whole site (loadall.js)
            ring.set(loaded ? 1 : Math.min(.99, all ? all.p : 0));
            const t = performance.now() - t0;
            if ((loaded && t > 1100) || t > 125000) { ring.set(1); timers.push(setTimeout(res, 120)); }
            else timers.push(setTimeout(poll, 100));
          };
          poll();
        }, POST + LINES.length * STEP + 120));
      });
      const killBase = kill;

      ready.then(() => timers.push(setTimeout(() => {
        if (dead) return;
        if (ring) ring.stop();
        root.classList.remove("w-wait");                        // the home intro starts now (worlds.css)
        pre.classList.add("glitch");                            // the text jumps once and is gone
        const W = Math.ceil(innerWidth / 3), H = Math.ceil(innerHeight / 3);
        cv.width = W; cv.height = H; el.classList.add("burn");
        const g = cv.getContext("2d"), img = g.createImageData(W, H), d = img.data;
        // chunky noise: a coarse random grid, smoothed, plus a little per-pixel crackle; burns from the middle out
        const G = 10, gw = Math.ceil(W / G) + 2, gh = Math.ceil(H / G) + 2, grid = new Float32Array(gw * gh).map(Math.random);
        const v = new Float32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const fx = x / G, fy = y / G, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
          const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], e = grid[(iy + 1) * gw + ix + 1];
          const n = (a + (b - a) * tx) + ((c + (e - c) * tx) - (a + (b - a) * tx)) * ty;
          const r = Math.hypot((x / W - .5) * 1.3, y / H - .5) * 1.5;
          v[y * W + x] = n * .55 + r * .45 + Math.random() * .08;
        }
        const t0 = performance.now();
        const frame = (now) => {
          if (dead) return;
          const p = Math.min(1, (now - t0) / BURN), th = -.1 + p * 1.25;
          for (let i = 0; i < W * H; i++) {
            const f = v[i] - th, o = i * 4;
            if (f > .07) { d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = 255; }                       // still black
            else if (f > .035) { d[o] = 239; d[o + 1] = 232; d[o + 2] = 211; d[o + 3] = 255; }    // paper-white rim
            else if (f > 0) { d[o] = 201; d[o + 1] = 239; d[o + 2] = 75; d[o + 3] = 255; }        // lime rim
            else d[o + 3] = 0;
          }
          g.putImageData(img, 0, 0);
          if (p < 1) raf = requestAnimationFrame(frame); else kill();
        };
        raf = requestAnimationFrame(frame);
      }, at)));
      return { at, kill: () => { if (ring) ring.stop(); killBase(); }, ready };
    }

    let early = null;
    if (booting) (function wait() { if (document.body) early = bootScreen(); else setTimeout(wait, 10); })();
  function init() {
    if (phone) return;   // phones: only the boot screen, nothing moves with the scroll
    const hero = document.querySelector(".hero");
    if (!hero) { root.classList.remove("mo-pre"); return; }
    const $ = (s) => hero.querySelector(s);
    const sky = $(".piece.sky"), cloud = $(".piece.cloud"), hill = $(".piece.hill");
    const headline = $(".headline"), l1 = $(".l1"), l2 = $(".l2"), l3 = $(".l3");
    const wrap = $(".laptop-wrap"), lap = wrap && wrap.querySelector(".ps1");
    const owl = $(".owl"), dream = $(".dream"), note = $(".hero-note");
    const top = document.querySelector("header.top");
    const hint = document.querySelector(".scroll-hint");
    const wide = matchMedia("(min-width: 821px)");

    // ======================= pinned hero (wide screens) =======================
    let pin = null;
    const S = { on: false, startStick: 0, travel: 1, pinLen: 0, heroH: 0, tx: 0, ty: 0, lastY: scrollY, turning: false };
    function measure() {
      S.h0 = hero.offsetHeight;
      S.on = false;   // owner (2026-12-01): no pinned, scroll-scrubbed laptop at the top; the hero just scrolls
      if (S.on && !pin) {
        pin = document.createElement("div");
        pin.className = "mo-pin";
        hero.before(pin); pin.append(hero);
      }
      if (!pin) return;
      root.classList.toggle("mo-pinned", S.on);
      if (!S.on) { wrap && (wrap.style.translate = ""); zoomLap(1); return; }
      const H = hero.offsetHeight, W = hero.offsetWidth;
      // pin only when the whole hero fits in the window; otherwise its top would be cut off while pinned
      if (H + 8 > innerHeight) { S.on = false; root.classList.remove("mo-pinned"); wrap.style.translate = ""; zoomLap(1); lockYaw("laptop", null, 0); S.turning = false; return; }
      S.heroH = H;
      S.pinLen = Math.round(innerHeight * 0.9);
      const stick = Math.min(0, innerHeight - H - 8);
      pin.style.setProperty("--mo-pin", S.pinLen + "px");
      pin.style.setProperty("--mo-stick", stick + "px");
      const heroTop = pin.getBoundingClientRect().top + scrollY + (parseFloat(getComputedStyle(hero).marginTop) || 0);
      S.startStick = Math.max(0, heroTop - stick);
      S.travel = S.startStick + S.pinLen * 0.68;            // the last third of the pin holds the finished hero
      // laptop start: big, in the middle of the hero. Its canvas is BIG x the slot (motion.css) and the 3D camera
      // starts close, then backs away while the canvas slides to the slot: the pixels stay 3 px all the way.
      const w = wrap.offsetWidth, h = wrap.offsetHeight;
      S.tx = W * 0.5 - (wrap.offsetLeft + w / 2);
      S.ty = H * 0.54 - (wrap.offsetTop + h / 2);
    }

    // the ThinkPad's camera: e = 0 close (laptop BIG x its rest size), e = 1 back at rest. The canvas is clipped back to
    // the slot as it goes, so at rest it covers (and catches clicks in) exactly the old box.
    const BIG = 1.8, CLIP = (BIG - 1) / 2 / BIG * 100;
    let lastZ = -1;
    function zoomLap(e) {
      const m = mount("laptop");
      if (!m) return;
      const z = S.on ? 1 + (BIG - 1) * e : 1;
      if (Math.abs(z - lastZ) < 1e-4) return;
      lastZ = z; m.zoom = z; m.dirty = true;
      lap.style.clipPath = S.on && e > 0.999 ? `inset(${CLIP.toFixed(3)}%)` : ""; // only at rest: while it moves nothing gets cut
      window.PS1.kick && window.PS1.kick();
    }


    // ----- the hero parts as you scroll (every wide or narrow screen, not pinned): the layers move at different speeds,
    // the headline lines slide apart, the hill and the sky grow a little: the table tilts towards the next page.
    // Written 12 times a second at most, so it moves on twos like the rest of the paper.
    // ----- the hero as you scroll (wide screens): it stays pinned (CSS sticky in .hero-run) while the scroll plays it.
    // First only the big "I make games" in the middle; it moves left to its place, then the ThinkPad and "My dream"
    // come in from the right; then the hero scrolls away and the discs come. Smooth, every frame.
    const run = hero.parentElement && hero.parentElement.classList.contains("hero-run") ? hero.parentElement : null;
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const rmp = (x, a, b) => clamp((x - a) / (b - a));
    let HL = null;
    const measureHL = () => {
      if (!headline) return;
      HL = { dx: hero.offsetWidth / 2 - (headline.offsetLeft + headline.offsetWidth / 2),
             dy: hero.offsetHeight * 0.42 - (headline.offsetTop + headline.offsetHeight / 2) };
    };
    addEventListener("resize", () => { HL = null; }, { passive: true });
    let stLast = -1;
    function heroStage() {
      const on = run && wide.matches;
      let p = 1;
      if (on) {
        const r = run.getBoundingClientRect(), cs = getComputedStyle(hero);
        const st = parseFloat(cs.top) || 0, mt = parseFloat(cs.marginTop) || 0;
        p = clamp((st - mt - r.top) / Math.max(1, r.height - hero.offsetHeight - mt));
      }
      if (p === stLast) return;
      stLast = p;
      if (!HL) measureHL();
      const e1 = ease(rmp(p, 0.04, 0.5)), e2 = ease(rmp(p, 0.22, 0.72)), e3 = ease(rmp(p, 0.34, 0.86)), f = (v) => v.toFixed(2);
      const W = innerWidth;
      if (headline && HL) headline.style.transform = e1 < 1 ? `translate(${f(HL.dx * (1 - e1))}px, ${f(HL.dy * (1 - e1))}px) scale(${f(1 + 0.45 * (1 - e1))})` : "";
      if (wrap) { wrap.style.transform = e2 < 1 ? `translateX(${f(W * 0.62 * (1 - e2))}px) rotate(${f(9 * (1 - e2))}deg)` : ""; wrap.style.opacity = e2 < 1 ? f(Math.min(1, e2 * 1.6)) : ""; }
      if (dream) { dream.style.transform = e3 < 1 ? `translateX(${f(W * 0.5 * (1 - e3))}px) rotate(${f(-7 * (1 - e3))}deg)` : ""; dream.style.opacity = e3 < 1 ? f(Math.min(1, e3 * 1.6)) : ""; }
      for (const el of [owl, note, l3]) if (el) { el.style.opacity = e1 < 1 ? f(e1) : ""; }
    }
    function heroParallax(y) {
      heroStage();
      const h0 = S.h0 || hero.offsetHeight;
      root.classList.toggle("mo-away", y > h0 + 60);
      if (hint) hint.classList.toggle("gone", y > 40);
    }

    // the "scroll" label: pops in after the note, nudges itself if nobody has scrolled yet, goes to the next page when pressed
    if (hint) {
      const next = hero.nextElementSibling;
      if (next && next.id) hint.setAttribute("href", "#" + next.id);
      hint.addEventListener("click", (ev) => {
        if (!next) return;
        ev.preventDefault();
        scrollTo({ top: next.getBoundingClientRect().top + scrollY - 24, behavior: "smooth" });
      });
      setTimeout(() => { if (scrollY < 40) hint.classList.add("nudge"); }, 6500);
    }

    // exit parallax: [element, y speed, x speed, extra rotation per 1000 px]
    const layers = [[sky, 0.22, 0, 0], [cloud, 0.12, -0.16, 0], [headline, 0.1, 0, 0], [owl, -0.2, 0, 9], [dream, -0.12, 0.03, 4], [note, -0.06, 0, -3]].filter((l) => l[0]);
    let introOn = false, raf = 0;

    function frame() {
      raf = 0;
      const y = scrollY;
      const dy = y - S.lastY; S.lastY = y;
      const fr = foot ? foot.getBoundingClientRect() : null;   // read before any writes (no forced layout)
      if (S.on && y - (S.startStick + S.pinLen) < S.heroH + 400) {
        const p = clamp(y / S.travel), e = io3(p);
        const exit = Math.max(0, y - (S.startStick + S.pinLen));
        const lift = -Math.sin(Math.PI * p) * 50;              // a little arc on the way
        wrap.style.translate = `${(S.tx * (1 - e)).toFixed(1)}px ${(S.ty * (1 - e) + lift - exit * 0.14).toFixed(1)}px`;
        zoomLap(e);
        // the move turns the ThinkPad exactly once, scrubbed by the scroll; the owl gets a push the other way
        if (!introOn) {
          if (p > 0 && p < 1) { if (lockYaw("laptop", e * TAU)) S.turning = true; if (dy) spin("owl", -dy * 0.02); }
          else if (S.turning) { lockYaw("laptop", null, p >= 1 ? TAU : 0); S.turning = false; }
        }
        if (exit < S.heroH + 200) {
          for (const [el, vy, vx, r] of layers) {
            el.style.translate = exit ? `${(exit * vx).toFixed(1)}px ${(exit * vy).toFixed(1)}px` : "";
            el.style.rotate = exit && r ? `${(exit * r / 1000).toFixed(2)}deg` : "";
          }
        }
      }
      heroParallax(y);
      footerFrame(fr);
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(frame); };

    // ======================= footer: the hill rises, the thanks get stamped =======================
    const foot = document.querySelector("footer.end");
    const fHill = foot && foot.querySelector(".piece.hill");
    const big = foot && foot.querySelector(".end-text .big");
    function footerFrame(r) {
      if (!r) return;
      if (r.top > innerHeight + 50 || r.bottom < -50) return;
      const p = clamp((innerHeight - r.top) / (r.height * 0.95));
      if (fHill) fHill.style.translate = `0 ${((1 - out3(p)) * 38).toFixed(2)}%`;
    }
    // the thanks are stamped letter by letter as the footer comes up (scrubbed, held frames)
    if (big && window.Scrub) {
      const { letters } = split(big);
      const n = letters.length, d = Math.min(0.05, 0.5 / Math.max(1, n - 1));
      letters.forEach((s, i) => window.Scrub.play(s, [
        { opacity: 0, scale: 2.4, rotate: `${rnd(-18, 18)}deg`, translate: "0 -30%" },
        { opacity: 1, scale: 0.9, rotate: "0deg", translate: "0 0", offset: 0.55 },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { trigger: big, from: 1, to: 0.55, win: [i * d, 1 - (n - 1 - i) * d], steps: 12, easing: OUT }));
    }

    // ======================= scroll-scrubbed reveals (scrub.js) =======================
    // Every piece moves WITH the scroll: scroll down and it lands, scroll back and it lifts off again. Nothing runs on a
    // timer, so nothing makes you wait. Paper keeps its stop-motion feel: the scroll progress is held in frames (steps).
    const SC = window.Scrub;
    const SLAM = "cubic-bezier(.55, 0, .9, .45)";
    const PAPER = 18;                       // held frames over one piece's entrance
    const play = (el, kf, o = {}) => SC && SC.play(el, kf, { steps: PAPER, easing: SLAM, ...o });

    // "Work": slams in with a comic burst behind it (the section itself never shakes)
    const workH = document.querySelector("#work > h2");
    if (workH && SC) {
      const b = document.createElement("span");
      b.className = "mo-burst"; b.setAttribute("aria-hidden", "true");
      const pts = [];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2, rr = i % 2 ? 30 + rnd(0, 6) : 50;
        pts.push(`${(50 + Math.cos(a) * rr).toFixed(1)}% ${(50 + Math.sin(a) * rr).toFixed(1)}%`);
      }
      b.style.clipPath = `polygon(${pts.join(",")})`;
      workH.append(b);
      // one go, on time (not tied to the scroll, so it never jumps while you scroll): slams in once it is in view
      workH.style.opacity = "0"; b.style.opacity = "0";
      new IntersectionObserver((es, obs) => {
        if (!es.some((e) => e.isIntersecting)) return;
        obs.disconnect(); workH.style.opacity = "";
        workH.animate([
          { opacity: 0, scale: 2.4, rotate: "-6deg", translate: "4% 0" },
          { opacity: 1, scale: 0.96, rotate: "1deg", translate: "0 0", offset: 0.6 },
          { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
        ], { duration: 520, easing: "cubic-bezier(.2,.9,.3,1.2)" });
        b.animate([
          { opacity: 0, scale: 0.2, rotate: "-30deg" }, { opacity: 1, scale: 1.15, rotate: "0deg", offset: 0.35 },
          { opacity: 1, scale: 1, offset: 0.7 }, { opacity: 0, scale: 1.05, rotate: "6deg" },
        ], { duration: 900, delay: 120, easing: "ease-out", fill: "both" });
      }, { threshold: 0.6 }).observe(workH);
    }

    // shelf groups: the label slides in with the scroll, then the game cases are dealt onto the shelf by ps1.js (3D):
    // data-deal="wait" holds them off screen, "go" deals them (the 3D deal stays a one-shot, it never blocks)
    document.querySelectorAll("#work .shelf-group").forEach((g) => {
      const h3 = g.querySelector("h3"), shelf = g.querySelector(".shelf");
      play(h3, [{ translate: "-24px 0", opacity: 0 }, { translate: "0 0", opacity: 1 }], { easing: "cubic-bezier(.2,.8,.2,1)", to: 0.6 });
      if (shelf) {
        shelf.dataset.deal = "wait";
        new IntersectionObserver((es, obs) => {
          if (es.some((e) => e.isIntersecting)) { obs.disconnect(); setTimeout(() => (shelf.dataset.deal = "go"), 250); }
        }, { threshold: 0.45 }).observe(shelf);
      }
    });

    // ======================= pages: every later section is put down on the table as you scroll =======================
    // a piece of paper thrown onto the table: pops in off to the side, lands a touch small, settles
    const slap = (x = 0, y = -36, r = -3) => (el, o) => play(el, [
      { opacity: 0, translate: `${x}px ${y}px`, rotate: `${r}deg`, scale: 1.07 },
      { opacity: 1, offset: 0.1 },
      { opacity: 1, translate: "0 0", rotate: `${-r * 0.15}deg`, scale: 0.985, offset: 0.68 },
      { opacity: 1, translate: "0 0", rotate: "0deg", scale: 1 },
    ], o);
    // tape lands last (no end frame: it settles at its own CSS angle)
    const tapeOn = (el, o) => el && play(el, [
      { opacity: 0, scale: "1.7 1.3", rotate: `${rnd(-14, -8)}deg`, translate: "0 -45%", offset: 0 },
    ], { easing: "ease-in", steps: 6, ...o });
    // a heading cut in word by word (keeps the <em>); each word takes its own slice of the scroll
    function cutIn(el) {
      const ws = [];
      const walk = (n) => [...n.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const f = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((t) => {
            if (!t) return;
            if (/^\s+$/.test(t)) { f.append(t); return; }
            const w = document.createElement("span"); w.className = "mo-word"; w.textContent = t; f.append(w); ws.push(w);
          });
          c.replaceWith(f);
        } else if (c.nodeType === 1) walk(c);
      });
      walk(el);
      const n = ws.length, d = Math.min(0.14, 0.5 / Math.max(1, n - 1));
      ws.forEach((w, i) => play(w, [
        { opacity: 0, scale: 2.1, rotate: `${rnd(-12, 12)}deg`, translate: "0 -35%" },
        { opacity: 1, offset: 0.12 },
        { opacity: 1, scale: 0.93, rotate: "0deg", translate: "0 0", offset: 0.58 },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { trigger: el, win: [i * d, 1 - (n - 1 - i) * d], steps: 10 }));
    }
    const each = (sel, fn) => document.querySelectorAll(sel).forEach((el, i) => fn(el, i));
    const odd = (el) => el.matches(":nth-child(odd)");

    // About me: the polaroid is thrown down and taped, the heading cut in, the notes dealt out left and right
    each("#about-me .ab-top .print", (el) => { slap(-70, -80, -9)(el, { win: [0, 0.8] }); tapeOn(el.querySelector(".tape"), { trigger: el, win: [0.75, 0.95] }); });
    each("#about-me .facts > h2", cutIn);
    each("#about-me .facts > .lead", (el) => slap(50, -10, 2)(el));
    // the notes themselves drop in one by one: story.js
    each("#about-me .pd-wrap .hand", (el) => play(el, [{ opacity: 0, scale: 1.2, rotate: "-6deg", offset: 0 }, { opacity: 1, offset: 0.2 }], { trigger: el.parentElement, win: [0.4, 1], steps: 8 }));
    // the Windows 95 window (~/matthew/path) pops up and installs itself: installer.js

    // How I learned: its own scroll scene lives in case.js

    // Linux world: the penguin flops in, the heading is cut, the text follows (the numbers line is left alone)
    each("#linux .lx-tux", (el) => slap(-90, -40, -16)(el));
    each("#linux .lx-text > h2", cutIn);
    each("#linux .lx-text > p:not(.lx-nums)", (el) => slap(26, 0, 0.8)(el));

    // My taste: heading cut in, the label slapped on (the game wall deals itself, loves.js)
    each("#taste .loves-head h2", cutIn);
    each("#taste .loves-head .kicker", (el) => slap(0, 18, -0.6)(el));
    each("#taste .fav-label", (el) => slap(-60, 0, -3)(el));

    // ======================= intro =======================
    // a slow start (the CSS hold runs out at 3 s): show the page as it is instead of a late intro
    if (root.classList.contains("mo-pre")) {
      try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
      runIntro();
    }


    function runIntro() {
      introOn = true;
      const boot = early || bootScreen();
      boot.ready.then(() => introAfterBoot(boot));
    }
    function introAfterBoot(boot) {
      const T0 = boot.at;                                     // the collage starts when the black starts to burn
      const jobs = [];
      const P = (el, kf, o) => { const j = stopMo(el, kf, { ...o, delay: (o.delay || 0) + T0 }); if (j) jobs.push(j); return j; };

      // 1. the backdrop: the sky is slapped onto the page, the hill pushed up into it, the cloud slid in
      P(sky, [
        { opacity: 0, translate: "0 -60px", scale: 1.12, rotate: "-4deg" },
        { opacity: 1, translate: "0 5px", scale: 0.99, rotate: ".5deg", offset: 0.72 },
        { opacity: 1, translate: "0 0", scale: 1, rotate: "0deg" },
      ], { duration: 500, easing: "cubic-bezier(.5, 0, .75, .35)" });
      P(hill, [
        { opacity: 0, translate: "0 50%", rotate: "2.5deg" },
        { opacity: 1, translate: "0 -2%", rotate: "-.4deg", offset: 0.7 },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 580, delay: 170, easing: OUT });
      P(cloud, [
        { opacity: 0, translate: "40% -10%", rotate: "10deg" },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 840, delay: 330, easing: OUT });

      // 2. the headline: block letters stamped one by one, the script word dropped in, the label taped
      const s1 = l1 ? split(l1) : null, s2 = l2 ? split(l2) : null;
      if (s1) s1.letters.forEach((ch, i) => P(ch, [
        { opacity: 0, scale: 2.5, rotate: `${rnd(-14, 14)}deg`, translate: "0 -25%" },
        { opacity: 1, scale: 0.9, rotate: "0deg", translate: "0 0", offset: 0.55 },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { duration: 330, delay: 430 + i * 50, easing: "cubic-bezier(.5, 0, .85, .45)" }));
      if (s2) s2.letters.forEach((ch, i) => P(ch, [
        { opacity: 0, translate: "0 -60%", rotate: `${rnd(-20, 20)}deg` },
        { opacity: 1, translate: "0 6%", rotate: "0deg", offset: 0.6 },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 420, delay: 690 + i * 55, easing: OUT }));
      P(l3, [
        { opacity: 0, scale: 1.5, rotate: "-10deg", translate: "-10px -18px" },
        { opacity: 1, scale: 0.97, rotate: ".8deg", translate: "0 1px", offset: 0.7 },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { duration: 340, delay: 1040, easing: "cubic-bezier(.5, 0, .8, .5)" });

      // 3. the ThinkPad falls into the scene. It is a real 3D object, so it moves smoothly: gravity
      //    down, two small bounces, and on the way it turns from its back (the lid) to its screen.
      const FALL = 560, BOUNCES = 420, DROP = T0 + 620, LAND = DROP + FALL, TOT = FALL + BOUNCES;
      const at = (ms) => (FALL + ms) / TOT;
      const lapAnim = lap && lap.animate([
        { translate: "0 -115vh", easing: "cubic-bezier(.5, 0, 1, .55)" },
        { translate: "0 0", offset: at(0), easing: "cubic-bezier(.2, .7, .45, 1)" },
        { translate: "0 -7%", offset: at(140), easing: "cubic-bezier(.55, 0, 1, .45)" },
        { translate: "0 0", offset: at(270), easing: "cubic-bezier(.2, .7, .45, 1)" },
        { translate: "0 -1.5%", offset: at(345), easing: "cubic-bezier(.55, 0, 1, .45)" },
        { translate: "0 0" },
      ], { duration: TOT, delay: DROP, fill: "backwards" });
      // the turn: half a turn, fastest at the top, done exactly when it hits the grass
      let spinRaf = 0;
      const turn = (now) => {
        const k = clamp((now - t0 - DROP) / FALL);
        if (k > 0) lockYaw("laptop", -Math.PI * (1 - out3(k)));
        if (k < 1 && introOn) spinRaf = requestAnimationFrame(turn); else lockYaw("laptop", null, 0);
      };
      const t0 = performance.now();
      spinRaf = requestAnimationFrame(turn);
      // the landing: the paper jumps, the comic corners burst, the owl hops and turns round
      const landT = setTimeout(() => {
        stopMo(hero, [{ translate: "0 0" }, { translate: "0 9px" }, { translate: "-3px -4px" }, { translate: "0 2px" }, { translate: "0 0" }],
          { duration: 330, fill: "none" });
        document.querySelectorAll(".comic .tl, .comic .tr").forEach((c) => stopMo(c, [
          { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1.12, offset: 0.5 }, { opacity: 1, scale: 1 },
        ], { duration: 420 }));
        dust(wrap);
        stopMo(owl, [
          { translate: "0 0", scale: "1 1" }, { translate: "0 -22%", scale: ".95 1.06", offset: 0.4 }, { translate: "0 0", scale: "1.06 .94", offset: 0.8 }, { translate: "0 0", scale: "1 1" },
        ], { duration: 420, delay: 60, fill: "none" });
        setTimeout(() => spin("owl", 16), 80);
      }, LAND);

      // 4. the rest is pinned on around it
      P(owl, [
        { opacity: 0, translate: "0 60%", scale: 0.4 },
        { opacity: 1, translate: "0 -6%", scale: 1.08, offset: 0.65 },
        { opacity: 1, translate: "0 0", scale: 1 },
      ], { duration: 420, delay: 300, easing: OUT });
      P(dream, [
        { opacity: 0, translate: "30px -80px", rotate: "12deg" },
        { opacity: 1, translate: "0 4px", rotate: "-1deg", offset: 0.7 },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 460, delay: 880, easing: "cubic-bezier(.5, 0, .8, .5)" });
      P(dream && dream.querySelector(".tape"), [
        { opacity: 0, scale: "1.6 1.2", rotate: "-8deg" }, { opacity: 1, scale: "1 1", rotate: "0deg" },
      ], { duration: 170, delay: 1350, easing: "ease-in" });
      P(note, [
        { opacity: 0, translate: "-110% 0", rotate: "-8deg" },
        { opacity: 1, translate: "3% 0", rotate: ".6deg", offset: 0.75 },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 460, delay: 1240, easing: OUT });
      P(hint, [
        { opacity: 0, translate: "-50% 60px", rotate: "-6deg" },
        { opacity: 1, translate: "-50% -5px", rotate: ".8deg", offset: 0.7 },
        { opacity: 1, translate: "-50% 0", rotate: "0deg" },
      ], { duration: 420, delay: 1750, easing: OUT });
      P(top, [{ opacity: 0, translate: "0 -100%" }, { opacity: 1, translate: "0 0" }], { duration: 340, delay: 1380, easing: OUT });
      P(document.querySelector(".ipod3d"), [
        { translate: "0 120%", rotate: "8deg" }, { translate: "0 -4%", rotate: "-1deg", offset: 0.7 }, { translate: "0 0", rotate: "0deg" },
      ], { duration: 500, delay: 1420, easing: OUT });

      // all set up: drop the pre-hide (the first frames hide things now)
      root.classList.remove("mo-pre");

      let done = false;
      const finish = () => {
        if (done) return; done = true;
        introOn = false;
        ["wheel", "touchstart", "keydown", "pointerdown"].forEach((t) => removeEventListener(t, skip, true));
        cancelAnimationFrame(spinRaf); lockYaw("laptop", null, 0);
        s1 && s1.restore(); s2 && s2.restore();
        refit(lap);
        if (owl) refit(owl.querySelector(".ps1"));
        queue();
      };
      const skip = () => {
        if (document.querySelector(".mo-boot") && !(window.LOADALL && window.LOADALL.done)) return;   // no skipping before everything is in
        boot.kill(); clearTimeout(landT);
        [...paper].forEach(endMo);
        lapAnim && lapAnim.finish();
        finish();
      };
      ["wheel", "touchstart", "keydown", "pointerdown"].forEach((t) => addEventListener(t, skip, { capture: true, passive: true }));
      Promise.all([...jobs.map((j) => j.done), lapAnim ? lapAnim.finished.catch(() => {}) : 0]).then(finish);
    }

    // a few chunky paper scraps and pixel bits kicked up from under something that just landed
    function dust(el) {
      if (!el) return;
      const r = el.getBoundingClientRect();
      for (let i = 0; i < 12; i++) {
        const d = document.createElement("i"), left = i % 2 === 0, sz = [6, 9, 6, 12][i % 4];
        d.setAttribute("aria-hidden", "true");
        Object.assign(d.style, {
          position: "fixed", zIndex: 30, pointerEvents: "none", width: sz + "px", height: sz + "px",
          left: (left ? r.left + r.width * rnd(0.1, 0.35) : r.right - r.width * rnd(0.1, 0.35)) + "px",
          top: r.bottom - r.height * 0.18 + "px", background: i % 3 ? "#e6dcc1" : "#16213f",
        });
        document.body.append(d);
        const dx = (left ? -1 : 1) * rnd(30, 110), dy = rnd(-70, -20);
        stopMo(d, [
          { translate: "0 0", opacity: 1 },
          { translate: `${dx * 0.7}px ${dy}px`, opacity: 1, offset: 0.45 },
          { translate: `${dx}px ${dy + 50}px`, opacity: 0 },
        ], { duration: rnd(420, 600), easing: "linear", fill: "both" }).done.then(() => d.remove());
      }
    }

    // ======================= wiring =======================
    measure();
    frame();
    addEventListener("scroll", queue, { passive: true });
    let rt = 0;
    addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { measure(); frame(); }, 120); });
    wide.addEventListener && wide.addEventListener("change", () => { measure(); frame(); });
    // when the 3D models arrive, fit the laptop's canvas to its current size
    addEventListener("ps1:ready", () => { if (!introOn) refit(lap); lastZ = -1; queue(); });
    // late font / image loads change the hero's size
    addEventListener("load", () => { measure(); frame(); });

    // the hero is pinned, so "#top" would land in the middle of it: go to the real top
    document.querySelectorAll('a[href="#top"]').forEach((a) => a.addEventListener("click", (e) => {
      if (!S.on) return;
      e.preventDefault();
      scrollTo({ top: 0, behavior: "smooth" });
      history.replaceState(null, "", "#top");
    }));
  }
})();
