// Project pages: small extras that need JS. Everything works without it.
// window.ProjectPage.mount(root) / .unmount(root): root = <main class="projpage ...">.
// Standalone pages mount themselves; index.html can mount a page after injecting it.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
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
    if (!sec || still.matches) return;
    const track = sec.querySelector(".ki-track"), items = [...track.children], n = items.length;
    const call = sec.querySelector(".ki-call"), cb = call.querySelector("b"), cs = call.querySelector("span");
    const count = sec.querySelector(".ki-count"), thumb = sec.querySelector(".ki-bar i");
    let sc = sec.parentElement;
    while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    const win = !sc || sc === document.body;
    const tgt = win ? window : sc;
    sec.classList.add("ki-on");
    let step = 0, cur = -1, want = 0, now = 0, raf = 0, tm = 0;
    const measure = () => { if (!win) sec.style.setProperty("--vh", sc.clientHeight + "px"); const a = items[0].getBoundingClientRect(), b = items[1].getBoundingClientRect(); step = b.left - a.left; };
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
      const f = now * (n - 1);                       // which window, as a fraction
      sec.style.setProperty("--x", (-f * step).toFixed(2) + "px");
      sec.style.setProperty("--p", now.toFixed(4));
      focus(Math.round(f));
    };
    const kick = () => { read(); if (!raf) raf = requestAnimationFrame(draw); };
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

  function mount(root) {
    if (!root || live.has(root)) return;
    const done = [];
    quads(root, done);
    clips(root, done);
    strip(root, done);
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
