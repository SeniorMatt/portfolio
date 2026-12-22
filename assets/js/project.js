// Project pages: small extras that need JS. Everything works without it.
// window.ProjectPage.mount(root) / .unmount(root): root = <main class="projpage ...">.
// Standalone pages mount themselves; index.html can mount a page after injecting it.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  // phones: the pinned, scroll-driven parts stay plain (the strip is a normal swipe row); iOS scrolls on its own
  // thread, so anything JS moves with the scroll lags behind it and jumps
  const phone = matchMedia("(pointer: coarse) and (max-width: 1024px)").matches;
  const live = new Map(); // root -> cleanup functions

  // Put an element onto a photo's screen: data-quad = 8 numbers, the corners TL TR BR BL in % of the parent.
  function homography(w, h, p) {
    const [x0, y0, x1, y1, x2, y2, x3, y3] = p;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    let g = 0, k = 0;
    if (dx3 || dy3) {
      const den = dx1 * dy2 - dx2 * dy1;
      g = (dx3 * dy2 - dx2 * dy3) / den;
      k = (dx1 * dy3 - dx3 * dy1) / den;
    }
    const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = x0;
    const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3, f = y0;
    return [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, c, f, 0, 1];
  }
  function quads(root, done) {
    root.querySelectorAll("[data-quad]").forEach((el) => {
      const box = el.parentElement;
      const pct = el.dataset.quad.trim().split(/[\s,]+/).map(Number);
      const place = () => {
        const W = box.clientWidth, H = box.clientHeight;
        if (!W || !H || pct.length !== 8) return;
        const pts = pct.map((v, i) => (i % 2 ? H : W) * v / 100);
        const m = homography(el.offsetWidth, el.offsetHeight, pts);
        el.style.transform = "matrix3d(" + m.map((n) => +n.toFixed(9)).join(",") + ")";
        box.classList.add("pj-quad-on");
      };
      place();
      if ("ResizeObserver" in window) {
        const ro = new ResizeObserver(place);
        ro.observe(box);
        done.push(() => { ro.disconnect(); box.classList.remove("pj-quad-on"); el.style.transform = ""; });
      } else {
        addEventListener("resize", place);
        done.push(() => removeEventListener("resize", place));
      }
    });
  }

  // Looping clips play only while on screen, and never with reduced motion.
  function clips(root, done) {
    const vids = root.querySelectorAll("video[data-loop-clip]");
    if (!vids.length) return;
    if (still.matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.isIntersecting) { en.target.preload = "auto"; en.target.play().catch(() => {}); }
        else en.target.pause();
      }
    }, { threshold: 0.3 });
    vids.forEach((v) => io.observe(v));
    done.push(() => { io.disconnect(); vids.forEach((v) => v.pause()); });
  }

  // Kiri: the pinned strip. The page scroll (window, or the case view's scroller) slides the windows sideways
  // like Kiri slides its columns; the one nearest the middle gets the red focus ring and its callout.
  function strip(root, done) {
    const sec = root.querySelector(".ki-strip");
    if (!sec || still.matches || phone) return;
    const track = sec.querySelector(".ki-track"), items = [...track.children], n = items.length;
    const call = sec.querySelector(".ki-call"), cb = call.querySelector("b"), cs = call.querySelector("span");
    const count = sec.querySelector(".ki-count"), thumb = sec.querySelector(".ki-bar i");
    let sc = sec.parentElement;
    while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    const win = !sc || sc === document.body;
    const tgt = win ? window : sc;
    sec.classList.add("ki-on");
    let step = 0, cur = -1, want = 0, now = 0, raf = 0, tm = 0;
    const measure = () => { if (!win) sec.style.setProperty("--vh", sc.clientHeight + "px"); step = items[1].offsetLeft - items[0].offsetLeft; };   // layout, not rects: the case view scales the page while it opens
    const focus = (i) => {
      if (i === cur) return;
      items.forEach((li, k) => li.classList.toggle("on", k === i));
      const c = items[i].querySelector("figcaption");
      if (cur < 0) { cb.textContent = c.querySelector("b").textContent; cs.innerHTML = c.querySelector("span").innerHTML; }
      else {
        call.classList.add("swap"); clearTimeout(tm);
        tm = setTimeout(() => { cb.textContent = c.querySelector("b").textContent; cs.innerHTML = c.querySelector("span").innerHTML; call.classList.remove("swap"); }, 160);
      }
      if (count) count.textContent = String(i + 1).padStart(2, "0") + " / " + String(n).padStart(2, "0");
      if (cur >= 0 && thumb) { thumb.classList.remove("hop"); void thumb.offsetWidth; thumb.classList.add("hop"); }   // the TrackPoint hops
      cur = i;
    };
    const read = () => {
      const vh = win ? innerHeight : sc.clientHeight, top0 = win ? 0 : sc.getBoundingClientRect().top;
      const r = sec.getBoundingClientRect();
      want = Math.min(1, Math.max(0, (top0 - r.top) / Math.max(1, r.height - vh)));
    };
    const draw = () => {
      raf = 0;
      now += (want - now) * 0.22;
      if (Math.abs(want - now) < 0.0004) now = want; else raf = requestAnimationFrame(draw);
      const g = now * (n - 1), i0 = Math.floor(g), q = Math.min(1, Math.max(0, (g - i0 - .28) / .44));
      const f = i0 + q * q * (3 - 2 * q);            // which window, as a fraction: each one rests in the middle, then slides on
      sec.style.setProperty("--x", (-f * step).toFixed(2) + "px");
      sec.style.setProperty("--p", now.toFixed(4));
      focus(Math.round(f));
    };
    const kick = () => { measure(); read(); if (!raf) raf = requestAnimationFrame(draw); };
    const resize = () => { measure(); kick(); };
    measure(); read(); now = want; draw();
    tgt.addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", resize, { passive: true });
    const ro = win ? null : new ResizeObserver(resize); if (ro) ro.observe(sc);   // the overlay grows in after mount
    done.push(() => {
      tgt.removeEventListener("scroll", kick); removeEventListener("resize", resize); if (ro) ro.disconnect(); sec.style.removeProperty("--vh");
      cancelAnimationFrame(raf); clearTimeout(tm); sec.classList.remove("ki-on");
      items.forEach((li) => li.classList.remove("on")); sec.style.removeProperty("--x"); sec.style.removeProperty("--p");
    });
  }

  // the scrolling box a page lives in: the window, or the case view's own scroller on the index
  function scroller(el) {
    let sc = el.parentElement;
    while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    return !sc || sc === document.body ? null : sc;
  }
  // Platformer: walk up to the screen on the grass. The field holds still (sticky in .pf-run) and the scroll
  // brings the video from a small screen in the field to a big one in the middle; the title and the pad step aside.
  function dolly(root, done) {
    const run = root.querySelector(".pf-run");
    if (!run || still.matches || phone) return;
    const field = run.querySelector(".pf-field"), scr = field.querySelector(".pf-screen"), text = field.querySelector(".pf-text"),
      pad = field.querySelector(".pf-pad"), hill = field.querySelector(".pf-hill");
    const sc = scroller(run), tgt = sc || window;
    run.classList.add("dl-on");
    let raf = 0, B = null;
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const measure = () => {
      run.style.setProperty("--vh", (sc ? sc.clientHeight : innerHeight) + "px");
      scr.style.transform = "";
      B = { fw: field.clientWidth, fh: field.clientHeight, x: scr.offsetLeft, y: scr.offsetTop, w: scr.offsetWidth, h: scr.offsetHeight };
    };
    const draw = () => {
      raf = 0;
      if (!B) measure();
      const vh = sc ? sc.clientHeight : innerHeight, top = run.getBoundingClientRect().top - (sc ? sc.getBoundingClientRect().top : 0);
      const p = Math.min(1, Math.max(0, -top / Math.max(1, run.offsetHeight - vh))), e = ease(Math.min(1, p / 0.8));
      const want = Math.min(B.fw * 0.88, (B.fh * 0.84) * 16 / 9 + 12), s = 1 + (want / B.w - 1) * e;
      const dx = (B.fw / 2 - (B.x + B.w / 2)) * e, dy = (B.fh / 2 - (B.y + B.h / 2)) * e;
      scr.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)})`;
      if (text) { text.style.opacity = Math.max(0, 1 - e * 1.5).toFixed(3); text.style.transform = `translateY(${(-50 * e).toFixed(1)}px)`; }
      if (pad) pad.style.opacity = Math.max(0, 1 - e * 2).toFixed(3);
      if (hill) hill.style.transform = `scale(${(1 + 0.14 * e).toFixed(4)})`;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const resize = () => { B = null; kick(); };
    tgt.addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", resize, { passive: true });
    const ro = sc ? new ResizeObserver(resize) : null; if (ro) ro.observe(sc);
    kick();
    done.push(() => {
      tgt.removeEventListener("scroll", kick); removeEventListener("resize", resize); if (ro) ro.disconnect(); cancelAnimationFrame(raf);
      run.classList.remove("dl-on"); run.style.removeProperty("--vh");
      for (const el of [scr, text, pad, hill]) if (el) { el.style.transform = ""; el.style.opacity = ""; }
    });
  }
  // Movement: one run through the state machine. The diagram holds still and the scroll walks from state to state;
  // the one you are in lights up, the rest step back, and its line of the list is shown above.
  function tour(root, done) {
    const run = root.querySelector(".mv-run");
    if (!run || still.matches || phone) return;
    const steps = [...run.querySelectorAll(".mv-steps li")], n = steps.length, num = run.querySelector(".mv-tour-n");
    const nodes = {};
    run.querySelectorAll(".mv-dg-node text").forEach((t) => { nodes[t.textContent.trim()] = [t, t.previousElementSibling]; });
    const sc = scroller(run), tgt = sc || window;
    run.classList.add("tr-on");
    let raf = 0, cur = -1;
    const set = (i) => {
      if (i === cur) return;
      cur = i;
      steps.forEach((li, k) => li.classList.toggle("on", k === i));
      const want = steps[i].dataset.node;
      for (const [k, els] of Object.entries(nodes)) for (const el of els) if (el) el.classList.toggle("lit", k === want);
      run.classList.add("lighting");
      if (num) num.textContent = String(i + 1).padStart(2, "0") + " / " + String(n).padStart(2, "0");
    };
    const draw = () => {
      raf = 0;
      const vh = sc ? sc.clientHeight : innerHeight;
      run.style.setProperty("--vh", vh + "px");
      const top = run.getBoundingClientRect().top - (sc ? sc.getBoundingClientRect().top : 0);
      const p = Math.min(1, Math.max(0, -top / Math.max(1, run.offsetHeight - vh)));
      set(Math.min(n - 1, Math.floor(p * n * 0.999)));
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    tgt.addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", kick, { passive: true });
    kick();
    done.push(() => {
      tgt.removeEventListener("scroll", kick); removeEventListener("resize", kick); cancelAnimationFrame(raf);
      run.classList.remove("tr-on", "lighting"); run.style.removeProperty("--vh");
      run.querySelectorAll(".lit, .on").forEach((el) => el.classList.remove("lit", "on"));
    });
  }
  // things that move with the scroll while they cross the screen: data-move="x:-6%,6%; y:20px,-20px; s:1.2,1; r:-3,3"
  // (from = entering at the bottom, to = leaving at the top). Used for the paper pieces of Full Steam and Blend'a.
  function moves(root, done) {
    const els = [...root.querySelectorAll("[data-move]")];
    if (!els.length || still.matches || phone) return;
    const sc = scroller(els[0]), tgt = sc || window;
    const spec = els.map((el) => {
      const o = {};
      for (const part of el.dataset.move.split(";")) {
        const [k, v] = part.split(":").map((t) => t && t.trim());
        if (!k || !v) continue;
        const [a, b] = v.split(",").map((t) => t.trim());
        const u = (a.match(/[a-z%]+$/) || [""])[0];
        o[k] = [parseFloat(a), parseFloat(b), u];
      }
      return { el, o };
    });
    let raf = 0;
    const lerp = (v, p) => v[0] + (v[1] - v[0]) * p;
    const draw = () => {
      raf = 0;
      const vh = sc ? sc.clientHeight : innerHeight, top0 = sc ? sc.getBoundingClientRect().top : 0;
      for (const { el, o } of spec) {
        const r = el.getBoundingClientRect(), p = Math.min(1, Math.max(0, (vh - (r.top - top0)) / (vh + r.height)));
        let t = "";
        if (o.x) t += `translateX(${lerp(o.x, p).toFixed(2)}${o.x[2] || "px"}) `;
        if (o.y) t += `translateY(${lerp(o.y, p).toFixed(2)}${o.y[2] || "px"}) `;
        if (o.r) t += `rotate(${lerp(o.r, p).toFixed(2)}deg) `;
        if (o.s) t += `scale(${lerp(o.s, p).toFixed(4)})`;
        el.style.transform = t;
      }
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    tgt.addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", kick, { passive: true });
    kick();
    done.push(() => { tgt.removeEventListener("scroll", kick); removeEventListener("resize", kick); cancelAnimationFrame(raf); for (const { el } of spec) el.style.transform = ""; });
  }
  function mount(root) {
    if (!root || live.has(root)) return;
    const done = [];
    quads(root, done);
    clips(root, done);
    strip(root, done);
    dolly(root, done);
    tour(root, done);
    moves(root, done);
    root.classList.add("pj-js");
    live.set(root, done);
  }
  function unmount(root) {
    const done = live.get(root);
    if (!done) return;
    done.forEach((fn) => fn());
    root.classList.remove("pj-js");
    live.delete(root);
  }
  window.ProjectPage = { mount, unmount };

  const auto = () => document.querySelectorAll("body.pp > main.projpage").forEach(mount);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", auto);
  else auto();
})();
