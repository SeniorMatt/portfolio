// Motion: the hero puts itself together on the first visit, then scrolling moves things.
//  - intro (once per tab session): sky slaps down, hill slides up, cloud drifts in, letters stamp,
//    labels get taped, the ThinkPad is thrown in spinning. Any click, key, wheel or touch skips it.
//  - wide screens: the hero is pinned for a while; the ThinkPad starts big in the middle and
//    flies to its place on the right while it turns once (the real 3D model, through window.PS1).
//  - after that: paper pieces leave at different speeds, "Work" slams in, shelves sweep in,
//    About slides up, the footer hill rises and "Thanks for scrolling." gets stamped.
// No motion at all with prefers-reduced-motion, and everything is visible without JS.
// Only transform-like properties (translate / rotate / scale) and opacity are animated.
(() => {
  const root = document.documentElement;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!("animate" in root) || !("IntersectionObserver" in window) || !window.CSS || !CSS.supports("translate", "1px")) return;
  root.classList.add("mo");

  const KEY = "mo-intro-seen";
  let seen = false;
  try { seen = !!sessionStorage.getItem(KEY); } catch (e) {}
  const intro = !seen && !location.hash;
  // hides the hero pieces until the intro takes them over (motion.css; un-hides itself after 3 s anyway)
  if (intro) root.classList.add("mo-pre");

  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  ready(init);

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const io3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const out3 = (t) => 1 - Math.pow(1 - t, 3);
  const BOUNCE = "cubic-bezier(.3, 1.55, .55, 1)";       // overshoot, then settle
  const SLAP = "cubic-bezier(.2, 1.3, .4, 1)";
  const OUT = "cubic-bezier(.16, 1, .3, 1)";
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- 3D models (ps1.js): spin by pushing their drag inertia; they turn back to the front by themselves
  const mount = (type) => window.PS1 && window.PS1.mounts && window.PS1.mounts.find((m) => m.type === type && m.drag);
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

  function init() {
    const hero = document.querySelector(".hero");
    if (!hero) { root.classList.remove("mo-pre"); return; }
    const $ = (s) => hero.querySelector(s);
    const sky = $(".piece.sky"), cloud = $(".piece.cloud"), hill = $(".piece.hill");
    const headline = $(".headline"), l1 = $(".l1"), l2 = $(".l2"), l3 = $(".l3");
    const wrap = $(".laptop-wrap"), lap = wrap && wrap.querySelector(".ps1");
    const owl = $(".owl"), dream = $(".dream"), note = $(".hero-note");
    const top = document.querySelector("header.top");
    const wide = matchMedia("(min-width: 821px)");

    // ======================= pinned hero (wide screens) =======================
    let pin = null;
    const S = { on: false, startStick: 0, travel: 1, pinLen: 0, heroH: 0, tx: 0, ty: 0, sc: 1, fitSc: 1, lastY: scrollY };
    function measure() {
      S.on = wide.matches && !!wrap;
      if (S.on && !pin) {
        pin = document.createElement("div");
        pin.className = "mo-pin";
        hero.before(pin); pin.append(hero);
      }
      if (!pin) return;
      root.classList.toggle("mo-pinned", S.on);
      if (!S.on) { wrap && (wrap.style.translate = wrap.style.scale = ""); return; }
      const H = hero.offsetHeight, W = hero.offsetWidth;
      S.heroH = H;
      S.pinLen = Math.round(innerHeight * 0.9);
      const stick = Math.min(0, innerHeight - H - 8);
      pin.style.setProperty("--mo-pin", S.pinLen + "px");
      pin.style.setProperty("--mo-stick", stick + "px");
      const heroTop = pin.getBoundingClientRect().top + scrollY + (parseFloat(getComputedStyle(hero).marginTop) || 0);
      S.startStick = Math.max(0, heroTop - stick);
      S.travel = S.startStick + S.pinLen * 0.68;            // the last third of the pin holds the finished hero
      // laptop start: big, in the middle of the hero, over the hill
      const w = wrap.offsetWidth, h = wrap.offsetHeight;
      S.sc = clamp((W * 0.54) / w, 1, 1.32);
      S.tx = W * 0.65 - (wrap.offsetLeft + w / 2);
      S.ty = H * 0.6 - (wrap.offsetTop + h / 2);
    }

    // exit parallax: [element, y speed, x speed, extra rotation per 1000 px]
    const layers = [[sky, 0.22, 0, 0], [cloud, 0.12, -0.16, 0], [headline, 0.1, 0, 0], [owl, -0.2, 0, 9], [dream, -0.12, 0.03, 4], [note, -0.06, 0, -3]].filter((l) => l[0]);
    let introOn = false, fitTimer = 0, raf = 0;

    function frame() {
      raf = 0;
      const y = scrollY;
      const dy = y - S.lastY; S.lastY = y;
      const fr = foot ? foot.getBoundingClientRect() : null;   // read before any writes (no forced layout)
      if (S.on && y - (S.startStick + S.pinLen) < S.heroH + 400) {
        const p = clamp(y / S.travel), e = io3(p);
        const exit = Math.max(0, y - (S.startStick + S.pinLen));
        const lift = -Math.sin(Math.PI * p) * 50;              // a little arc on the way
        const sc = S.sc + (1 - S.sc) * e;
        wrap.style.translate = `${(S.tx * (1 - e)).toFixed(1)}px ${(S.ty * (1 - e) + lift - exit * 0.14).toFixed(1)}px`;
        wrap.style.scale = sc.toFixed(4);
        // scrolling through the move turns the ThinkPad once; the owl turns the other way
        if (p > 0 && p < 1 && dy && !introOn) { spin("laptop", dy * 0.034); spin("owl", -dy * 0.02); }
        // re-measure the 3D canvas once the scale has settled
        clearTimeout(fitTimer);
        if (Math.abs(sc - S.fitSc) > 0.06) fitTimer = setTimeout(() => { if (!introOn) { S.fitSc = sc; refit(lap); } }, 220);
        if (exit < S.heroH + 200) {
          for (const [el, vy, vx, r] of layers) {
            el.style.translate = exit ? `${(exit * vx).toFixed(1)}px ${(exit * vy).toFixed(1)}px` : "";
            el.style.rotate = exit && r ? `${(exit * r / 1000).toFixed(2)}deg` : "";
          }
        }
      }
      footerFrame(fr);
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(frame); };

    // ======================= footer: the hill rises, the thanks get stamped =======================
    const foot = document.querySelector("footer.end");
    const fHill = foot && foot.querySelector(".piece.hill");
    const big = foot && foot.querySelector(".end-text .big");
    let stamped = false;
    function footerFrame(r) {
      if (!r) return;
      if (r.top > innerHeight + 50 || r.bottom < -50) return;
      const p = clamp((innerHeight - r.top) / (r.height * 0.95));
      if (fHill) fHill.style.translate = `0 ${((1 - out3(p)) * 38).toFixed(2)}%`;
      if (big && !stamped && p > 0.55) { stamped = true; stampThanks(); }
    }
    function stampThanks() {
      big.classList.remove("mo-wait");
      const { letters, restore } = split(big);
      let last;
      letters.forEach((s, i) => {
        last = s.animate([
          { opacity: 0, scale: 2.2, rotate: `${rnd(-18, 18)}deg`, translate: "0 -30%" },
          { opacity: 1, scale: 0.92, offset: 0.6 },
          { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
        ], { duration: 420, delay: i * 38, easing: OUT, fill: "backwards" });
      });
      if (last) last.finished.then(restore, restore); else restore();
    }
    if (big) big.classList.add("mo-wait");

    // ======================= one-shot reveals =======================
    const reveals = [];
    const reveal = (el, fn, at = 0.25) => { if (el) { el.classList.add("mo-wait"); reveals.push([el, fn, at]); } };

    // "Work": slams in with a comic burst behind it
    const workH = document.querySelector("#work > h2");
    reveal(workH, (el) => {
      const b = document.createElement("span");
      b.className = "mo-burst"; b.setAttribute("aria-hidden", "true");
      const pts = [];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2, rr = i % 2 ? 30 + rnd(0, 6) : 50;
        pts.push(`${(50 + Math.cos(a) * rr).toFixed(1)}% ${(50 + Math.sin(a) * rr).toFixed(1)}%`);
      }
      b.style.clipPath = `polygon(${pts.join(",")})`;
      el.append(b);
      b.animate([
        { opacity: 0, scale: 0.2, rotate: "-30deg" },
        { opacity: 1, scale: 1.15, rotate: "0deg", offset: 0.35 },
        { opacity: 1, scale: 1, offset: 0.7 },
        { opacity: 0, scale: 1.05, rotate: "6deg" },
      ], { duration: 900, delay: 160, easing: "ease-out", fill: "both" }).finished.then(() => b.remove(), () => b.remove());
      el.animate([
        { opacity: 0, scale: 3.2, rotate: "-8deg", translate: "6% 0" },
        { opacity: 1, scale: 0.94, rotate: "1deg", translate: "0 0", offset: 0.55 },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { duration: 520, easing: OUT, fill: "backwards" });
      // the impact shakes the shelves a little
      document.querySelector("#work").animate([
        { translate: "0 0" }, { translate: "-5px 3px" }, { translate: "4px -2px" }, { translate: "-2px 1px" }, { translate: "0 0" },
      ], { duration: 240, delay: 280 });
    }, 0.6);

    // shelf groups: the label gets slapped on, the shelf sweeps in from the side
    document.querySelectorAll("#work .shelf-group").forEach((g, gi) => {
      const side = gi % 2 ? -1 : 1;
      const h3 = g.querySelector("h3"), shelf = g.querySelector(".shelf");
      reveal(h3, (el) => el.animate([
        { opacity: 0, scale: 1.6, rotate: `${side * -12}deg`, translate: `${side * -20}px -30px` },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { duration: 460, easing: SLAP, fill: "backwards" }), 0.5);
      reveal(shelf, (el) => el.animate([
        { opacity: 0, translate: `${side * 45}vw 0` },
        { opacity: 1, offset: 0.4 },
        { opacity: 1, translate: "0 0" },
      ], { duration: 900, delay: 120, easing: OUT, fill: "backwards" }), 0.2);
    });

    // About (as one block): the page slides up like a sheet put on the table
    reveal(document.querySelector("#about"), (el) => el.animate([
      { opacity: 0, translate: "0 140px", rotate: "2deg" },
      { opacity: 1, translate: "0 0", rotate: "0deg" },
    ], { duration: 900, easing: OUT, fill: "backwards" }), 0.12);

    // each element waits for its own share of visibility (or for reaching the middle of the screen)
    reveals.forEach(([el, fn, at]) => new IntersectionObserver((es, obs) => {
      for (const e of es) if (e.isIntersecting && (e.intersectionRatio >= at || e.boundingClientRect.top < innerHeight * 0.5)) {
        obs.disconnect();
        el.classList.remove("mo-wait");
        fn(el);
        return;
      }
    }, { threshold: [0, at / 2, at] }).observe(el));

    // ======================= intro =======================
    // a slow start (the CSS hold runs out at 3 s): show the page as it is instead of a late intro
    if (root.classList.contains("mo-pre") && performance.now() > 2400) root.classList.remove("mo-pre");
    if (root.classList.contains("mo-pre")) {
      try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
      runIntro();
    }


    // ----- boot screen: BIOS + systemd lines, then a pixel burn (same look as the Work edge) -----
    function bootScreen() {
      const LINES = [
        "MATTHEW BIOS v17   (C) 2009 Almaty",
        "CPU: 1 teenager @ 3 AM",
        "Memory test: @MEM",
        "",
        "Booting Linux...",
        "[  OK  ] Mounted /home/matthew",
        "[  OK  ] Started godot.service (C#)",
        "[  OK  ] Started kinoklip.service",
        "[  OK  ] Started owl.service",
        "[  OK  ] Reached target portfolio.",
      ];
      const STEP = 62, BURN = 560;
      const at = LINES.length * STEP + 160;                       // when the burn starts
      const el = document.createElement("div"); el.className = "mo-boot"; el.setAttribute("aria-hidden", "true");
      const pre = document.createElement("pre"); el.append(pre);
      const cv = document.createElement("canvas"); el.append(cv);
      document.body.append(el);
      const timers = []; let raf = 0, dead = false;
      const kill = () => { if (dead) return; dead = true; timers.forEach(clearTimeout); cancelAnimationFrame(raf); el.remove(); };

      const ok = (t) => t.replace("[  OK  ]", '[  <b>OK</b>  ]');
      LINES.forEach((t, i) => timers.push(setTimeout(() => {
        if (t.includes("@MEM")) {                               // the memory counter runs up
          let k = 0; const row = document.createElement("span"); pre.append(row, "\n");
          const tick = () => { k = Math.min(16384, k + 2731); row.textContent = t.replace("@MEM", k + "K" + (k >= 16384 ? " OK" : "")); if (k < 16384 && !dead) timers.push(setTimeout(tick, 12)); };
          tick();
        } else { const row = document.createElement("span"); row.innerHTML = ok(t); pre.append(row, "\n"); }
      }, i * STEP)));

      timers.push(setTimeout(() => {
        if (dead) return;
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
      }, at));
      return { at, kill };
    }

    function runIntro() {
      introOn = true;
      const anims = [];
      // boot screen first (Linux on the ThinkPad), then the black burns away and the collage builds itself
      const boot = bootScreen();
      const T0 = boot.at;                                     // the hero starts building when the burn starts
      // stop-motion: every move runs at ~12 frames a second, like cut paper moved by hand
      const stop = (d) => `steps(${Math.max(3, Math.round(d / 80))}, end)`;
      const A = (el, kf, o) => { if (el) anims.push(el.animate(kf, { fill: "backwards", ...o, delay: (o.delay || 0) + T0, easing: o.smooth ? o.easing : stop(o.duration) })); };

      // the sky is slapped onto the page; the whole hero gives a small thud
      A(sky, [
        { opacity: 0, translate: "0 -70px", scale: 1.16, rotate: "-5deg" },
        { opacity: 1, translate: "0 6px", scale: 0.985, rotate: ".6deg", offset: 0.7 },
        { opacity: 1, translate: "0 0", scale: 1, rotate: "0deg" },
      ], { duration: 520, easing: "cubic-bezier(.5, 0, .7, .4)" });
      A(hero, [{ translate: "0 0" }, { translate: "0 7px" }, { translate: "0 -3px" }, { translate: "0 1px" }, { translate: "0 0" }],
        { duration: 260, delay: 400, easing: "ease-out", fill: "none" });
      // comic corners burst out of their corners on the thud
      document.querySelectorAll(".comic .tl, .comic .tr").forEach((c) =>
        A(c, [{ opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1.08, offset: 0.6 }, { opacity: 1, scale: 1 }], { duration: 520, delay: 400, easing: OUT }));
      A(hill, [
        { opacity: 0, translate: "0 55%", rotate: "3deg" },
        { opacity: 1, offset: 0.25 },
        { opacity: 1, translate: "0 -2.5%", rotate: "-.4deg", offset: 0.75 },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 620, delay: 220, easing: OUT });
      A(cloud, [
        { opacity: 0, translate: "45% -12%", rotate: "14deg", scale: 0.75 },
        { opacity: 1, offset: 0.3 },
        { opacity: 1, translate: "0 0", rotate: "0deg", scale: 1 },
      ], { duration: 820, delay: 430, easing: OUT });

      // headline letters get stamped one by one
      const s1 = l1 ? split(l1) : null, s2 = l2 ? split(l2) : null;
      const letterAnims = [];
      if (s1) s1.letters.forEach((ch, i) => letterAnims.push(ch.animate([
        { opacity: 0, scale: 2.6, rotate: `${rnd(-16, 16)}deg`, translate: "0 -25%" },
        { opacity: 1, scale: 0.9, rotate: "0deg", translate: "0 0", offset: 0.55 },
        { opacity: 1, scale: 1 },
      ], { duration: 380, delay: T0 + 520 + i * 60, easing: stop(380), fill: "backwards" })));
      if (s2) s2.letters.forEach((ch, i) => letterAnims.push(ch.animate([
        { opacity: 0, scale: 0.3, rotate: `${rnd(-30, 30)}deg`, translate: "0 45%" },
        { opacity: 1, offset: 0.3 },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { duration: 520, delay: T0 + 850 + i * 65, easing: stop(520), fill: "backwards" })));
      anims.push(...letterAnims);
      A(l3, [
        { opacity: 0, scale: 1.55, rotate: "-11deg", translate: "-10px -20px" },
        { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
      ], { duration: 360, delay: 1280, easing: SLAP });

      // the ThinkPad drops in smoothly (a real 3D object, not paper): falls, lands with a little squash, turns once
      A(lap, [
        { opacity: 1, translate: "0 -115vh", rotate: "-6deg", scale: "1 1", easing: "cubic-bezier(.55, 0, 1, .45)" },
        { opacity: 1, translate: "0 2%", rotate: ".8deg", scale: "1.05 .93", offset: 0.62, easing: "cubic-bezier(.2, .7, .3, 1)" },
        { opacity: 1, translate: "0 -1.5%", rotate: "-.3deg", scale: ".99 1.02", offset: 0.82, easing: "ease-in-out" },
        { opacity: 1, translate: "0 0", rotate: "0deg", scale: "1 1" },
      ], { duration: 950, delay: 420, smooth: true, easing: "linear" });
      let spun = false;
      const throwSpin = () => { if (!spun && spin("laptop", 12)) { spun = true; spin("owl", 18); } };
      setTimeout(() => { throwSpin(); if (!spun) addEventListener("ps1:ready", throwSpin, { once: true }); }, T0 + 1000);

      A(owl, [
        { opacity: 0, translate: "0 70%", scale: 0.3 },
        { opacity: 1, translate: "0 -8%", scale: 1.12, offset: 0.6 },
        { opacity: 1, translate: "0 0", scale: 1 },
      ], { duration: 480, delay: 1360, easing: OUT });
      A(dream, [
        { opacity: 0, translate: "30px -90px", rotate: "14deg" },
        { opacity: 1, translate: "0 4px", rotate: "-1deg", offset: 0.7 },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 520, delay: 1080, easing: OUT });
      A(dream && dream.querySelector(".tape"), [
        { opacity: 0, scale: "0 1" }, { opacity: 1, scale: "1.08 1", offset: 0.7 }, { opacity: 1, scale: "1 1" },
      ], { duration: 300, delay: 1560, easing: OUT });
      A(note, [
        { opacity: 0, translate: "-115% 0", rotate: "-9deg" },
        { opacity: 1, translate: "0 0", rotate: "0deg" },
      ], { duration: 520, delay: 1460, easing: SLAP });
      A(top, [{ opacity: 0, translate: "0 -100%" }, { opacity: 1, translate: "0 0" }], { duration: 420, delay: 1520, easing: OUT });
      A(document.querySelector(".ipod3d"), [{ translate: "0 120%", rotate: "8deg" }, { translate: "0 0", rotate: "0deg" }],
        { duration: 600, delay: 1580, easing: BOUNCE });

      // all set up: drop the pre-hide (the animations' first frames hide things now)
      root.classList.remove("mo-pre");

      let done = false;
      const finish = () => {
        if (done) return; done = true;
        introOn = false;
        ["wheel", "touchstart", "keydown", "pointerdown"].forEach((t) => removeEventListener(t, skip, true));
        s1 && s1.restore(); s2 && s2.restore();
        refit(lap); S.fitSc = wrap && wrap.style.scale ? parseFloat(wrap.style.scale) : 1;
        if (owl) refit(owl.querySelector(".ps1"));
        queue();
      };
      const skip = () => { boot.kill(); anims.forEach((a) => { try { a.finish(); } catch (e) {} }); finish(); };
      ["wheel", "touchstart", "keydown", "pointerdown"].forEach((t) => addEventListener(t, skip, { capture: true, passive: true }));
      Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(finish);
    }

    // ======================= wiring =======================
    measure();
    frame();
    addEventListener("scroll", queue, { passive: true });
    let rt = 0;
    addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { measure(); S.fitSc = 0; frame(); }, 120); });
    wide.addEventListener && wide.addEventListener("change", () => { measure(); frame(); });
    // when the 3D models arrive, fit the laptop's canvas to its current size
    addEventListener("ps1:ready", () => { if (!introOn) { refit(lap); S.fitSc = wrap && wrap.style.scale ? parseFloat(wrap.style.scale) : 1; } });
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
